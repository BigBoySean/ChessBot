import type { Color, PieceSymbol, Square } from 'chess.js';

export type MotifKind =
  | 'hanging_piece'
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'discovered_attack'
  | 'scholars_mate_threat'
  | 'scholars_mate_delivered'
  | 'back_rank_mate_threat';

/** A grounded tactical fact about a position. `description` is what the LLM narrates. */
export interface MotifResult {
  kind: MotifKind;
  description: string;
  /** Squares involved (for optional highlighting / traceability). */
  squares: Square[];
  /** The side that benefits from / delivers the motif. */
  byColor?: 'white' | 'black';
}

export interface HangingPiece {
  square: Square;
  piece: PieceSymbol;
  color: Color;
  attackers: number;
  defenders: number;
  value: number;
}

// ---- Coach context (built in 5.6.3) ---------------------------------------

export interface CtxEval {
  cp: number;
  mate: number | null;
  pv: string[];
}

export interface ChessContext {
  fenBefore: string;
  fenAfter: string;
  moveSan: string;
  moveUci: string;

  evalBefore: CtxEval;
  evalAfter: CtxEval;
  cpLoss: number;
  classification: string;

  bestMove: {
    san: string;
    uci: string;
    line: string[];
    eval: { cp: number; mate: number | null };
  } | null;
  alternateMoves: Array<{ san: string; eval: { cp: number } }>;

  pieces: { square: string; piece: string; color: 'white' | 'black' }[];
  sideToMove: 'white' | 'black';

  motifsBefore: MotifResult[];
  motifsAfter: MotifResult[];
  hangingAfter: HangingPiece[];

  opening: { eco: string; name: string; variation: string | null } | null;

  ply: number;
  totalPlies: number;
  gameResult: '1-0' | '0-1' | '1/2-1/2' | '*' | null;
  humanColor: 'white' | 'black';
  isHumanMove: boolean;
}

// ---- Chat (5.6.7) ---------------------------------------------------------

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}
