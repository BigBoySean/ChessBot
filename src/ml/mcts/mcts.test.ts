import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { Mcts, uciToMove } from './mcts';
import type { Evaluator } from './types';
import { POLICY_SIZE } from '@/ml/encoding';

/** Mock NN: uniform policy + neutral value, so search correctness is tested
 *  independently of model quality (terminal values come from the rules). */
const uniformNN: Evaluator = {
  evaluate: async () => ({ policy: new Float32Array(POLICY_SIZE).fill(1 / POLICY_SIZE), value: 0 }),
};

// ---- Ground-truth mate solver (validates MCTS answers) --------------------

/** Mover to move: can it force checkmate within `moves` of its own moves? */
function canMate(c: Chess, moves: number): boolean {
  if (moves <= 0) return false;
  for (const m of c.moves()) {
    c.move(m);
    let win: boolean;
    if (c.isCheckmate()) win = true;
    else if (c.isGameOver()) win = false;
    else {
      win = true;
      for (const om of c.moves()) {
        c.move(om);
        const sub = canMate(c, moves - 1);
        c.undo();
        if (!sub) {
          win = false;
          break;
        }
      }
    }
    c.undo();
    if (win) return true;
  }
  return false;
}

/** Does playing `uci` force checkmate within `n` of the mover's moves? */
function forcesMate(fen: string, uci: string | null, n: number): boolean {
  if (!uci) return false;
  const c = new Chess(fen);
  if (!c.move(uciToMove(uci))) return false;
  if (c.isCheckmate()) return true;
  if (c.isGameOver()) return false;
  for (const om of c.moves()) {
    c.move(om);
    const ok = canMate(c, n - 1);
    c.undo();
    if (!ok) return false;
  }
  return true;
}

// All legal (black not in check with white to move) and verified mate-in-N.
const MATE_IN_1 = [
  '6k1/5ppp/8/8/8/8/8/R6K w - - 0 1',
  '6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1',
  '7k/6pp/8/8/8/8/8/R6K w - - 0 1',
  '6k1/5ppp/8/8/8/8/8/Q6K w - - 0 1',
  '6k1/5ppp/8/8/8/8/8/3Q3K w - - 0 1',
];

const MATE_IN_2 = [
  'k7/8/2K5/8/8/8/8/7Q w - - 0 1',
  '7k/8/5K2/8/8/8/8/Q7 w - - 0 1',
  '3k4/8/4K3/8/8/8/8/7Q w - - 0 1',
  '6k1/8/5K2/8/8/8/8/7Q w - - 0 1',
  '4k3/8/3K4/8/8/8/8/7Q w - - 0 1',
];

describe('MCTS — mate-in-1 (mocked NN, 100 sims)', () => {
  it.each(MATE_IN_1)('finds the mate in %s', async (fen) => {
    const r = await new Mcts(uniformNN).search(fen, { simulations: 100, temperature: 0 });
    expect(r.bestMove).not.toBeNull();
    expect(forcesMate(fen, r.bestMove, 1)).toBe(true);
    expect(r.value).toBeGreaterThan(0.5); // winning value for the side to move
  });
});

describe('MCTS — mate-in-2 (mocked NN, 400 sims)', () => {
  it.each(MATE_IN_2)('finds a forced mate in %s', async (fen) => {
    const r = await new Mcts(uniformNN).search(fen, { simulations: 400, temperature: 0 });
    expect(forcesMate(fen, r.bestMove, 2)).toBe(true);
  });
});

describe('MCTS — mechanics', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  it('returns a legal best move with consistent visit counts', async () => {
    const r = await new Mcts(uniformNN).search(START, { simulations: 200, temperature: 0 });
    expect(r.bestMove).not.toBeNull();
    const chess = new Chess(START);
    expect(() => chess.move(uciToMove(r.bestMove!))).not.toThrow();
    expect(r.visitCounts.length).toBeGreaterThan(0);
    const totalVisits = r.visitCounts.reduce((a, m) => a + m.visits, 0);
    expect(totalVisits).toBeGreaterThan(150); // ~ simulations minus root expansion
    expect(r.value).toBeGreaterThanOrEqual(-1);
    expect(r.value).toBeLessThanOrEqual(1);
    // Visit counts are sorted descending.
    for (let i = 1; i < r.visitCounts.length; i++) {
      expect(r.visitCounts[i - 1]!.visits).toBeGreaterThanOrEqual(r.visitCounts[i]!.visits);
    }
  });

  it('reuses the tree across opponent moves and still plays legally', async () => {
    const mcts = new Mcts(uniformNN);
    const chess = new Chess(START);
    const r1 = await mcts.search(chess.fen(), { simulations: 150, temperature: 0 });
    chess.move(uciToMove(r1.bestMove!));
    chess.move(chess.moves()[0]!); // arbitrary opponent reply
    const r2 = await mcts.search(chess.fen(), { simulations: 150, temperature: 0 });
    expect(r2.bestMove).not.toBeNull();
    expect(() => new Chess(chess.fen()).move(uciToMove(r2.bestMove!))).not.toThrow();
  });

  it('reports null best move and draw value at a stalemate root', async () => {
    const r = await new Mcts(uniformNN).search('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', {
      simulations: 50,
      temperature: 0,
    });
    expect(r.bestMove).toBeNull();
    expect(r.value).toBe(0);
  });

  it('reports null best move at a checkmate root', async () => {
    const r = await new Mcts(uniformNN).search('R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1', {
      simulations: 50,
      temperature: 0,
    });
    expect(r.bestMove).toBeNull();
  });

  it('honors the stop signal', async () => {
    let calls = 0;
    const r = await new Mcts(uniformNN).search(START, {
      simulations: 100000,
      temperature: 0,
      signal: () => ++calls > 2, // stop after a couple of batches
    });
    expect(r.simsRun).toBeLessThan(100000);
    expect(r.bestMove).not.toBeNull();
  });
});
