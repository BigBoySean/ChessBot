import type { EngineEval } from './uci';

export type { EngineEval };

/** One MultiPV line from an analysis. */
export interface AnalysisLine {
  multipv: number;
  eval: EngineEval;
  /** Principal variation as UCI moves. */
  pv: string[];
  depth: number;
}

/** Result of analyzing a single position. */
export interface AnalysisResult {
  depth: number;
  nodes: number;
  /** Best move (UCI) or null when the position is terminal. */
  bestMove: string | null;
  /** Top line evaluation (side-to-move POV). */
  eval: EngineEval;
  /** All MultiPV lines, sorted by multipv ascending (1 = best). */
  lines: AnalysisLine[];
}

export interface AnalyzeOptions {
  /** Search depth cap. */
  depth?: number;
  /** Wall-clock cap in ms; whichever of depth/time hits first ends the search. */
  timeMs?: number;
  /** Number of lines to return (MultiPV). */
  multipv?: number;
  /** Receive intermediate results as the search deepens (live analysis). */
  onInfo?: (r: AnalysisResult) => void;
}

// ---- Game review -----------------------------------------------------------

export type MoveClassification =
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'missed_mate'
  | 'only_move'
  | 'book';

/** The bot's (NN) take on a position, for the compare-engines toggle. */
export interface BotView {
  /** Value-head score from White's perspective, [-1, 1]. */
  valueWhite: number;
  /** Bot's preferred move (UCI), or null. */
  bestMove: string | null;
  /** Top moves by MCTS visit share (uci + fraction of visits). */
  topMoves: { move: string; visits: number }[];
}

/** One reviewed move. */
export interface MoveAnnotation {
  /** 0-based ply index. */
  ply: number;
  /** Side that made the move. */
  color: 'w' | 'b';
  /** The move played, in SAN and UCI. */
  san: string;
  uci: string;
  classification: MoveClassification;
  /** Centipawns lost vs the engine's best move (>= 0). */
  cpLoss: number;
  /** White-POV eval before the move. */
  evalBefore: EngineEval;
  /** White-POV eval after the move. */
  evalAfter: EngineEval;
  /** Engine's best move at this position (UCI + SAN) and its line. */
  bestMove: string | null;
  bestSan: string | null;
  bestLine: string[];
  /** Bot's view of the position before the move (when includeBotView). */
  botView?: BotView;
}

/** A point on the eval curve (White's perspective). */
export interface EvalSample {
  /** Ply index of the position (0 = start, before any move). */
  ply: number;
  eval: EngineEval;
  botValueWhite?: number;
}

export type ClassificationCounts = Record<MoveClassification, number>;

export interface ReviewResult {
  /** Schema version + engine identity for cache invalidation. */
  schemaVersion: number;
  engine: string;
  depth: number;
  moves: MoveAnnotation[];
  evalSamples: EvalSample[];
  summary: { white: ClassificationCounts; black: ClassificationCounts };
  includeBotView: boolean;
}

export interface ReviewOptions {
  depth?: number;
  timeMs?: number;
  includeBotView?: boolean;
  /** How many opening plies to treat as book (when the position stays balanced). */
  bookPlies?: number;
  /** Progress callback: (pliesDone, totalPlies). */
  onProgress?: (done: number, total: number) => void;
  /** Partial result as plies complete, so the UI can scrub early. */
  onPartial?: (moves: MoveAnnotation[], samples: EvalSample[]) => void;
  /** Abort the review mid-way. */
  signal?: AbortSignal;
}
