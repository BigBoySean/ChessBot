import type { Prediction } from './ChessModel';

interface Resolver {
  resolve: (p: Prediction) => void;
  reject: (e: unknown) => void;
}

type OutMessage =
  | { type: 'ready' }
  | { type: 'result'; id: number; policy: Float32Array; value: number }
  | { type: 'error'; id?: number; error: string };

/**
 * Main-thread handle to the inference Web Worker. Keeps the UI thread free; the
 * worker batches predict() calls internally.
 */
export class InferenceClient {
  private worker: Worker;
  private nextId = 1;
  private pending = new Map<number, Resolver>();
  private readonly ready: Promise<void>;

  constructor(modelUrl = '/models/model-best/model.json') {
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
      if (m.type === 'ready') {
        resolveReady();
      } else if (m.type === 'result') {
        const p = this.pending.get(m.id);
        if (p) {
          this.pending.delete(m.id);
          p.resolve({ policy: m.policy, value: m.value });
        }
      } else if (m.type === 'error') {
        if (m.id != null) {
          const p = this.pending.get(m.id);
          if (p) {
            this.pending.delete(m.id);
            p.reject(new Error(m.error));
          }
        } else {
          rejectReady(new Error(m.error));
        }
      }
    };

    this.worker.postMessage({ type: 'load', url: modelUrl });
  }

  whenReady(): Promise<void> {
    return this.ready;
  }

  predict(fen: string): Promise<Prediction> {
    const id = this.nextId++;
    return new Promise<Prediction>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ type: 'predict', id, fen });
    });
  }

  terminate(): void {
    this.worker.terminate();
  }
}
