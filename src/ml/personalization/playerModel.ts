import type * as tfTypes from '@tensorflow/tfjs';
import { NUM_PLANES, POLICY_SIZE } from '../encoding';

/**
 * The per-user "player move model": a small, policy-only network that learns to
 * imitate *how this specific human plays*. It is trained incrementally in the
 * worker after each game on the human's own moves, then used to bias the bot's
 * search toward play this opponent finds awkward (see {@link file://./../mcts}).
 *
 * Deliberately tiny — 2 residual blocks at 32 channels, policy head only (no
 * value head). With the convolutional policy head this is ~50k parameters, an
 * order of magnitude smaller than the ~1.5M main net, so a few epochs of fit()
 * on ~30 positions/game is cheap even on the CPU backend in a Web Worker.
 *
 * Like the main net, the `tf` namespace is injected so this module is portable
 * across tfjs-node (tests) and @tensorflow/tfjs (the browser worker) and has no
 * runtime backend dependency.
 */
export interface PlayerModelConfig {
  channels: number;
  blocks: number;
}

export const DEFAULT_PLAYER_CONFIG: PlayerModelConfig = { channels: 32, blocks: 2 };

export const PLAYER_POLICY_OUTPUT = 'policy';

/** Serialized, JSON-safe model artifacts as stored in a {@link PlayerModelRecord}. */
export interface SerializedPlayerModel {
  topology: unknown;
  weightSpecs: unknown[];
  weightDataBase64: string;
}

type Tf = typeof tfTypes;
type Sym = tfTypes.SymbolicTensor;

export function createPlayerModel(
  tf: Tf,
  config: PlayerModelConfig = DEFAULT_PLAYER_CONFIG,
): tfTypes.LayersModel {
  const { channels, blocks } = config;

  const conv = (x: Sym, filters: number, kernelSize: number, name: string, useBias = false): Sym =>
    tf.layers.conv2d({ filters, kernelSize, padding: 'same', useBias, name }).apply(x) as Sym;
  const bn = (x: Sym, name: string): Sym => tf.layers.batchNormalization({ name }).apply(x) as Sym;
  const relu = (x: Sym): Sym => tf.layers.reLU().apply(x) as Sym;

  const input = tf.input({ shape: [8, 8, NUM_PLANES] });

  // Stem.
  let x = relu(bn(conv(input, channels, 3, 'stem_conv'), 'stem_bn'));

  // Residual tower.
  for (let i = 0; i < blocks; i++) {
    const skip = x;
    let y = relu(bn(conv(x, channels, 3, `res${i}_conv1`), `res${i}_bn1`));
    y = bn(conv(y, channels, 3, `res${i}_conv2`), `res${i}_bn2`);
    x = relu(tf.layers.add().apply([skip, y]) as Sym);
  }

  // Policy head (same convolutional mapping as the main net so policy index
  // (rank*8+file)*73 + plane lines up with the move encoding).
  let p = relu(bn(conv(x, 32, 1, 'policy_conv'), 'policy_bn'));
  p = conv(p, 73, 1, 'policy_logits', true);
  p = tf.layers.flatten().apply(p) as Sym;
  const policy = tf.layers.softmax({ name: PLAYER_POLICY_OUTPUT }).apply(p) as Sym;

  return tf.model({ inputs: input, outputs: policy });
}

/**
 * Incrementally train the model on one batch of the human's (position -> move)
 * pairs. `planes` is `n` flattened input tensors (length n*8*8*19); `moveIndices`
 * are the corresponding policy targets (0..4671). Returns the final epoch loss.
 * Compiles the model lazily (and re-uses the optimizer state across games so the
 * model keeps adapting rather than restarting each time).
 */
export async function trainPlayerModel(
  tf: Tf,
  model: tfTypes.LayersModel,
  planes: Float32Array,
  moveIndices: Int32Array,
  opts: { epochs?: number; batchSize?: number; lr?: number } = {},
): Promise<number> {
  const n = moveIndices.length;
  if (n === 0) return 0;
  const { epochs = 4, batchSize = 32, lr = 1e-3 } = opts;

  if (!model.optimizer) {
    model.compile({ optimizer: tf.train.adam(lr), loss: 'categoricalCrossentropy' });
  } else {
    (model.optimizer as unknown as { learningRate: number }).learningRate = lr;
  }

  const xs = tf.tensor4d(planes, [n, 8, 8, NUM_PLANES]);
  const labels = tf.tensor1d(moveIndices, 'int32');
  const ys = tf.oneHot(labels, POLICY_SIZE);
  labels.dispose();
  try {
    const h = await model.fit(xs, ys, { epochs, batchSize, shuffle: true, verbose: 0 });
    const losses = h.history.loss as number[];
    return losses[losses.length - 1] ?? 0;
  } finally {
    xs.dispose();
    ys.dispose();
  }
}

/** Run the model on a single position's planes and return the 4672-policy vector. */
export function predictPlayerPolicy(
  tf: Tf,
  model: tfTypes.LayersModel,
  planes: Float32Array,
): Float32Array {
  return tf.tidy(() => {
    const xs = tf.tensor4d(planes, [1, 8, 8, NUM_PLANES]);
    const out = model.predict(xs) as tfTypes.Tensor;
    return out.dataSync() as Float32Array;
  });
}

/** Serialize the model to JSON-safe artifacts for the persistence layer. */
export async function serializePlayerModel(
  tf: Tf,
  model: tfTypes.LayersModel,
): Promise<SerializedPlayerModel> {
  let artifacts: tfTypes.io.ModelArtifacts | undefined;
  await model.save(
    tf.io.withSaveHandler(async (a) => {
      artifacts = a;
      return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
    }),
  );
  if (!artifacts) throw new Error('serializePlayerModel: save produced no artifacts');
  return {
    topology: artifacts.modelTopology,
    weightSpecs: artifacts.weightSpecs ?? [],
    weightDataBase64: bufferToBase64(artifacts.weightData as ArrayBuffer),
  };
}

/** Rebuild a model previously stored by {@link serializePlayerModel}. */
export async function deserializePlayerModel(
  tf: Tf,
  rec: SerializedPlayerModel,
): Promise<tfTypes.LayersModel> {
  const weightData = base64ToBuffer(rec.weightDataBase64);
  return tf.loadLayersModel(
    tf.io.fromMemory({
      modelTopology: rec.topology as tfTypes.io.ModelArtifacts['modelTopology'],
      weightSpecs: rec.weightSpecs as tfTypes.io.WeightsManifestEntry[],
      weightData,
    }),
  );
}

// ---- base64 helpers (browser/worker/node-safe; no Buffer) -----------------

function bufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function base64ToBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
