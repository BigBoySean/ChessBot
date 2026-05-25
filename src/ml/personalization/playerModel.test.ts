// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import * as tf from '@tensorflow/tfjs';
import {
  createPlayerModel,
  deserializePlayerModel,
  predictPlayerPolicy,
  serializePlayerModel,
  trainPlayerModel,
} from './playerModel';
import { encodeBoard, encodeMove, POLICY_SIZE } from '@/ml/encoding';

beforeAll(async () => {
  await tf.setBackend('cpu');
  await tf.ready();
});

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('player model', () => {
  it('is policy-only and far smaller than the main net', () => {
    const model = createPlayerModel(tf);
    const params = model.countParams();
    expect(params).toBeGreaterThan(0);
    expect(params).toBeLessThan(200_000); // an order of magnitude under the ~1.5M main net
    const out = model.predict(tf.zeros([1, 8, 8, 19])) as tf.Tensor;
    expect(out.shape).toEqual([1, POLICY_SIZE]); // single output, no value head
    out.dispose();
    model.dispose();
  });

  it('predicts a normalized policy over a real position', () => {
    const model = createPlayerModel(tf);
    const policy = predictPlayerPolicy(tf, model, encodeBoard(START));
    expect(policy.length).toBe(POLICY_SIZE);
    const sum = policy.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 3);
    model.dispose();
  });

  it('learns to favor a move it was trained on', async () => {
    // A tiny config for the training path — full-size conv backprop is too slow
    // on the pure-JS CPU backend. The size/serialization tests cover the default.
    const model = createPlayerModel(tf, { channels: 8, blocks: 1 });
    const planes = encodeBoard(START);
    const target = encodeMove({ from: 'e2', to: 'e4' });

    const before = predictPlayerPolicy(tf, model, planes)[target]!;
    // Train repeatedly on this single (position -> move) pair.
    const COPIES = 4;
    const planeStack = new Float32Array(planes.length * COPIES);
    const labels = new Int32Array(COPIES);
    for (let i = 0; i < COPIES; i++) {
      planeStack.set(planes, i * planes.length);
      labels[i] = target;
    }
    const loss = await trainPlayerModel(tf, model, planeStack, labels, { epochs: 8, lr: 5e-3 });
    const after = predictPlayerPolicy(tf, model, planes)[target]!;

    expect(loss).toBeGreaterThan(0);
    expect(after).toBeGreaterThan(before); // it shifted probability toward the trained move
    model.dispose();
  }, 30_000);

  it('round-trips through serialize/deserialize with identical predictions', async () => {
    const model = createPlayerModel(tf);
    const planes = encodeBoard(START);
    const expected = predictPlayerPolicy(tf, model, planes);

    const serialized = await serializePlayerModel(tf, model);
    expect(typeof serialized.weightDataBase64).toBe('string');
    expect(serialized.weightDataBase64.length).toBeGreaterThan(0);
    expect(Array.isArray(serialized.weightSpecs)).toBe(true);

    const restored = await deserializePlayerModel(tf, serialized);
    const got = predictPlayerPolicy(tf, restored, planes);

    expect(got.length).toBe(expected.length);
    for (let i = 0; i < expected.length; i++) {
      expect(got[i]).toBeCloseTo(expected[i]!, 5);
    }
    model.dispose();
    restored.dispose();
  });
});
