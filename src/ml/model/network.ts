import type * as tfTypes from '@tensorflow/tfjs';
import { INPUT_SIZE, NUM_PLANES, POLICY_SIZE } from '../encoding';

/**
 * The shared network definition, used by both tfjs-node (training) and the
 * browser (@tensorflow/tfjs, inference). The `tf` namespace is injected so this
 * module has no runtime dependency on a specific backend and stays portable.
 *
 * Architecture (AlphaZero-style dual head):
 *   input 8x8x19
 *   -> stem conv(C,3x3) + BN + ReLU
 *   -> N residual blocks (conv-BN-ReLU-conv-BN + skip, ReLU)
 *   policy head: conv(32,1x1)+BN+ReLU -> conv(73,1x1) -> reshape 4672 -> softmax
 *   value head:  conv(16,1x1)+BN+ReLU -> dense(64,ReLU) -> dense(1,tanh)
 *
 * With C=128, N=5 this is ~1.5M parameters. The convolutional policy head keeps
 * the policy mapping (from-square * 73 + plane) identical to the move encoding.
 */
export interface ModelConfig {
  channels: number;
  blocks: number;
}

export const DEFAULT_MODEL_CONFIG: ModelConfig = { channels: 128, blocks: 5 };

export const POLICY_OUTPUT = 'policy';
export const VALUE_OUTPUT = 'value';

type Tf = typeof tfTypes;
type Sym = tfTypes.SymbolicTensor;

export function createModel(
  tf: Tf,
  config: ModelConfig = DEFAULT_MODEL_CONFIG,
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

  // Policy head: convolutional, reshaped to the 4672 policy vector.
  let p = relu(bn(conv(x, 32, 1, 'policy_conv'), 'policy_bn'));
  p = conv(p, 73, 1, 'policy_logits', true); // [8,8,73] in (rank,file,plane) order
  p = tf.layers.flatten().apply(p) as Sym; // (rank*8+file)*73 + plane === policy index
  const policy = tf.layers.softmax({ name: POLICY_OUTPUT }).apply(p) as Sym;

  // Value head.
  let v = relu(bn(conv(x, 16, 1, 'value_conv'), 'value_bn'));
  v = tf.layers.flatten().apply(v) as Sym;
  v = tf.layers.dense({ units: 64, activation: 'relu', name: 'value_dense' }).apply(v) as Sym;
  const value = tf.layers
    .dense({ units: 1, activation: 'tanh', name: VALUE_OUTPUT })
    .apply(v) as Sym;

  return tf.model({ inputs: input, outputs: [policy, value] });
}

/** Sanity constants re-exported for consumers/tests. */
export { INPUT_SIZE, POLICY_SIZE };
