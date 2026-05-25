import { type EncPosition } from './types';

/** File index 0..7 of a square index. */
export const fileOf = (sq: number): number => sq & 7;
/** Rank index 0..7 of a square index (0 = rank 1). */
export const rankOf = (sq: number): number => sq >> 3;

/** Square index from algebraic name, e.g. 'e4' -> 28. */
export function sqFromName(name: string): number {
  const file = name.charCodeAt(0) - 97; // 'a'
  const rank = name.charCodeAt(1) - 49; // '1'
  return rank * 8 + file;
}

/** Algebraic name from a square index, e.g. 28 -> 'e4'. */
export function nameFromSq(sq: number): string {
  return String.fromCharCode(97 + fileOf(sq)) + String.fromCharCode(49 + rankOf(sq));
}

const PIECE_CODE: Record<string, number> = {
  P: 1,
  N: 2,
  B: 3,
  R: 4,
  Q: 5,
  K: 6,
  p: 7,
  n: 8,
  b: 9,
  r: 10,
  q: 11,
  k: 12,
};

/** True if a compact piece code is a pawn (white=1, black=7). */
export const isPawnCode = (code: number): boolean => code === 1 || code === 7;

/**
 * Parse a FEN into the compact {@link EncPosition}. Fast, allocation-light, and
 * independent of chess.js so it can run in the inference hot path.
 */
export function parseFen(fen: string): EncPosition {
  const parts = fen.trim().split(/\s+/);
  const [boardPart, turnPart, castlePart, epPart, halfPart] = parts;

  const board = new Uint8Array(64);
  let rank = 7; // FEN starts at rank 8
  let file = 0;
  for (const ch of boardPart!) {
    if (ch === '/') {
      rank -= 1;
      file = 0;
    } else if (ch >= '1' && ch <= '8') {
      file += ch.charCodeAt(0) - 48;
    } else {
      board[rank * 8 + file] = PIECE_CODE[ch] ?? 0;
      file += 1;
    }
  }

  const castle = castlePart ?? '-';
  return {
    board,
    whiteToMove: turnPart !== 'b',
    castling: {
      K: castle.includes('K'),
      Q: castle.includes('Q'),
      k: castle.includes('k'),
      q: castle.includes('q'),
    },
    epSquare: epPart && epPart !== '-' ? sqFromName(epPart) : -1,
    halfmove: halfPart ? parseInt(halfPart, 10) || 0 : 0,
  };
}
