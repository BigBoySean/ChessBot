import type { Chess } from 'chess.js';
import type { Color, PieceSymbol, Square } from 'chess.js';

export const PIECE_VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export const PIECE_NAME: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

export const colorName = (c: Color): 'white' | 'black' => (c === 'w' ? 'white' : 'black');
export const opposite = (c: Color): Color => (c === 'w' ? 'b' : 'w');

export interface PlacedPiece {
  square: Square;
  type: PieceSymbol;
  color: Color;
}

export function allPieces(chess: Chess): PlacedPiece[] {
  const out: PlacedPiece[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell) out.push({ square: cell.square, type: cell.type, color: cell.color });
    }
  }
  return out;
}

export function kingSquare(chess: Chess, color: Color): Square | null {
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === color) return cell.square;
    }
  }
  return null;
}

/** file 0..7 (a..h), rank 0..7 (1..8). */
export function fileRank(sq: Square): [number, number] {
  return [sq.charCodeAt(0) - 97, sq.charCodeAt(1) - 49];
}

export function toSquare(file: number, rank: number): Square | null {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return (String.fromCharCode(97 + file) + String.fromCharCode(49 + rank)) as Square;
}

export const ROOK_DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
export const BISHOP_DIRS: [number, number][] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

export function sliderDirs(type: PieceSymbol): [number, number][] {
  if (type === 'r') return ROOK_DIRS;
  if (type === 'b') return BISHOP_DIRS;
  if (type === 'q') return [...ROOK_DIRS, ...BISHOP_DIRS];
  return [];
}

export const isSlider = (t: PieceSymbol): boolean => t === 'r' || t === 'b' || t === 'q';

/** Occupied squares walking from `from` along (df,dr), in order outward. */
export function rayPieces(chess: Chess, from: Square, df: number, dr: number): PlacedPiece[] {
  const [f0, r0] = fileRank(from);
  const out: PlacedPiece[] = [];
  let f = f0 + df;
  let r = r0 + dr;
  while (f >= 0 && f < 8 && r >= 0 && r < 8) {
    const sq = toSquare(f, r)!;
    const pc = chess.get(sq);
    if (pc) out.push({ square: sq, type: pc.type, color: pc.color });
    f += df;
    r += dr;
  }
  return out;
}

/** A piece is hanging when the opponent attacks it more than it is defended. */
export function isCapturableForFree(chess: Chess, sq: Square, color: Color): boolean {
  return chess.attackers(sq, opposite(color)).length > chess.attackers(sq, color).length;
}
