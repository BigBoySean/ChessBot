/** A network evaluation of a position. */
export interface Evaluation {
  /** Softmax over the 4672 policy indices. */
  policy: Float32Array;
  /** Value in [-1, 1] from the side-to-move's perspective. */
  value: number;
}

/**
 * Position evaluator injected into the search. The real one wraps the NN
 * (batched); tests pass a mock so search correctness is decoupled from model
 * quality. Calls made in one tick should be batched by the implementation.
 */
export interface Evaluator {
  evaluate(fen: string): Promise<Evaluation>;
}

export interface MctsConfig {
  /** Exploration constant in the PUCT formula. */
  cPuct: number;
  /** How many leaves to collect (with virtual loss) before one batched eval. */
  batchSize: number;
}

export const DEFAULT_MCTS_CONFIG: MctsConfig = { cPuct: 1.5, batchSize: 16 };

export interface SearchOptions {
  simulations: number;
  /** 0 = greedy (most-visited); >0 samples ∝ visits^(1/temperature). */
  temperature: number;
  /** Stop after this many milliseconds even if the sim count isn't reached.
   *  Keeps moves responsive on slow hardware; sim-bound on fast hardware. */
  maxTimeMs?: number;
  /** Return true to stop the search early and report the current best. */
  signal?: () => boolean;
  onProgress?: (p: ProgressUpdate) => void;
  /** Emit progress roughly every this many simulations. */
  progressInterval?: number;
  /** Yield to the macrotask queue after each batch so a worker stays responsive
   *  to incoming messages (e.g. 'stop'). Off by default for fast unit tests. */
  yieldToEventLoop?: boolean;
  /** Add Dirichlet noise to the root priors (self-play exploration only). */
  dirichlet?: { alpha: number; epsilon: number };
}

export interface ProgressUpdate {
  simsRun: number;
  bestMove: string | null;
  value: number;
}

export interface MoveStat {
  /** UCI move, e.g. "e2e4" or "e7e8q". */
  move: string;
  visits: number;
  /** Mean action value from the mover's perspective. */
  q: number;
  /** Prior probability from the policy head. */
  p: number;
}

export interface SearchResult {
  bestMove: string | null;
  /** Value of the chosen line from the side-to-move's perspective, [-1, 1]. */
  value: number;
  /** Principal variation as UCI moves. */
  pv: string[];
  /** Per-root-move statistics, sorted by visits descending. */
  visitCounts: MoveStat[];
  simsRun: number;
}
