import { Chess } from 'chess.js';
import type { Move, Square } from 'chess.js';
import { encodeMove } from '../encoding';
import {
  DEFAULT_MCTS_CONFIG,
  type Evaluator,
  type MctsConfig,
  type MoveStat,
  type SearchOptions,
  type SearchResult,
} from './types';

interface EdgeMove {
  from: string;
  to: string;
  promotion?: string;
}

const uciOf = (m: EdgeMove): string => `${m.from}${m.to}${m.promotion ?? ''}`;

/** A node in the search tree. Stats W/Q are from the perspective of the player
 *  who moved INTO this node (i.e. the parent's side to move). */
class MctsNode {
  parent: MctsNode | null = null;
  move: EdgeMove | null = null; // move from parent
  fen: string | null = null;
  P = 0;
  N = 0;
  W = 0;
  vloss = 0;
  children: MctsNode[] | null = null;
  terminal = false;
  terminalValue = 0;

  /** Mean value from the mover's perspective, incl. virtual loss. */
  q(): number {
    const n = this.N + this.vloss;
    return n === 0 ? 0 : (this.W - this.vloss) / n;
  }
}

const isExpanded = (n: MctsNode): boolean => n.children !== null || n.terminal;

/** Terminal value from the side-to-move's perspective: mate = loss, else draw. */
function terminalValue(chess: Chess): number {
  return chess.isCheckmate() ? -1 : 0;
}

export class Mcts {
  private root: MctsNode | null = null;

  constructor(
    private readonly evaluator: Evaluator,
    private readonly config: MctsConfig = DEFAULT_MCTS_CONFIG,
  ) {}

  /** Discard the search tree (e.g. on a new game). */
  reset(): void {
    this.root = null;
  }

  async search(fen: string, opts: SearchOptions): Promise<SearchResult> {
    await this.initRoot(fen);
    const root = this.root!;

    if (opts.dirichlet && root.children && root.children.length > 0) {
      addDirichletNoise(root.children, opts.dirichlet.alpha, opts.dirichlet.epsilon);
    }

    if (root.terminal || root.children === null || root.children.length === 0) {
      return {
        bestMove: null,
        value: root.terminal ? root.terminalValue : 0,
        pv: [],
        visitCounts: [],
        simsRun: 0,
      };
    }

    const progressEvery = opts.progressInterval ?? 64;
    const deadline = opts.maxTimeMs ? Date.now() + opts.maxTimeMs : Infinity;
    let simsRun = root.N > 0 ? 1 : 0; // root expansion counts as a sim
    let lastProgress = 0;

    while (simsRun < opts.simulations) {
      if (opts.signal?.()) break;
      if (Date.now() >= deadline) break;

      // Collect a batch of leaves with virtual loss so they diverge.
      const want = Math.min(this.config.batchSize, opts.simulations - simsRun);
      const paths: MctsNode[][] = [];
      const pending: { path: MctsNode[]; leaf: MctsNode; chess: Chess }[] = [];

      for (let i = 0; i < want; i++) {
        const path = this.select(root);
        const leaf = path[path.length - 1]!;
        simsRun += 1;

        if (leaf.terminal) {
          this.backup(path, leaf.terminalValue);
          continue;
        }
        const chess = new Chess(leaf.fen!);
        if (chess.isGameOver()) {
          leaf.terminal = true;
          leaf.terminalValue = terminalValue(chess);
          this.backup(path, leaf.terminalValue);
          continue;
        }
        paths.push(path);
        pending.push({ path, leaf, chess });
      }

      if (pending.length > 0) {
        const evals = await Promise.all(pending.map((p) => this.evaluator.evaluate(p.leaf.fen!)));
        for (let i = 0; i < pending.length; i++) {
          const { path, leaf, chess } = pending[i]!;
          const ev = evals[i]!;
          this.expand(leaf, chess, ev.policy);
          this.backup(path, ev.value);
        }
      }

      if (opts.onProgress && simsRun - lastProgress >= progressEvery) {
        lastProgress = simsRun;
        const best = this.bestChild(root);
        opts.onProgress({
          simsRun,
          bestMove: best ? uciOf(best.move!) : null,
          value: best ? best.q() : 0,
        });
      }

      // Let the host (worker) process incoming messages between batches.
      if (opts.yieldToEventLoop) await new Promise<void>((r) => setTimeout(r, 0));
    }

    return this.buildResult(root, opts.temperature, simsRun);
  }

  // ---- Tree management -----------------------------------------------------

  private async initRoot(fen: string): Promise<void> {
    const reused = this.root ? findByFen(this.root, fen, 2) : null;
    if (reused) {
      reused.parent = null;
      reused.move = null;
      this.root = reused;
    } else {
      const node = new MctsNode();
      node.fen = fen;
      this.root = node;
    }
    const root = this.root;
    if (!isExpanded(root)) {
      const chess = new Chess(fen);
      if (chess.isGameOver()) {
        root.terminal = true;
        root.terminalValue = terminalValue(chess);
        return;
      }
      const ev = await this.evaluator.evaluate(fen);
      this.expand(root, chess, ev.policy);
      root.N = 1;
      root.W = ev.value;
    }
  }

  // ---- Search primitives ---------------------------------------------------

  private select(root: MctsNode): MctsNode[] {
    const path = [root];
    let node = root;
    while (node.children !== null && node.children.length > 0 && !node.terminal) {
      const parentN = node.N + node.vloss;
      const sqrtParent = Math.sqrt(Math.max(1, parentN));
      let best: MctsNode | null = null;
      let bestScore = -Infinity;
      for (const child of node.children) {
        const u = (this.config.cPuct * child.P * sqrtParent) / (1 + child.N + child.vloss);
        const score = child.q() + u;
        if (score > bestScore) {
          bestScore = score;
          best = child;
        }
      }
      node = best!;
      node.vloss += 1; // discourage other batch selections from this branch
      path.push(node);
    }
    return path;
  }

  private expand(leaf: MctsNode, chess: Chess, policy: Float32Array): void {
    const legal = chess.moves({ verbose: true }) as Move[];
    let sum = 0;
    const priors = legal.map((m) => {
      const p = policy[encodeMove(m)] ?? 0;
      sum += p;
      return p;
    });
    const norm = sum > 0 ? sum : legal.length || 1;
    leaf.children = legal.map((m, i) => {
      const child = new MctsNode();
      child.parent = leaf;
      child.move = m.promotion
        ? { from: m.from, to: m.to, promotion: m.promotion }
        : { from: m.from, to: m.to };
      child.P = sum > 0 ? priors[i]! / norm : 1 / norm;
      chess.move({ from: m.from, to: m.to, promotion: m.promotion });
      child.fen = chess.fen();
      chess.undo();
      return child;
    });
  }

  /** Backup a leaf value (from leaf STM perspective) along the path, removing
   *  the virtual loss added during selection. */
  private backup(path: MctsNode[], leafValue: number): void {
    let signed = -leafValue; // value for the player who moved INTO the leaf
    for (let i = path.length - 1; i >= 1; i--) {
      const node = path[i]!;
      node.vloss = Math.max(0, node.vloss - 1);
      node.N += 1;
      node.W += signed;
      signed = -signed;
    }
    path[0]!.N += 1; // root
  }

  // ---- Result extraction ---------------------------------------------------

  private bestChild(root: MctsNode): MctsNode | null {
    if (!root.children || root.children.length === 0) return null;
    let best = root.children[0]!;
    for (const c of root.children) if (c.N > best.N) best = c;
    return best;
  }

  private buildResult(root: MctsNode, temperature: number, simsRun: number): SearchResult {
    const children = (root.children ?? []).filter((c) => c.N > 0);
    if (children.length === 0) {
      // Fall back to priors if nothing was visited.
      const all = root.children ?? [];
      const top = all.reduce<MctsNode | null>((b, c) => (b && b.P >= c.P ? b : c), null);
      return {
        bestMove: top ? uciOf(top.move!) : null,
        value: 0,
        pv: top ? [uciOf(top.move!)] : [],
        visitCounts: all.map((c) => ({ move: uciOf(c.move!), visits: 0, q: 0, p: c.P })),
        simsRun,
      };
    }

    const chosen = this.pickByTemperature(children, temperature);
    const visitCounts: MoveStat[] = children
      .map((c) => ({ move: uciOf(c.move!), visits: c.N, q: c.q(), p: c.P }))
      .sort((a, b) => b.visits - a.visits);

    return {
      bestMove: uciOf(chosen.move!),
      value: this.bestChild(root)!.q(),
      pv: this.principalVariation(root),
      visitCounts,
      simsRun,
    };
  }

  private pickByTemperature(children: MctsNode[], temperature: number): MctsNode {
    if (temperature <= 0) {
      return children.reduce((b, c) => (c.N > b.N ? c : b), children[0]!);
    }
    const weights = children.map((c) => Math.pow(c.N, 1 / temperature));
    const total = weights.reduce((a, w) => a + w, 0);
    let r = Math.random() * total;
    for (let i = 0; i < children.length; i++) {
      r -= weights[i]!;
      if (r <= 0) return children[i]!;
    }
    return children[children.length - 1]!;
  }

  private principalVariation(root: MctsNode): string[] {
    const pv: string[] = [];
    let node: MctsNode | null = root;
    while (node && node.children && node.children.length > 0) {
      const next = this.bestChild(node);
      if (!next || next.N === 0) break;
      pv.push(uciOf(next.move!));
      node = next;
    }
    return pv;
  }
}

/** Standard normal via Box–Muller. */
function gaussian(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Gamma(alpha, 1) via Marsaglia–Tsang (with the alpha<1 boost). */
function gammaSample(alpha: number): number {
  if (alpha < 1) return gammaSample(alpha + 1) * Math.pow(Math.random(), 1 / alpha);
  const d = alpha - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = gaussian();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = Math.random();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

/** Mix Dirichlet(alpha) noise into the root child priors (self-play exploration). */
function addDirichletNoise(children: MctsNode[], alpha: number, epsilon: number): void {
  const noise = children.map(() => gammaSample(alpha));
  const sum = noise.reduce((a, b) => a + b, 0) || 1;
  for (let i = 0; i < children.length; i++) {
    children[i]!.P = (1 - epsilon) * children[i]!.P + epsilon * (noise[i]! / sum);
  }
}

/** Breadth-limited search for a node whose position matches `fen` (for tree reuse). */
function findByFen(root: MctsNode, fen: string, maxDepth: number): MctsNode | null {
  let frontier: MctsNode[] = [root];
  for (let depth = 0; depth <= maxDepth; depth++) {
    const next: MctsNode[] = [];
    for (const node of frontier) {
      if (node.fen === fen) return node;
      if (node.children) next.push(...node.children);
    }
    frontier = next;
    if (frontier.length === 0) break;
  }
  return null;
}

/** Parse a UCI move into chess.js / game move input. */
export function uciToMove(uci: string): {
  from: Square;
  to: Square;
  promotion?: 'q' | 'r' | 'b' | 'n';
} {
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const promotion = uci.length > 4 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined;
  return promotion ? { from, to, promotion } : { from, to };
}
