import type * as tfTypes from '@tensorflow/tfjs';
import { tf } from './tfnode';
import { parseArgs, argInt } from './config';
import { loadCurrentModel, saveModel } from './model-node';
import { ReplayBuffer } from './replay-buffer';
import {
  recordToPlanes,
  readSelfPlayValue,
  readSelfPlayDist,
  INPUT_SIZE,
  POLICY_SIZE,
} from '../src/ml/encoding';

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const smoke = Boolean(args.smoke);
  const steps = smoke ? 10 : argInt(args, 'steps', 1000);
  const batchSize = argInt(args, 'batch', 256);
  const window = argInt(args, 'window', 100_000);
  const lr = 1e-4;

  const buffer = new ReplayBuffer(window);
  buffer.load();
  if (buffer.size === 0) throw new Error('Replay buffer is empty — run self-play first.');
  console.error(
    `RL train: ${steps} steps, batch ${batchSize}, buffer ${buffer.size} positions, lr ${lr}`,
  );

  const model = await loadCurrentModel();
  model.compile({
    optimizer: tf.train.adam(lr),
    loss: { policy: 'categoricalCrossentropy', value: 'meanSquaredError' },
  });

  const xsData = new Float32Array(batchSize * INPUT_SIZE);
  const policyData = new Float32Array(batchSize * POLICY_SIZE);
  const valueData = new Float32Array(batchSize);
  const data = buffer.data;

  let lossSum = 0;
  const logEvery = Math.max(1, Math.floor(steps / 10));
  for (let step = 0; step < steps; step++) {
    policyData.fill(0);
    for (let s = 0; s < batchSize; s++) {
      const off = buffer.randomOffset();
      recordToPlanes(data, off, xsData.subarray(s * INPUT_SIZE, (s + 1) * INPUT_SIZE));
      valueData[s] = readSelfPlayValue(data, off);
      for (const e of readSelfPlayDist(data, off)) policyData[s * POLICY_SIZE + e.index] = e.weight;
    }
    const xs = tf.tensor4d(xsData, [batchSize, 8, 8, 19]);
    const py = tf.tensor2d(policyData, [batchSize, POLICY_SIZE]);
    const vy = tf.tensor2d(valueData, [batchSize, 1]);
    const res = (await model.trainOnBatch(xs, [py, vy])) as number[];
    tf.dispose([xs, py, vy]);
    lossSum += Array.isArray(res) ? res[0]! : (res as number);
    if ((step + 1) % logEvery === 0) {
      console.error(`  step ${step + 1}/${steps} loss ${(lossSum / (step + 1)).toFixed(4)}`);
    }
  }

  await saveModel(model as tfTypes.LayersModel, 'model-candidate');
  console.error(`Saved candidate -> model-candidate (avg loss ${(lossSum / steps).toFixed(4)})`);
  model.dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
