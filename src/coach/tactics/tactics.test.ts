import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { detectFork } from './detectFork';
import { detectPin } from './detectPin';
import { detectSkewer } from './detectSkewer';
import { detectDiscoveredAttack } from './detectDiscoveredAttack';
import { detectScholarsMate } from './detectScholarsMate';
import { detectBackRankMate } from './detectBackRankMate';
import { detectHangingPieces } from './detectHangingPieces';
import { detectMotifs } from './index';
import {
  BACK_RANK,
  DISCOVERED,
  FORKS,
  HANGING,
  PINS,
  SCHOLARS_DELIVERED,
  SCHOLARS_THREAT,
  SKEWERS,
} from './tactics-test-positions';

describe('detectFork', () => {
  it.each(FORKS)('finds a fork in $fen', ({ fen, color, expectSquare }) => {
    const motifs = detectFork(new Chess(fen), color!);
    expect(motifs.length).toBeGreaterThan(0);
    expect(motifs.some((m) => m.squares.includes(expectSquare as never))).toBe(true);
  });
  it('does not report a fork when the forker is capturable for free', () => {
    // knight on e5 "forks" rooks c6/g6 but the d6 pawn attacks it and it's undefended
    const fen = '4k3/8/2rp2r1/4N3/8/8/8/4K3 w - - 0 1';
    expect(detectFork(new Chess(fen), 'w')).toHaveLength(0);
  });
});

describe('detectPin', () => {
  it.each(PINS)('finds a pin in $fen', ({ fen, color, expectSquare }) => {
    const motifs = detectPin(new Chess(fen), color!);
    expect(motifs.some((m) => m.squares.includes(expectSquare as never))).toBe(true);
  });
});

describe('detectSkewer', () => {
  it.each(SKEWERS)('finds a skewer in $fen', ({ fen, color, expectSquare }) => {
    const motifs = detectSkewer(new Chess(fen), color!);
    expect(motifs.some((m) => m.squares.includes(expectSquare as never))).toBe(true);
  });
});

describe('detectDiscoveredAttack', () => {
  it.each(DISCOVERED)('finds a discovered attack in $fen', ({ fen, color, expectSquare }) => {
    const motifs = detectDiscoveredAttack(new Chess(fen), color!);
    expect(motifs.some((m) => m.squares.includes(expectSquare as never))).toBe(true);
  });
});

describe('detectHangingPieces', () => {
  it.each(HANGING)('finds a hanging piece in $fen', ({ fen, expectSquare }) => {
    const hanging = detectHangingPieces(new Chess(fen));
    expect(hanging.some((h) => h.square === expectSquare)).toBe(true);
  });
  it('reports nothing for the starting position', () => {
    expect(detectHangingPieces(new Chess())).toHaveLength(0);
  });
});

describe('detectScholarsMate', () => {
  it.each(SCHOLARS_THREAT)('detects the threat in %s', (fen) => {
    const motifs = detectScholarsMate(new Chess(fen));
    expect(motifs.some((m) => m.kind === 'scholars_mate_threat')).toBe(true);
  });
  it.each(SCHOLARS_DELIVERED)('detects delivered mate in %s', (fen) => {
    const motifs = detectScholarsMate(new Chess(fen));
    expect(motifs.some((m) => m.kind === 'scholars_mate_delivered')).toBe(true);
  });
  it('reports nothing in the opening start position', () => {
    expect(detectScholarsMate(new Chess())).toHaveLength(0);
  });
});

describe('detectBackRankMate', () => {
  it.each(BACK_RANK)('detects a back-rank mate in $fen', ({ fen, expectSquare }) => {
    const motifs = detectBackRankMate(new Chess(fen));
    expect(motifs.some((m) => m.squares.includes(expectSquare as never))).toBe(true);
  });
  it('reports nothing when the king has luft', () => {
    // same rook but the h-pawn has moved, giving the king an escape on h7
    expect(detectBackRankMate(new Chess('R5k1/5pp1/7p/8/8/8/8/6K1 b - - 0 1'))).toHaveLength(0);
  });
});

describe('detectMotifs (aggregate)', () => {
  it('returns the fork among all motifs', () => {
    const motifs = detectMotifs('4k3/8/2r3r1/4N3/8/8/8/4K3 w - - 0 1');
    expect(motifs.some((m) => m.kind === 'fork')).toBe(true);
  });
  it('is empty (or near-empty) on the starting position', () => {
    const motifs = detectMotifs(new Chess().fen());
    expect(motifs.filter((m) => m.kind !== 'hanging_piece')).toHaveLength(0);
  });
});
