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

  async load(url: string): Promise<void> {
    await tf.ready();
    this.model = await tf.loadLayersModel(url);
    // Warm up the kernels so the first real predict isn't penalized.
    tf.tidy(() => {
      const out = this.model!.predict(tf.zeros([1, 8, 8, 19])) as tf.Tensor[];
      out.forEach((t) => t.dataSync());
    });
  }

  predict(fen: string): Promise<Prediction> {
    return new Promise((resolve, reject) => {
      this.queue.push({ fen, resolve, reject });
      if (!this.flushScheduled) {
        this.flushScheduled = true;
        queueMicrotask(() => {
          this.flushScheduled = false;
          this.flush();
        });
      }
    });
  }

  private flush(): void {
    if (!this.model || this.queue.length === 0) return;
    const batch = this.queue.splice(0, this.maxBatch);
    if (this.queue.length > 0) {
      // More than one batch worth queued — schedule the remainder.
      this.flushScheduled = true;
      queueMicrotask(() => {
        this.flushScheduled = false;
        this.flush();
      });
    }

    const n = batch.length;
    const data = new Float32Array(n * INPUT_SIZE);
    for (let i = 0; i < n; i++) data.set(encodeBoard(batch[i]!.fen), i * INPUT_SIZE);

    try {
      const { policies, values } = tf.tidy(() => {
        const xs = tf.tensor4d(data, [n, 8, 8, 19]);
        const [policy, value] = this.model!.predict(xs) as tf.Tensor[];
        return {
          policies: policy!.dataSync() as Float32Array,
          values: value!.dataSync() as Float32Array,
        };
      });
      for (let i = 0; i < n; i++) {
        batch[i]!.resolve({
          policy: policies.slice(i * POLICY_SIZE, (i + 1) * POLICY_SIZE),
          value: values[i]!,
        });
      }
    } catch (e) {
      for (const b of batch) b.reject(e);
    }
  }

  dispose(): void {
    this.model?.dispose();
    this.model = null;
  }
}
