import fs from 'node:fs';
import path from 'node:path';
import type * as tfTypes from '@tensorflow/tfjs';
import { tf } from './tfnode';
import { TRAIN_DIR, METRICS_FILE, MODELS_DIR, parseArgs, argInt } from './config';
import type { Manifest, ShardInfo } from './shards';
import { createModel, DEFAULT_MODEL_CONFIG } from '../src/ml/model';
import {
  recordToPlanes,
  recordMoveIndex,
  recordValue,
  RECORD_SIZE,
  INPUT_SIZE,
  POLICY_SIZE,
} from '../src/ml/encoding';

interface ShardRef {
  path: string;
  count: number;
}

interface Batch {
  xs: tfTypes.Tensor;
  policyY: tfTypes.Tensor;
  valueY: tfTypes.Tensor;
  lbl: tfTypes.Tensor1D;
}

function shardRefs(dir: string, shards: ShardInfo[]): ShardRef[] {
  return shards.map((s) => ({ path: path.join(dir, s.file), count: s.count }));
}

function shuffle(arr: Int32Array): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = t;
  }
}

/** Set the optimizer learning rate (not exposed on the public type). */
function setLr(model: tfTypes.LayersModel, lr: number): void {
  (model.optimizer as unknown as { learningRate: number }).learningRate = lr;
}

function cosineLr(step: number, totalSteps: number, lr0: number, lrMin = 1e-5): number {
  if (totalSteps <= 1) return lr0;
  const t = Math.min(step, totalSteps) / totalSteps;
  return lrMin + 0.5 * (lr0 - lrMin) * (1 + Math.cos(Math.PI * t));
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const smoke = Boolean(args.smoke);

  const manifestPath = path.join(TRAIN_DIR, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`No manifest at ${manifestPath} — run data:encode first.`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Manifest;

  const batchSize = argInt(args, 'batch', 256);
  const epochs = smoke ? 1 : argInt(args, 'epochs', 10);
  const lr0 = 1e-3;
  const patience = argInt(args, 'patience', 3);
  const channels = argInt(args, 'channels', smoke ? 32 : DEFAULT_MODEL_CONFIG.channels);
  const blocks = argInt(args, 'blocks', smoke ? 2 : DEFAULT_MODEL_CONFIG.blocks);

  const trainShards = shardRefs(path.join(TRAIN_DIR, 'train'), manifest.trainShards);
  const valShards = shardRefs(path.join(TRAIN_DIR, 'val'), manifest.valShards);
  if (trainShards.length === 0) throw new Error('No training shards.');

  const stepsPerEpoch = Math.ceil(manifest.trainCount / batchSize);
  const totalSteps = stepsPerEpoch * epochs;

  console.error(
    `Training: ${manifest.trainCount} train / ${manifest.valCount} val positions, ` +
      `batch ${batchSize}, ${epochs} epoch(s), model ${channels}ch x ${blocks} blocks.`,
  );

  const model = createModel(tf, { channels, blocks });
  model.compile({
    optimizer: tf.train.adam(lr0),
    // Equal-weighted by default: total loss = policy CE + value MSE.
    loss: { policy: 'categoricalCrossentropy', value: 'meanSquaredError' },
  });
  console.error(`Model parameters: ${model.countParams().toLocaleString()}`);

  fs.mkdirSync(MODELS_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(METRICS_FILE), { recursive: true });

  // Reusable host-side batch buffers.
  const xsData = new Float32Array(batchSize * INPUT_SIZE);
  const labels = new Int32Array(batchSize);
  const valData = new Float32Array(batchSize);

  const makeBatch = (buf: Uint8Array, idx: Int32Array, start: number, n: number): Batch => {
    for (let s = 0; s < n; s++) {
      const off = idx[start + s]! * RECORD_SIZE;
      recordToPlanes(buf, off, xsData.subarray(s * INPUT_SIZE, (s + 1) * INPUT_SIZE));
      labels[s] = recordMoveIndex(buf, off);
      valData[s] = recordValue(buf, off);
    }
    const xs = tf.tensor4d(xsData.subarray(0, n * INPUT_SIZE), [n, 8, 8, 19]);
    const lbl = tf.tensor1d(labels.subarray(0, n), 'int32');
    const policyY = tf.oneHot(lbl, POLICY_SIZE);
    const valueY = tf.tensor2d(valData.subarray(0, n), [n, 1]);
    return { xs, policyY, valueY, lbl };
  };

  let step = 0;
  let bestValLoss = Infinity;
  let bestEpoch = -1;
  let sinceBest = 0;

  for (let epoch = 1; epoch <= epochs; epoch++) {
    const t0 = Date.now();
    let trainLossSum = 0;
    let trainBatches = 0;

    const order = Int32Array.from(trainShards.map((_, i) => i));
    shuffle(order);
    for (const si of order) {
      const ref = trainShards[si]!;
      const buf = fs.readFileSync(ref.path);
      const idx = Int32Array.from({ length: ref.count }, (_, i) => i);
      shuffle(idx);
      for (let start = 0; start < ref.count; start += batchSize) {
        const n = Math.min(batchSize, ref.count - start);
        setLr(model, cosineLr(step, totalSteps, lr0));
        const b = makeBatch(buf, idx, start, n);
        const res = (await model.trainOnBatch(b.xs, [b.policyY, b.valueY])) as number[];
        tf.dispose([b.xs, b.policyY, b.valueY, b.lbl]);
        trainLossSum += Array.isArray(res) ? res[0]! : (res as number);
        trainBatches += 1;
        step += 1;
        if (trainBatches % 200 === 0) {
          console.error(
            `  epoch ${epoch} step ${trainBatches}/${stepsPerEpoch} ` +
              `loss ${(trainLossSum / trainBatches).toFixed(4)} lr ${cosineLr(step, totalSteps, lr0).toExponential(2)}`,
          );
        }
      }
    }

    const val = evaluate(model, valShards, batchSize, makeBatch);
    const trainLoss = trainLossSum / Math.max(1, trainBatches);
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    console.error(
      `Epoch ${epoch}/${epochs}  trainLoss ${trainLoss.toFixed(4)}  ` +
        `valLoss ${val.loss.toFixed(4)} (pol ${val.policyLoss.toFixed(3)} val ${val.valueLoss.toFixed(3)})  ` +
        `valTop1 ${(val.acc * 100).toFixed(1)}%  (${secs}s)`,
    );

    fs.appendFileSync(
      METRICS_FILE,
      JSON.stringify({
        epoch,
        trainLoss,
        valLoss: val.loss,
        valPolicyLoss: val.policyLoss,
        valValueLoss: val.valueLoss,
        valPolicyTop1: val.acc,
        lr: cosineLr(step, totalSteps, lr0),
        time: new Date().toISOString(),
      }) + '\n',
    );

    const dir = path.join(MODELS_DIR, `model-v${epoch}`);
    await model.save(`file://${dir}`);
    console.error(`  checkpoint -> ${dir}`);

    if (val.loss < bestValLoss - 1e-4) {
      bestValLoss = val.loss;
      bestEpoch = epoch;
      sinceBest = 0;
      await model.save(`file://${path.join(MODELS_DIR, 'model-best')}`);
    } else if (++sinceBest >= patience) {
      console.error(`Early stopping (no val improvement for ${patience} epochs).`);
      break;
    }
  }

  console.error(`Best epoch: v${bestEpoch} (valLoss ${bestValLoss.toFixed(4)}) -> model-best/`);
  model.dispose();
}

/** Validation via a single forward pass per batch; computes CE, MSE, and top-1. */
function evaluate(
  model: tfTypes.LayersModel,
  shards: ShardRef[],
  batchSize: number,
  makeBatch: (buf: Uint8Array, idx: Int32Array, start: number, n: number) => Batch,
): { loss: number; policyLoss: number; valueLoss: number; acc: number } {
  let wPol = 0;
  let wVal = 0;
  let wAcc = 0;
  let total = 0;

  for (const ref of shards) {
    const buf = fs.readFileSync(ref.path);
    const idx = Int32Array.from({ length: ref.count }, (_, i) => i);
    for (let start = 0; start < ref.count; start += batchSize) {
      const n = Math.min(batchSize, ref.count - start);
      const b = makeBatch(buf, idx, start, n);
      const [ce, mse, acc] = tf.tidy(() => {
        const [pol, val] = model.predictOnBatch(b.xs) as tfTypes.Tensor[];
        const oh = tf.oneHot(b.lbl, POLICY_SIZE);
        const ceT = tf.neg(tf.sum(tf.mul(oh, tf.log(tf.add(pol!, 1e-8))), -1)).mean();
        const mseT = tf.sub(val!, b.valueY).square().mean();
        const accT = tf.equal(pol!.argMax(-1), b.lbl).cast('float32').mean();
        return [ceT.dataSync()[0]!, mseT.dataSync()[0]!, accT.dataSync()[0]!];
      });
      tf.dispose([b.xs, b.policyY, b.valueY, b.lbl]);
      wPol += ce * n;
      wVal += mse * n;
      wAcc += acc * n;
      total += n;
    }
  }
  total = Math.max(1, total);
  return {
    loss: (wPol + wVal) / total,
    policyLoss: wPol / total,
    valueLoss: wVal / total,
    acc: wAcc / total,
  };
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
