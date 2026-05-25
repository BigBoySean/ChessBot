import type { Square } from 'chess.js';

export type Orientation = 'white' | 'black';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

/** Grid coordinates with the origin at the top-left of the rendered board. */
export interface Coords {
  /** 0 = leftmost rendered column, 7 = rightmost. */
  col: number;
  /** 0 = top rendered row, 7 = bottom. */
  row: number;
}

/** File index 0..7 (a..h), independent of orientation. */
export function fileIndex(square: Square): number {
  return square.charCodeAt(0) - 97; // 'a'
}

/** Rank index 0..7 (rank 1..8), independent of orientation. */
export function rankIndex(square: Square): number {
  return square.charCodeAt(1) - 49; // '1'
}

/** Color of a square, useful for coordinate label contrast. */
export function squareColor(square: Square): 'light' | 'dark' {
  return (fileIndex(square) + rankIndex(square)) % 2 === 0 ? 'dark' : 'light';
}

/** Map a board square to rendered grid coordinates for the given orientation. */
export function squareToCoords(square: Square, orientation: Orientation): Coords {
  const f = fileIndex(square);
  const r = rankIndex(square);
  if (orientation === 'white') {
    return { col: f, row: 7 - r };
  }
  return { col: 7 - f, row: r };
}

/** Inverse of {@link squareToCoords}: rendered grid coordinates to a board square. */
export function coordsToSquare(col: number, row: number, orientation: Orientation): Square {
  const f = orientation === 'white' ? col : 7 - col;
  const r = orientation === 'white' ? 7 - row : row;
  return `${FILES[f]}${RANKS[r]}` as Square;
}

/** All 64 squares, in chess.js board() order (a8..h1). */
export function allSquares(): Square[] {
  const out: Square[] = [];
  for (let r = 7; r >= 0; r--) {
    for (let f = 0; f < 8; f++) {
      out.push(`${FILES[f]}${RANKS[r]}` as Square);
    }
  }
  return out;
}
