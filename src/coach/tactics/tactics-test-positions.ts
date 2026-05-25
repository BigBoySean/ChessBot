import type { Color } from 'chess.js';
import type { MotifKind } from '../types';

/** Known positions for each motif, used by the detector unit tests. Each entry
 *  names the motif, the FEN, the perspective color where relevant, and a square
 *  that must appear in the detected result's `squares`. */
export interface MotifCase {
  fen: string;
  color?: Color;
  expectSquare: string;
}

export const FORKS: MotifCase[] = [
  { fen: '4k3/8/2r3r1/4N3/8/8/8/4K3 w - - 0 1', color: 'w', expectSquare: 'e5' }, // knight forks rooks
  { fen: '4k3/8/3n1n2/4P3/8/8/8/4K3 w - - 0 1', color: 'w', expectSquare: 'e5' }, // pawn forks knights
  { fen: '2q1r3/8/3N4/8/8/8/8/4K1k1 w - - 0 1', color: 'w', expectSquare: 'd6' }, // knight forks Q + R
  { fen: '4k3/1r5r/8/8/4B3/8/8/4K3 w - - 0 1', color: 'w', expectSquare: 'e4' }, // bishop forks rooks
  { fen: '4k3/3q4/5N2/8/8/8/8/4K3 b - - 0 1', color: 'w', expectSquare: 'f6' }, // royal fork (K + Q)
];

export const PINS: MotifCase[] = [
  { fen: '4k3/8/8/4n3/8/8/8/4R1K1 w - - 0 1', color: 'b', expectSquare: 'e5' }, // absolute (rook)
  { fen: '4k3/1b6/8/8/4N3/5Q2/8/4K3 w - - 0 1', color: 'w', expectSquare: 'e4' }, // relative (bishop)
  { fen: '4k3/8/b7/8/8/3N4/8/5K2 w - - 0 1', color: 'w', expectSquare: 'd3' }, // absolute (bishop)
  { fen: '4k3/8/8/8/4b3/8/8/4Q1K1 w - - 0 1', color: 'b', expectSquare: 'e4' }, // absolute (queen)
  { fen: '4k3/1q6/8/3n4/8/8/6B1/4K3 w - - 0 1', color: 'b', expectSquare: 'd5' }, // relative pin: bishop pins N to Q
];

export const SKEWERS: MotifCase[] = [
  { fen: '8/4r3/8/4k3/8/8/8/4R1K1 b - - 0 1', color: 'b', expectSquare: 'e5' }, // check skewer K>R
  { fen: '5k2/8/5r2/8/3q4/8/8/B5K1 w - - 0 1', color: 'b', expectSquare: 'd4' }, // bishop skewers Q>R
];

export const DISCOVERED: MotifCase[] = [
  { fen: 'q6k/8/8/8/N7/8/8/R3K3 w - - 0 1', color: 'w', expectSquare: 'a4' }, // rook behind knight vs queen
  { fen: 'q5k1/8/8/8/4N3/8/8/K6B w - - 0 1', color: 'w', expectSquare: 'e4' }, // bishop behind knight vs queen
];

export const SCHOLARS_THREAT: string[] = [
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 0 1',
];
export const SCHOLARS_DELIVERED: string[] = [
  'rnbqk2r/pppp1Qpp/5n2/2b1p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4',
];

export const BACK_RANK: MotifCase[] = [
  { fen: 'R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1', expectSquare: 'g8' }, // rook on back rank
  { fen: '3R2k1/5ppp/8/8/8/8/8/6K1 b - - 0 1', expectSquare: 'g8' }, // rook from d8
  { fen: 'Q5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1', expectSquare: 'g8' }, // queen on back rank
];

export const HANGING: MotifCase[] = [
  { fen: '4k3/8/8/8/4n3/3P4/8/4K3 w - - 0 1', expectSquare: 'e4' }, // knight attacked by pawn
  { fen: '4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1', expectSquare: 'd5' }, // bishop attacked by rook
  { fen: '4k3/8/4r3/8/4R3/8/8/4K3 w - - 0 1', expectSquare: 'e6' }, // rook attacked by rook
  { fen: 'rnbqkbnr/pppp1ppp/8/4p3/5P2/8/PPPPP1PP/RNBQKBNR b KQkq f3 0 2', expectSquare: 'e5' }, // gambit pawn
  { fen: '4k3/8/8/8/8/8/3q4/4K3 w - - 0 1', expectSquare: 'd2' }, // queen next to king
];

export const MOTIF_KINDS: Record<string, MotifKind> = {
  fork: 'fork',
  pin: 'pin',
  skewer: 'skewer',
  discovered_attack: 'discovered_attack',
  hanging_piece: 'hanging_piece',
};
