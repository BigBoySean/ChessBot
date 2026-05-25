/** Dimensions and constants for board/move encoding. Pure data, no deps. */

export const BOARD_SIZE = 8;
export const NUM_SQUARES = 64;

/** Input planes: 12 piece + 1 stm + 4 castling + 1 ep + 1 halfmove. */
export const NUM_PLANES = 19;
export const INPUT_SIZE = NUM_SQUARES * NUM_PLANES; // 1216

/** AlphaZero-style policy: 8x8x73. */
export const NUM_MOVE_PLANES = 73;
export const POLICY_SIZE = NUM_SQUARES * NUM_MOVE_PLANES; // 4672

/** Plane layout offsets within a square's 19 planes. */
export const PLANE = {
  WHITE_PIECES: 0, // 0..5  : P,N,B,R,Q,K
  BLACK_PIECES: 6, // 6..11 : p,n,b,r,q,k
  SIDE_TO_MOVE: 12,
  CASTLE_K: 13,
  CASTLE_Q: 14,
  CASTLE_k: 15,
  CASTLE_q: 16,
  EN_PASSANT: 17,
  HALFMOVE: 18,
} as const;

/** Piece type order used for the 6 per-color planes and underpromotion. */
export const PIECE_TYPES = ['p', 'n', 'b', 'r', 'q', 'k'] as const;
export type PieceType = (typeof PIECE_TYPES)[number];
export type PieceColorChar = 'w' | 'b';

/**
 * Compact board piece codes: 0 empty; 1..6 white P,N,B,R,Q,K; 7..12 black p..k.
 * Squares are indexed sq = rank * 8 + file, with rank 0 = rank 1 and file 0 = 'a'
 * (so a1 = 0, h1 = 7, a8 = 56, h8 = 63). The same square index is used by the
 * input planes and the policy from-square, keeping everything consistent.
 */
export interface EncPosition {
  /** 64 piece codes, indexed by sq = rank * 8 + file. */
  board: Uint8Array;
  whiteToMove: boolean;
  castling: { K: boolean; Q: boolean; k: boolean; q: boolean };
  /** En-passant target square index, or -1 if none. */
  epSquare: number;
  /** Halfmove clock (plies since last capture/pawn move). */
  halfmove: number;
}

export interface DecodedMove {
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

/** Halfmove clock is normalized by this many plies (2 * 50-move rule). */
export const HALFMOVE_NORM = 100;
