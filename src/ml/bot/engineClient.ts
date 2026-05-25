import type { Prediction } from '@/ml/inference/ChessModel';
import type { ProgressUpdate, SearchResult } from '@/ml/mcts';
import type { LearnResult } from '@/ml/personalization/personalizer';
import { getDeviceId } from '@/persistence';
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
  | { type: 'learned'; id: number; result: LearnResult | null }
  | { type: 'error'; id?: number; error: string };

export interface SearchHandle {
  onProgress?: (p: ProgressUpdate) => void;
}

/** Tells the bot to personalize this move toward the given opponent. */
export interface PersonalizeInfo {
  enabled: boolean;
  botColor: 'w' | 'b';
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
        case 'learned':
          this.settle(m.id, m.result);
          break;
        case 'error':
          if (m.id != null) this.fail(m.id, new Error(m.error));
          else rejectReady(new Error(m.error));
          break;
      }
    };
    this.worker.onerror = (e) => rejectReady(new Error(e.message));
    // Inject the device id — the worker can't read localStorage but stamps its
    // own writes (player model, position memory) with it.
    this.worker.postMessage({ type: 'load', url: modelUrl, deviceId: getDeviceId() });
  }

  whenReady(): Promise<void> {
    return this.ready;
  }

  predict(fen: string): Promise<Prediction> {
    return this.call<Prediction>({ type: 'predict', fen });
  }

  go(
    fen: string,
    difficulty: Difficulty,
    handle: SearchHandle = {},
    personalize?: PersonalizeInfo,
  ): Promise<SearchResult> {
    return this.call<SearchResult>({ type: 'go', fen, difficulty, personalize }, handle.onProgress);
  }

  /** Learn from a finished game: train the player model + record blunders.
   *  Returns null if personalization couldn't run. */
  learn(gameId: string, pgn: string, humanColor: 'w' | 'b'): Promise<LearnResult | null> {
    return this.call<LearnResult | null>({ type: 'learn', gameId, pgn, humanColor });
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
