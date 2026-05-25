import type { Color, PieceSymbol, Square } from 'chess.js';

export type { Color, PieceSymbol, Square };

export interface PlacedPiece {
  square: Square;
  type: PieceSymbol;
  color: Color;
}

/** A move described enough for the UI and history, derived from a chess.js Move. */
export interface MoveInfo {
  from: Square;
  to: Square;
  san: string;
  color: Color;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  /** chess.js flags string (n,b,e,c,p,k,q). */
  flags: string;
}

export type GameTermination =
  | 'checkmate'
  | 'stalemate'
  | 'threefold'
  | 'fifty-move'
  | 'insufficient'
  | 'resign'
  | 'draw-agreed';

export type GameResult = '1-0' | '0-1' | '1/2-1/2';

export interface GameStatus {
  over: boolean;
  result: GameResult | null;
  termination: GameTermination | null;
  /** Winning side for decisive results; null for draws / in-progress. */
  winner: Color | null;
}

export interface CapturedMaterial {
  /** Black pieces captured by White, sorted by ascending value. */
  byWhite: PieceSymbol[];
  /** White pieces captured by Black, sorted by ascending value. */
  byBlack: PieceSymbol[];
  /** Material balance in pawns from White's perspective (+ = White ahead). */
  balance: number;
}

export const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};
