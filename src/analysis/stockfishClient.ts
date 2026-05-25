import type { AnalysisResult, AnalyzeOptions } from './types';

/**
 * Main-thread handle to the Stockfish bridge worker — mirrors the EngineClient
 * pattern (lazy worker, promise-per-id, no direct worker messaging from feature
 * code). This is the ONLY way feature code talks to Stockfish.
 */
type OutMessage =
  | { type: 'ready'; multi: boolean }
  | { type: 'analysis'; id: number; result: AnalysisResult }
  | { type: 'info'; id: number; result: AnalysisResult }
  | { type: 'error'; id?: number; error: string };

interface Pending {
  resolve: (r: AnalysisResult) => void;
  reject: (e: unknown) => void;
  onInfo?: (r: AnalysisResult) => void;
}

/** Resolve the served engine builds (multi-threaded preferred, single fallback). */
function engineCandidates(): { url: string; multi: boolean }[] {
  const base = import.meta.env.BASE_URL;
  const url = (file: string) => new URL(`${base}stockfish/${file}`, self.location.href).href;
  const canMulti =
    typeof crossOriginIsolated !== 'undefined' &&
    crossOriginIsolated &&
    typeof SharedArrayBuffer !== 'undefined';
  const single = { url: url('stockfish-18-lite-single.js'), multi: false };
  return canMulti ? [{ url: url('stockfish-18-lite.js'), multi: true }, single] : [single];
}

export class StockfishClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private readyPromise: Promise<void> | null = null;
  private multiThreaded = false;

  /** Spawn the worker + load the engine (idempotent). */
  init(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL('../workers/stockfish.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker = worker;
      worker.onmessage = (e: MessageEvent<OutMessage>) => {
        const m = e.data;
        switch (m.type) {
          case 'ready':
            this.multiThreaded = m.multi;
            resolve();
            break;
          case 'analysis':
            this.settle(m.id, m.result);
            break;
          case 'info':
            this.pending.get(m.id)?.onInfo?.(m.result);
            break;
          case 'error':
            if (m.id != null) this.fail(m.id, new Error(m.error));
            else reject(new Error(m.error));
            break;
        }
      };
      worker.onerror = (e) => reject(new Error(e.message));
      worker.postMessage({ type: 'init', candidates: engineCandidates() });
    });
    return this.readyPromise;
  }

  get isMultiThreaded(): boolean {
    return this.multiThreaded;
  }

  /** Analyze a position. Resolves with the final result; `opts.onInfo` streams
   *  intermediate results as the search deepens (for live analysis). */
  async analyze(fen: string, opts: AnalyzeOptions = {}): Promise<AnalysisResult> {
    await this.init();
    const id = this.nextId++;
    return new Promise<AnalysisResult>((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onInfo: opts.onInfo });
      this.worker!.postMessage({
        type: 'analyze',
        id,
        fen,
        depth: opts.depth,
        timeMs: opts.timeMs,
        multipv: opts.multipv,
        emitProgress: !!opts.onInfo,
      });
    });
  }

  /** Halt the current search (its in-flight analyze resolves with best-so-far). */
  stop(): void {
    this.worker?.postMessage({ type: 'stop' });
  }

  /** Set the sticky default MultiPV for subsequent analyses. */
  multipv(n: number): void {
    this.worker?.postMessage({ type: 'multipv', n });
  }

  terminate(): void {
    this.worker?.terminate();
    this.worker = null;
    this.readyPromise = null;
  }

  private settle(id: number, result: AnalysisResult): void {
    const p = this.pending.get(id);
    if (p) {
      this.pending.delete(id);
      p.resolve(result);
    }
  }

  private fail(id: number, err: unknown): void {
    const p = this.pending.get(id);
    if (p) {
      this.pending.delete(id);
      p.reject(err);
    }
  }
}

let instance: StockfishClient | null = null;

/** Lazily create the shared Stockfish client (spawns the worker on first use). */
export function getStockfish(): StockfishClient {
  return (instance ??= new StockfishClient());
}

export function hasStockfish(): boolean {
  return instance !== null;
}
