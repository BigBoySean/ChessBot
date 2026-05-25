// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import * as tf from '@tensorflow/tfjs';
import { createModel } from './network';
import { POLICY_SIZE } from '@/ml/encoding';

beforeAll(async () => {
  await tf.setBackend('cpu');
  await tf.ready();
});

describe('network', () => {
  it('builds with ~1.5M parameters', () => {
    const model = createModel(tf);
    const params = model.countParams();
    // 128 channels x 5 blocks + conv heads -> ~1.5M.
    expect(params).toBeGreaterThan(1_300_000);
    expect(params).toBeLessThan(1_800_000);
    model.dispose();
  });

  it('produces policy + value outputs of the right shape on a dummy batch', () => {
    const model = createModel(tf);
    const batch = 4;
    const out = tf.tidy(() => {
      const input = tf.zeros([batch, 8, 8, 19]);
      const [policy, value] = model.predict(input) as tf.Tensor[];
      return {
        policyShape: policy!.shape,
        valueShape: value!.shape,
        // Softmax rows must sum to ~1.
        policySums: Array.from(policy!.sum(-1).dataSync()),
        // tanh value must lie in [-1, 1].
        valueData: Array.from(value!.dataSync()),
      };
    });

    expect(out.policyShape).toEqual([batch, POLICY_SIZE]);
    expect(out.valueShape).toEqual([batch, 1]);
    for (const s of out.policySums) expect(s).toBeCloseTo(1, 3);
    for (const v of out.valueData) {
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
    }
    model.dispose();
  });

  it('uses a smaller-but-valid model for the smoke config', () => {
    const model = createModel(tf, { channels: 32, blocks: 2 });
    expect(model.countParams()).toBeGreaterThan(0);
    const out = model.predict(tf.zeros([1, 8, 8, 19])) as tf.Tensor[];
    expect(out[0]!.shape).toEqual([1, POLICY_SIZE]);
    out.forEach((t) => t.dispose());
    model.dispose();
  });
});
