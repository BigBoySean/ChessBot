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
