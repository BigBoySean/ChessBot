import { create } from 'zustand';
import { Chess } from 'chess.js';
import {
  getStockfish,
  reviewGame,
  REVIEW_SCHEMA_VERSION,
  type EvalSample,
  type MoveAnnotation,
  type ReviewDeps,
  type ReviewResult,
} from '@/analysis';
import { getEngine } from '@/ml/bot/engineInstance';
import { repositories } from '@/persistence';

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
  /** Loaded from cache but computed by an older engine/schema. */
  stale: boolean;
  /** True while the shown result came straight from the cache. */
  fromCache: boolean;

  startReview: (
    pgn: string,
    opts?: { gameId?: string; includeBotView?: boolean; depthMode?: DepthMode },
  ) => void;
  reanalyze: () => void;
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

/** djb2 hash → cache key for games with no saved record id. */
function hashPgn(pgn: string): string {
  let h = 5381;
  for (let i = 0; i < pgn.length; i++) h = ((h << 5) + h + pgn.charCodeAt(i)) | 0;
  return `pgn:${(h >>> 0).toString(36)}`;
}

export const useReview = create<ReviewStore>()((set, get) => {
  async function run(
    pgn: string,
    gameId: string | null,
    depthMode: DepthMode,
    includeBotView: boolean,
    force = false,
  ) {
    abortCtrl?.abort();
    abortCtrl = new AbortController();
    const positions = positionsOf(pgn);
    const cacheKey = gameId ?? hashPgn(pgn);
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
      stale: false,
      fromCache: false,
    });

    // Cache: instant load if a stored review exists. Stale (older engine/schema)
    // reviews still load, flagged so the UI can offer a re-analyze.
    if (!force) {
      try {
        const cached = await repositories.reviews.get(cacheKey);
        if (cached) {
          const result = cached.review as ReviewResult;
          const fresh =
            cached.reviewSchemaVersion === REVIEW_SCHEMA_VERSION && cached.engine === ENGINE_ID;
          set({
            status: 'done',
            result,
            moves: result.moves,
            evalSamples: result.evalSamples,
            stale: !fresh,
            fromCache: true,
          });
          return;
        }
      } catch {
        // cache unavailable — fall through to a fresh analysis
      }
    }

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
        void repositories.reviews.upsert({
          id: cacheKey,
          updatedAt: 0,
          schemaVersion: 0,
          deviceId: '',
          engine: ENGINE_ID,
          reviewSchemaVersion: REVIEW_SCHEMA_VERSION,
          review: result,
        });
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
    stale: false,
    fromCache: false,

    startReview: (pgn, opts = {}) =>
      void run(
        pgn,
        opts.gameId ?? null,
        opts.depthMode ?? get().depthMode,
        opts.includeBotView ?? false,
      ),

    reanalyze: () => {
      const { pgn, gameId, depthMode, includeBotView } = get();
      if (pgn) void run(pgn, gameId, depthMode, includeBotView, true);
    },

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
      if (pgn) void run(pgn, gameId, m, includeBotView, true);
      else set({ depthMode: m });
    },
  };
});
