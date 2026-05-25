import type { Prediction } from '@/ml/inference/ChessModel';
import type { ProgressUpdate, SearchResult } from '@/ml/mcts';
import type { Difficulty } from './difficulty';

interface Pending {
  resolve: (v: unknown) => void;
  reject: (e: unknown) => void;
  onProgress?: (p: ProgressUpdate) => void;
}

type OutMessage =
  | { type: 'ready' }
  | { type: 'progress'; id: number; simsRun: number; bestMove: string | null; value: number }
  | { type: 'search'; id: number; result: SearchResult }
  | { type: 'prediction'; id: number; policy: Float32Array; value: number }
  | { type: 'error'; id?: number; error: string };

export interface SearchHandle {
  onProgress?: (p: ProgressUpdate) => void;
}

/**
 * Main-thread handle to the engine Web Worker (NN + MCTS). The worker is created
 * lazily by the caller (on first "play vs bot"), so tfjs loads only then and the
 * initial bundle stays small. All compute happens off the main thread.
 */
export class EngineClient {
  private worker: Worker;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private readonly ready: Promise<void>;

  constructor(modelUrl?: string) {
    this.worker = new Worker(new URL('../../workers/inference.worker.ts', import.meta.url), {
      type: 'module',
    });

    let resolveReady!: () => void;
    let rejectReady!: (e: unknown) => void;
    this.ready = new Promise<void>((res, rej) => {
      resolveReady = res;
      rejectReady = rej;
    });

    this.worker.onmessage = (e: MessageEvent<OutMessage>) => {
      const m = e.data;
      switch (m.type) {
        case 'ready':
          resolveReady();
          break;
        case 'progress':
          this.pending
            .get(m.id)
            ?.onProgress?.({ simsRun: m.simsRun, bestMove: m.bestMove, value: m.value });
          break;
        case 'search':
          this.settle(m.id, m.result);
          break;
        case 'prediction':
          this.settle(m.id, { policy: m.policy, value: m.value });
          break;
        case 'error':
          if (m.id != null) this.fail(m.id, new Error(m.error));
          else rejectReady(new Error(m.error));
          break;
      }
    };
    this.worker.onerror = (e) => rejectReady(new Error(e.message));
    this.worker.postMessage({ type: 'load', url: modelUrl });
  }

  whenReady(): Promise<void> {
    return this.ready;
  }

  predict(fen: string): Promise<Prediction> {
    return this.call<Prediction>({ type: 'predict', fen });
  }

  go(fen: string, difficulty: Difficulty, handle: SearchHandle = {}): Promise<SearchResult> {
    return this.call<SearchResult>({ type: 'go', fen, difficulty }, handle.onProgress);
  }

  analyze(fen: string, simulations = 200, handle: SearchHandle = {}): Promise<SearchResult> {
    return this.call<SearchResult>({ type: 'analyze', fen, simulations }, handle.onProgress);
  }

  stop(): void {
    this.worker.postMessage({ type: 'stop' });
  }

  reset(): void {
    this.worker.postMessage({ type: 'reset' });
  }

  terminate(): void {
    this.worker.terminate();
  }

  private call<T>(
    msg: Record<string, unknown>,
    onProgress?: (p: ProgressUpdate) => void,
  ): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: (v) => resolve(v as T), reject, onProgress });
      this.worker.postMessage({ ...msg, id });
    });
  }

  private settle(id: number, value: unknown): void {
    const p = this.pending.get(id);
    if (p) {
      this.pending.delete(id);
      p.resolve(value);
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
