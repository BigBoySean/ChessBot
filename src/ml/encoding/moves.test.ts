import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import type { Move } from 'chess.js';
import { encodeMove, decodeMove } from './moves';
import { parseFen } from './fen';
import { POLICY_SIZE } from './types';

/** Deterministic PRNG so the random-position sample is reproducible. */
function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomPosition(rand: () => number, maxPlies: number): Chess {
  const chess = new Chess();
  for (let i = 0; i < maxPlies; i++) {
    const moves = chess.moves({ verbose: true });
    if (moves.length === 0) break;
    chess.move(moves[Math.floor(rand() * moves.length)]!);
  }
  return chess;
}

function assertRoundTrip(chess: Chess): number {
  const board = parseFen(chess.fen()).board;
  const moves = chess.moves({ verbose: true });
  for (const m of moves) {
    const idx = encodeMove(m);
    expect(idx, `index for ${m.san}`).toBeGreaterThanOrEqual(0);
    expect(idx, `index for ${m.san}`).toBeLessThan(POLICY_SIZE);
    const dec = decodeMove(idx, board);
    expect(dec, `decode ${m.san} (idx ${idx})`).not.toBeNull();
    expect(dec!.from, `from ${m.san}`).toBe(m.from);
    expect(dec!.to, `to ${m.san}`).toBe(m.to);
    expect(dec!.promotion, `promo ${m.san}`).toBe(m.promotion);
  }
  return moves.length;
}

describe('move encoding round-trip', () => {
  it('round-trips every legal move from 50 random positions', () => {
    const rand = mulberry32(0xc0ffee);
    let total = 0;
    for (let i = 0; i < 50; i++) {
      total += assertRoundTrip(randomPosition(rand, 4 + (i % 24)));
    }
    expect(total).toBeGreaterThan(800);
  }, 20_000); // pure-JS heavy; generous timeout so it doesn't flake under parallel load

  it('round-trips white promotions (straight, capture, all four pieces)', () => {
    // a7 pawn can push a8=* or capture b8=*.
    assertRoundTrip(new Chess('1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1'));
  });

  it('round-trips black promotions', () => {
    assertRoundTrip(new Chess('4k3/8/8/8/8/8/p7/1N2K3 b - - 0 1'));
  });

  it('round-trips castling and en-passant', () => {
    assertRoundTrip(new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'));
    // White pawn d5, black just played ...e7-e5: en-passant dxe6 available.
    assertRoundTrip(new Chess('rnbqkbnr/pppp1ppp/8/3Pp3/8/8/PPP1PPPP/RNBQKBNR w KQkq e6 0 3'));
  });

  it('maps distinct legal moves to distinct indices', () => {
    const chess = new Chess('1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    const indices = chess.moves({ verbose: true }).map((m: Move) => encodeMove(m));
    expect(new Set(indices).size).toBe(indices.length);
  });
});
