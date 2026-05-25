import { create } from 'zustand';
import { Chess } from 'chess.js';
import {
  getStockfish,
  reviewGame,
  type EvalSample,
  type MoveAnnotation,
  type ReviewDeps,
  type ReviewResult,
} from '@/analysis';
import { getEngine } from '@/ml/bot/engineInstance';

export type ReviewStatus = 'idle' | 'analyzing' | 'done' | 'error';
export type EngineView = 'stockfish' | 'bot';
export type DepthMode = 'fast' | 'deep';

/** Fast/deep map to the spec's depth + per-move time caps. */
export const DEPTH_PRESETS: Record<DepthMode, { depth: number; timeMs: number }> = {
  fast: { depth: 18, timeMs: 1500 },
  deep: { depth: 22, timeMs: 5000 },
};
const BOT_SIMS = 100;
const ENGINE_ID = 'stockfish-18.0.7';

interface ReviewStore {
  open: boolean;
  status: ReviewStatus;
  gameId: string | null;
  pgn: string | null;
  /** FENs for every ply (0 = start position). */
  positions: string[];
  moves: MoveAnnotation[];
  evalSamples: EvalSample[];
  result: ReviewResult | null;
  /** Current view ply (index into positions). */
  ply: number;
  view: EngineView;
  depthMode: DepthMode;
  includeBotView: boolean;
  progress: { done: number; total: number };
  error: string | null;

  startReview: (
    pgn: string,
    opts?: { gameId?: string; includeBotView?: boolean; depthMode?: DepthMode },
  ) => void;
  cancel: () => void;
  closeReview: () => void;
  gotoPly: (n: number) => void;
  step: (delta: number) => void;
  toStart: () => void;
  toEnd: () => void;
  setView: (v: EngineView) => void;
  setDepthMode: (m: DepthMode) => void;
}

let abortCtrl: AbortController | null = null;

function positionsOf(pgn: string): string[] {
  const g = new Chess();
  g.loadPgn(pgn);
  const v = g.history({ verbose: true });
  const fens = v.length ? [v[0]!.before] : [new Chess().fen()];
  for (const m of v) fens.push(m.after);
  return fens;
}

export const useReview = create<ReviewStore>()((set, get) => {
  function run(pgn: string, gameId: string | null, depthMode: DepthMode, includeBotView: boolean) {
    abortCtrl?.abort();
    abortCtrl = new AbortController();
    const positions = positionsOf(pgn);
    set({
      open: true,
      status: 'analyzing',
      gameId,
      pgn,
      positions,
      moves: [],
      evalSamples: [],
      result: null,
      ply: 0,
      view: 'stockfish',
      depthMode,
      includeBotView,
      progress: { done: 0, total: positions.length },
      error: null,
    });

    const { depth, timeMs } = DEPTH_PRESETS[depthMode];
    const sf = getStockfish();
    const deps: ReviewDeps = {
      analyze: (fen, o) => sf.analyze(fen, { depth: o.depth, timeMs: o.timeMs, multipv: 1 }),
      engineId: ENGINE_ID,
    };
    if (includeBotView) {
      deps.botAnalyze = async (fen) => {
        const r = await getEngine().analyze(fen, BOT_SIMS);
        return {
          value: r.value,
          bestMove: r.bestMove,
          topMoves: r.visitCounts.map((v) => ({ move: v.move, visits: v.visits })),
        };
      };
    }

    reviewGame(pgn, deps, {
      depth,
      timeMs,
      includeBotView,
      signal: abortCtrl.signal,
      onProgress: (done, total) => set({ progress: { done, total } }),
      onPartial: (moves, evalSamples) => set({ moves, evalSamples }),
    })
      .then((result) => {
        set({ status: 'done', result, moves: result.moves, evalSamples: result.evalSamples });
      })
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        set({ status: 'error', error: String(e) });
      });
  }

  return {
    open: false,
    status: 'idle',
    gameId: null,
    pgn: null,
    positions: [],
    moves: [],
    evalSamples: [],
    result: null,
    ply: 0,
    view: 'stockfish',
    depthMode: 'fast',
    includeBotView: false,
    progress: { done: 0, total: 0 },
    error: null,

    startReview: (pgn, opts = {}) =>
      run(
        pgn,
        opts.gameId ?? null,
        opts.depthMode ?? get().depthMode,
        opts.includeBotView ?? false,
      ),

    cancel: () => {
      abortCtrl?.abort();
      // Keep whatever partial results came in so the user can still scrub.
      set({ status: 'done' });
    },

    closeReview: () => {
      abortCtrl?.abort();
      set({ open: false, status: 'idle' });
    },

    gotoPly: (n) => {
      const max = get().positions.length - 1;
      set({ ply: Math.max(0, Math.min(max, n)) });
    },
    step: (delta) => get().gotoPly(get().ply + delta),
    toStart: () => set({ ply: 0 }),
    toEnd: () => set({ ply: Math.max(0, get().positions.length - 1) }),

    setView: (v) => {
      if (v === 'bot' && !get().includeBotView) return;
      set({ view: v });
    },
    setDepthMode: (m) => {
      const { pgn, gameId, includeBotView } = get();
      if (pgn) run(pgn, gameId, m, includeBotView);
      else set({ depthMode: m });
    },
  };
});
