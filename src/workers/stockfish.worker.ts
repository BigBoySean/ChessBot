/// <reference lib="webworker" />
import { parseBestmove, parseInfoLine, type ParsedInfo } from '@/analysis/uci';
import type { AnalysisResult } from '@/analysis/types';

/**
 * Stockfish bridge worker. It owns a *nested* Web Worker running the raw
 * Stockfish-WASM engine (the engine file behaves as a UCI worker on its own) and
 * translates between the app's typed protocol and UCI text. This keeps all UCI
 * parsing off the main thread and keeps Stockfish fully isolated from the NN
 * inference worker — two workers, two engines, no shared state.
 *
 * The engine URLs are passed in from the main thread (which knows BASE_URL): the
 * multi-threaded lite build first (needs cross-origin isolation + SharedArrayBuffer),
 * then the single-threaded lite build as a always-works fallback.
 */
const ctx = self as unknown as DedicatedWorkerGlobalScope;

let engine: Worker | null = null;
let ready = false;
let multiPv = 1;

interface AnalyzeRequest {
  id: number;
  fen: string;
  depth?: number;
  timeMs?: number;
  multipv?: number;
  emitProgress: boolean;
}

interface Active extends AnalyzeRequest {
  lines: Map<number, ParsedInfo>;
  timer: ReturnType<typeof setTimeout> | null;
}

let activeSearch: Active | null = null;
let pendingNext: AnalyzeRequest | null = null;

const send = (cmd: string): void => engine?.postMessage(cmd);

function threadCount(): number {
  const hc = (self.navigator?.hardwareConcurrency ?? 2) | 0;
  return Math.max(1, Math.min(4, hc - 1));
}

function buildResult(a: Active): AnalysisResult {
  const lines = [...a.lines.values()].sort((x, y) => x.multipv - y.multipv);
  const top = lines[0];
  return {
    depth: top?.depth ?? 0,
    nodes: top?.nodes ?? 0,
    bestMove: top?.pv[0] ?? null,
    eval: top?.eval ?? { cp: 0, mate: null },
    lines: lines.map((l) => ({ multipv: l.multipv, eval: l.eval, pv: l.pv, depth: l.depth })),
  };
}

function startAnalyze(req: AnalyzeRequest): void {
  const pv = req.multipv ?? multiPv;
  send(`setoption name MultiPV value ${pv}`);
  activeSearch = { ...req, lines: new Map(), timer: null };
  send(`position fen ${req.fen}`);
  if (req.timeMs) {
    activeSearch.timer = setTimeout(() => send('stop'), req.timeMs);
  }
  send(req.depth ? `go depth ${req.depth}` : 'go infinite');
}

function finalize(bestMove: string | null): void {
  if (!activeSearch) return;
  const a = activeSearch;
  if (a.timer) clearTimeout(a.timer);
  activeSearch = null;

  const result = buildResult(a);
  if (bestMove && !result.bestMove) result.bestMove = bestMove;
  ctx.postMessage({ type: 'analysis', id: a.id, result });

  if (pendingNext) {
    const next = pendingNext;
    pendingNext = null;
    startAnalyze(next);
  }
}

function onEngineLine(line: string): void {
  const info = parseInfoLine(line);
  if (info && activeSearch) {
    activeSearch.lines.set(info.multipv, info);
    if (activeSearch.emitProgress && info.multipv === 1) {
      ctx.postMessage({ type: 'info', id: activeSearch.id, result: buildResult(activeSearch) });
    }
    return;
  }
  if (line.startsWith('bestmove')) finalize(parseBestmove(line));
}

/** Handshake one engine build; resolve once it reports readyok. */
function tryInit(url: string, multi: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    let w: Worker;
    try {
      w = new Worker(url);
    } catch (e) {
      reject(e);
      return;
    }
    engine = w;
    let stage: 'uci' | 'ready' = 'uci';
    const timeout = setTimeout(() => reject(new Error('init timeout')), 20000);

    w.onerror = (e) => {
      clearTimeout(timeout);
      reject(new Error(e.message || 'engine worker error'));
    };
    w.onmessage = (ev: MessageEvent) => {
      const line = typeof ev.data === 'string' ? ev.data : '';
      if (stage === 'uci' && line.includes('uciok')) {
        stage = 'ready';
        send('setoption name Hash value 64');
        if (multi) send(`setoption name Threads value ${threadCount()}`);
        send('isready');
      } else if (stage === 'ready' && line.includes('readyok')) {
        clearTimeout(timeout);
        w.onmessage = (e2: MessageEvent) =>
          onEngineLine(typeof e2.data === 'string' ? e2.data : '');
        resolve();
      }
    };
    w.postMessage('uci');
  });
}

async function init(candidates: { url: string; multi: boolean }[]): Promise<void> {
  for (const c of candidates) {
    try {
      await tryInit(c.url, c.multi);
      ready = true;
      ctx.postMessage({ type: 'ready', multi: c.multi });
      return;
    } catch {
      engine?.terminate();
      engine = null;
    }
  }
  ctx.postMessage({ type: 'error', error: 'Stockfish failed to initialize (all builds)' });
}

type InMessage =
  | { type: 'init'; candidates: { url: string; multi: boolean }[] }
  | {
      type: 'analyze';
      id: number;
      fen: string;
      depth?: number;
      timeMs?: number;
      multipv?: number;
      emitProgress?: boolean;
    }
  | { type: 'stop' }
  | { type: 'multipv'; n: number };

ctx.onmessage = (e: MessageEvent<InMessage>) => {
  const msg = e.data;
  switch (msg.type) {
    case 'init':
      void init(msg.candidates);
      break;
    case 'multipv':
      multiPv = Math.max(1, msg.n | 0);
      break;
    case 'analyze': {
      if (!engine || !ready) {
        ctx.postMessage({ type: 'error', id: msg.id, error: 'engine not ready' });
        return;
      }
      const req: AnalyzeRequest = {
        id: msg.id,
        fen: msg.fen,
        depth: msg.depth,
        timeMs: msg.timeMs,
        multipv: msg.multipv,
        emitProgress: msg.emitProgress ?? false,
      };
      if (activeSearch) {
        pendingNext = req; // interrupt current; it finalizes, then this starts
        send('stop');
      } else {
        startAnalyze(req);
      }
      break;
    }
    case 'stop':
      pendingNext = null;
      if (activeSearch) send('stop');
      break;
  }
};
