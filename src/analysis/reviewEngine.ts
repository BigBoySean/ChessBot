import { Chess } from 'chess.js';
import { MATE_CP, negateEval, type EngineEval } from './uci';
import { centipawnLoss, classifyMove } from './classifyMove';
import type {
  AnalysisResult,
  BotView,
  ClassificationCounts,
  EvalSample,
  MoveAnnotation,
  ReviewOptions,
  ReviewResult,
} from './types';

/** Bump when the review computation changes so cached reviews invalidate. */
export const REVIEW_SCHEMA_VERSION = 1;

const DEFAULT_DEPTH = 18;
const DEFAULT_TIME_MS = 1500;
const DEFAULT_BOOK_PLIES = 8;

/** What the bot (NN) reports for one position (side-to-move POV value). */
export interface BotAnalysis {
  value: number;
  bestMove: string | null;
  topMoves: { move: string; visits: number }[];
}

export interface ReviewDeps {
  /** Objective engine (Stockfish) analysis of a position. */
  analyze: (fen: string, opts: { depth?: number; timeMs?: number }) => Promise<AnalysisResult>;
  /** Optional NN analysis for the compare-engines view. */
  botAnalyze?: (fen: string) => Promise<BotAnalysis>;
  /** Engine identity stored on the result (for cache invalidation). */
  engineId?: string;
}

const sideToMove = (fen: string): 'w' | 'b' => (fen.split(' ')[1] === 'b' ? 'b' : 'w');

const uciToObj = (uci: string) => ({
  from: uci.slice(0, 2),
  to: uci.slice(2, 4),
  promotion: uci.length > 4 ? uci[4] : undefined,
});

function sanOf(fen: string, uci: string): string | null {
  try {
    const c = new Chess(fen);
    const m = c.move(uciToObj(uci));
    return m ? m.san : null;
  } catch {
    return null;
  }
}

function emptyCounts(): ClassificationCounts {
  return {
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    missed_mate: 0,
    only_move: 0,
    book: 0,
  };
}

/** White-POV eval of a position; terminal positions are scored directly. */
function evalPosition(fen: string, res: AnalysisResult | null): EngineEval {
  const stm = sideToMove(fen);
  if (!res) {
    return { cp: 0, mate: null };
  }
  return stm === 'w' ? res.eval : negateEval(res.eval);
}

/**
 * Review a full game: evaluate every position, classify every move, and build the
 * eval curve. Stockfish runs through the injected `analyze` so this stays pure and
 * testable. Emits progress + partial results and honors an AbortSignal.
 */
export async function reviewGame(
  pgn: string,
  deps: ReviewDeps,
  opts: ReviewOptions = {},
): Promise<ReviewResult> {
  const depth = opts.depth ?? DEFAULT_DEPTH;
  const timeMs = opts.timeMs ?? DEFAULT_TIME_MS;
  const bookPlies = opts.bookPlies ?? DEFAULT_BOOK_PLIES;
  const includeBotView = !!opts.includeBotView && !!deps.botAnalyze;

  const game = new Chess();
  game.loadPgn(pgn);
  const verbose = game.history({ verbose: true });

  // Positions to evaluate: the start, then the position after each move.
  const fens: string[] = verbose.length ? [verbose[0]!.before] : [new Chess().fen()];
  for (const v of verbose) fens.push(v.after);
  const total = fens.length;

  const evalsWhite: EngineEval[] = [];
  const results: (AnalysisResult | null)[] = [];
  const botViews: (BotView | undefined)[] = [];
  const evalSamples: EvalSample[] = [];
  const moves: MoveAnnotation[] = [];

  const abort = () => {
    if (opts.signal?.aborted) throw new DOMException('Review aborted', 'AbortError');
  };

  for (let k = 0; k < total; k++) {
    abort();
    const fen = fens[k]!;
    const terminal = new Chess(fen);

    let res: AnalysisResult | null;
    if (terminal.isGameOver()) {
      const ev: EngineEval = terminal.isCheckmate()
        ? { cp: -MATE_CP, mate: 0 } // side to move is mated
        : { cp: 0, mate: null }; // stalemate / draw
      res = { depth: 0, nodes: 0, bestMove: null, eval: ev, lines: [] };
    } else {
      res = await deps.analyze(fen, { depth, timeMs });
    }
    results[k] = res;
    const evalWhite = evalPosition(fen, res);
    evalsWhite[k] = evalWhite;

    let botValueWhite: number | undefined;
    if (includeBotView && !terminal.isGameOver()) {
      const bv = await deps.botAnalyze!(fen);
      const valueWhite = sideToMove(fen) === 'w' ? bv.value : -bv.value;
      botViews[k] = { valueWhite, bestMove: bv.bestMove, topMoves: bv.topMoves };
      botValueWhite = valueWhite;
    }
    evalSamples.push({ ply: k, eval: evalWhite, botValueWhite });
    opts.onProgress?.(k + 1, total);

    // Finalize the move that landed on position k (i.e. move i = k - 1).
    if (k >= 1) {
      const i = k - 1;
      const mv = verbose[i]!;
      const before = evalsWhite[i]!;
      const after = evalWhite;
      const mover = mv.color;
      const fenBefore = fens[i]!;

      const deliversMate = terminal.isCheckmate();
      const onlyMove = new Chess(fenBefore).moves().length === 1;
      const balanced =
        before.mate == null &&
        after.mate == null &&
        Math.abs(before.cp) < 100 &&
        Math.abs(after.cp) < 100;
      const isOpeningBook = i < bookPlies && balanced;

      const cpLoss = deliversMate ? 0 : centipawnLoss(before.cp, after.cp, mover);
      const classification = deliversMate
        ? 'best'
        : classifyMove({
            cpBefore: before.cp,
            cpAfter: after.cp,
            sideToMove: mover,
            isOpeningBook,
            onlyMove,
            mateBefore: before.mate,
            mateAfter: after.mate,
          });

      const bestUci = results[i]?.bestMove ?? null;
      moves.push({
        ply: i,
        color: mover,
        san: mv.san,
        uci: mv.lan,
        classification,
        cpLoss,
        evalBefore: before,
        evalAfter: after,
        bestMove: bestUci,
        bestSan: bestUci ? sanOf(fenBefore, bestUci) : null,
        bestLine: results[i]?.lines[0]?.pv ?? [],
        botView: botViews[i],
      });
      opts.onPartial?.(moves.slice(), evalSamples.slice());
    }
  }

  const summary = { white: emptyCounts(), black: emptyCounts() };
  for (const m of moves) {
    (m.color === 'w' ? summary.white : summary.black)[m.classification] += 1;
  }

  return {
    schemaVersion: REVIEW_SCHEMA_VERSION,
    engine: deps.engineId ?? 'stockfish-18.0.7',
    depth,
    moves,
    evalSamples,
    summary,
    includeBotView,
  };
}
