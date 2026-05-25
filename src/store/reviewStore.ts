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
import type { MoveInfo } from '@/game/types';

export type ReviewStatus = 'idle' | 'analyzing' | 'done' | 'error';
export type EngineView = 'stockfish' | 'bot';
export type DepthMode = 'fast' | 'deep';
/** Guided-walkthrough state machine. */
export type WalkState = 'idle' | 'playing' | 'paused' | 'done';

/** Classifications the walkthrough auto-pauses on (the moments worth studying). */
function isPauseWorthy(m: MoveAnnotation | undefined): boolean {
  return (
    !!m &&
    (m.classification === 'mistake' ||
      m.classification === 'blunder' ||
      m.classification === 'missed_mate')
  );
}

/** Fast/deep map to the spec's depth + per-move time caps. */
export const DEPTH_PRESETS: Record<DepthMode, { depth: number; timeMs: number }> = {
  fast: { depth: 18, timeMs: 1500 },
  deep: { depth: 22, timeMs: 5000 },
};
const BOT_SIMS = 100;
const ENGINE_ID = 'stockfish-18.0.7';

/** Loading preview: one move every this many ms. */
export const LOADING_MOVE_MS = 600;
/** Walkthrough playback interval per speed setting (1×…4×). */
export const SPEED_MS: Record<1 | 2 | 3 | 4, number> = { 1: 3000, 2: 2000, 3: 1000, 4: 500 };

interface ReviewStore {
  open: boolean;
  status: ReviewStatus;
  gameId: string | null;
  pgn: string | null;
  /** FENs for every ply (0 = start position). */
  positions: string[];
  /** The move that produced each position (index ply-1), for board animation. */
  lastMoves: MoveInfo[];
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
  /** Guided walkthrough state. */
  walk: WalkState;
  /** The loading-state board preview is auto-playing through the game. */
  previewActive: boolean;
  /** The human's color in the reviewed game (for coach phrasing). */
  humanColor: 'white' | 'black';
  /** Stable key for this game (game id or PGN hash) — used for review + chat caches. */
  cacheKey: string | null;

  startReview: (
    pgn: string,
    opts?: {
      gameId?: string;
      includeBotView?: boolean;
      depthMode?: DepthMode;
      humanColor?: 'white' | 'black';
    },
  ) => void;
  reanalyze: () => void;
  cancel: () => void;
  closeReview: () => void;
  // walkthrough controls
  beginWalkthrough: () => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  advance: (pauseOnMistakes: boolean) => void;
  stepForward: () => void;
  stepBack: () => void;
  restart: () => void;
  toEnd: () => void;
  jumpToMove: (ply: number) => void;
  previewStep: () => void;
  setView: (v: EngineView) => void;
  setDepthMode: (m: DepthMode) => void;
}

let abortCtrl: AbortController | null = null;

function buildPositions(pgn: string): { positions: string[]; lastMoves: MoveInfo[] } {
  const g = new Chess();
  g.loadPgn(pgn);
  const v = g.history({ verbose: true });
  const positions = v.length ? [v[0]!.before] : [new Chess().fen()];
  const lastMoves: MoveInfo[] = [];
  for (const m of v) {
    positions.push(m.after);
    lastMoves.push({
      from: m.from,
      to: m.to,
      san: m.san,
      color: m.color,
      piece: m.piece,
      flags: m.flags,
      ...(m.captured ? { captured: m.captured } : {}),
      ...(m.promotion ? { promotion: m.promotion } : {}),
    });
  }
  return { positions, lastMoves };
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
    humanColor: 'white' | 'black',
    force = false,
  ) {
    abortCtrl?.abort();
    abortCtrl = new AbortController();
    const { positions, lastMoves } = buildPositions(pgn);
    const cacheKey = gameId ?? hashPgn(pgn);
    set({
      open: true,
      status: 'analyzing',
      gameId,
      pgn,
      positions,
      lastMoves,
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
      walk: 'idle',
      previewActive: true, // loading preview plays while Stockfish analyzes
      humanColor,
      cacheKey,
    });

    // Cache: instant load if a stored review exists. No analysis wait → no preview;
    // the walkthrough begins straight away. Stale reviews load flagged for re-analyze.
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
            previewActive: false,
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

  const lastPly = () => get().positions.length - 1;
  const clamp = (n: number) => Math.max(0, Math.min(lastPly(), n));

  return {
    open: false,
    status: 'idle',
    gameId: null,
    pgn: null,
    positions: [],
    lastMoves: [],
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
    walk: 'idle',
    previewActive: false,
    humanColor: 'white',
    cacheKey: null,

    startReview: (pgn, opts = {}) =>
      void run(
        pgn,
        opts.gameId ?? null,
        opts.depthMode ?? get().depthMode,
        opts.includeBotView ?? false,
        opts.humanColor ?? 'white',
      ),

    reanalyze: () => {
      const { pgn, gameId, depthMode, includeBotView, humanColor } = get();
      if (pgn) void run(pgn, gameId, depthMode, includeBotView, humanColor, true);
    },

    cancel: () => {
      abortCtrl?.abort();
      // Keep whatever partial results came in so the user can still scrub.
      set({ status: 'done' });
    },

    closeReview: () => {
      abortCtrl?.abort();
      set({ open: false, status: 'idle', walk: 'idle', previewActive: false });
    },

    // ---- guided walkthrough ----
    beginWalkthrough: () => {
      if (get().walk !== 'idle') return;
      set({ ply: 0, walk: 'playing' });
    },
    play: () => {
      const ply = get().ply >= lastPly() ? 0 : get().ply;
      set({ ply, walk: 'playing', previewActive: false });
    },
    pause: () => set({ walk: 'paused' }),
    togglePlay: () => (get().walk === 'playing' ? get().pause() : get().play()),
    advance: (pauseOnMistakes) => {
      const { ply, walk, moves } = get();
      const last = lastPly();
      if (ply >= last) {
        set({ walk: 'done' });
        return;
      }
      const next = ply + 1;
      let nextWalk: WalkState = walk;
      if (pauseOnMistakes && isPauseWorthy(moves[next - 1])) nextWalk = 'paused';
      else if (next >= last) nextWalk = 'done';
      set({ ply: next, walk: nextWalk });
    },
    stepForward: () => {
      const next = clamp(get().ply + 1);
      const walk = get().walk;
      set({
        ply: next,
        previewActive: false,
        walk: next >= lastPly() ? 'done' : walk === 'idle' || walk === 'done' ? 'paused' : walk,
      });
    },
    stepBack: () => set({ ply: clamp(get().ply - 1), walk: 'paused', previewActive: false }),
    restart: () => set({ ply: 0, walk: 'playing', previewActive: false }),
    toEnd: () => set({ ply: lastPly(), walk: 'done', previewActive: false }),
    jumpToMove: (n) => set({ ply: clamp(n), walk: 'paused', previewActive: false }),
    previewStep: () => {
      const ply = get().ply;
      if (ply >= lastPly()) set({ previewActive: false });
      else set({ ply: ply + 1 });
    },

    setView: (v) => {
      if (v === 'bot' && !get().includeBotView) return;
      set({ view: v });
    },
    setDepthMode: (m) => {
      const { pgn, gameId, includeBotView, humanColor } = get();
      if (pgn) void run(pgn, gameId, m, includeBotView, humanColor, true);
      else set({ depthMode: m });
    },
  };
});
