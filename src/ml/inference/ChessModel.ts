import * as tf from '@tensorflow/tfjs';
import { encodeBoard, INPUT_SIZE, POLICY_SIZE } from '@/ml/encoding';

export interface Prediction {
  /** Softmax over the 4672 policy indices. */
  policy: Float32Array;
  /** Value in [-1, 1] from the side-to-move's perspective. */
  value: number;
}

interface Pending {
  fen: string;
  resolve: (p: Prediction) => void;
  reject: (e: unknown) => void;
}

/**
 * Loads a trained model and runs batched inference. Calls made in the same tick
 * are coalesced into one forward pass (queue + microtask flush), which keeps the
 * UI/MCTS path efficient. Backend-agnostic (browser tfjs); intended to run in a
 * Web Worker so the main thread never blocks.
 */
export class ChessModel {
  private model: tf.LayersModel | null = null;
  private queue: Pending[] = [];
  private flushScheduled = false;

  constructor(private readonly maxBatch = 64) {}

  get loaded(): boolean {
    return this.model !== null;
  }

  /** The raw layers model (for building personalization sub-models). */
  get layers(): tf.LayersModel | null {
    return this.model;
  }

  async load(url: string): Promise<void> {
    // Prefer the GPU (WebGL via OffscreenCanvas in the worker); fall back to CPU.
    try {
      await tf.setBackend('webgl');
    } catch {
      // WebGL unavailable in this worker — stay on the default backend.
    }
    await tf.ready();
    this.model = await tf.loadLayersModel(url);
    // Warm up the kernels so the first real predict isn't penalized.
    const warm = this.model.predict(tf.zeros([1, 8, 8, 19])) as tf.Tensor[];
    await Promise.all(warm.map((t) => t.data()));
    warm.forEach((t) => t.dispose());
  }

  predict(fen: string): Promise<Prediction> {
    return new Promise((resolve, reject) => {
      this.queue.push({ fen, resolve, reject });
      this.schedule();
    });
  }

  private schedule(): void {
    if (this.flushScheduled) return;
    this.flushScheduled = true;
    queueMicrotask(() => {
      this.flushScheduled = false;
      void this.flush();
    });
  }

  /** Async so GPU readback (tensor.data()) doesn't block the worker thread,
   *  keeping it responsive to incoming messages between batches. */
  private async flush(): Promise<void> {
    if (!this.model || this.queue.length === 0) return;
    const batch = this.queue.splice(0, this.maxBatch);
    if (this.queue.length > 0) this.schedule();

    const n = batch.length;
    const data = new Float32Array(n * INPUT_SIZE);
    for (let i = 0; i < n; i++) data.set(encodeBoard(batch[i]!.fen), i * INPUT_SIZE);

    const xs = tf.tensor4d(data, [n, 8, 8, 19]);
    let policy: tf.Tensor | undefined;
    let value: tf.Tensor | undefined;
    try {
      [policy, value] = this.model.predict(xs) as tf.Tensor[];
      const [policies, values] = await Promise.all([
        policy!.data() as Promise<Float32Array>,
        value!.data() as Promise<Float32Array>,
      ]);
      for (let i = 0; i < n; i++) {
        batch[i]!.resolve({
          policy: policies.slice(i * POLICY_SIZE, (i + 1) * POLICY_SIZE),
          value: values[i]!,
        });
      }
    } catch (e) {
      for (const b of batch) b.reject(e);
    } finally {
      xs.dispose();
      policy?.dispose();
      value?.dispose();
    }
  }

  dispose(): void {
    this.model?.dispose();
    this.model = null;
  }
}
