import fs from 'node:fs';
import path from 'node:path';
import type * as tfTypes from '@tensorflow/tfjs';
import { tf } from './tfnode';
import { MODELS_DIR } from './config';
import { encodeBoard, INPUT_SIZE, POLICY_SIZE } from '../src/ml/encoding';
import type { Evaluator } from '../src/ml/mcts';

export interface Manifest {
  /** Directory name under public/models that the app loads as the base model. */
  current: string;
  /** Self-play generation counter (increments on each promotion). */
  generation: number;
  updatedAt: number;
}

const MANIFEST_PATH = path.join(MODELS_DIR, 'manifest.json');

export function readManifest(): Manifest {
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as Manifest;
  } catch {
    return { current: 'model-best', generation: 0, updatedAt: 0 };
  }
}

export function writeManifest(m: Manifest): void {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(m, null, 2) + '\n');
}

export const modelDir = (name: string): string => path.join(MODELS_DIR, name);

export function loadModel(dirName: string): Promise<tfTypes.LayersModel> {
  return tf.loadLayersModel(`file://${path.join(modelDir(dirName), 'model.json')}`);
}

export function loadCurrentModel(): Promise<tfTypes.LayersModel> {
  return loadModel(readManifest().current);
}

export async function saveModel(model: tfTypes.LayersModel, dirName: string): Promise<void> {
  await model.save(`file://${modelDir(dirName)}`);
}

export function copyModelDir(srcName: string, destName: string): void {
  const dest = modelDir(destName);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(modelDir(srcName), dest, { recursive: true });
}

/** Batched evaluator over a model (one predict call per MCTS leaf batch). */
export function makeEvaluator(model: tfTypes.LayersModel): Evaluator {
  let queue: { fen: string; resolve: (e: { policy: Float32Array; value: number }) => void }[] = [];
  let scheduled = false;
  const flush = () => {
    scheduled = false;
    const batch = queue;
    queue = [];
    const data = new Float32Array(batch.length * INPUT_SIZE);
    for (let i = 0; i < batch.length; i++) data.set(encodeBoard(batch[i]!.fen), i * INPUT_SIZE);
    const xs = tf.tensor4d(data, [batch.length, 8, 8, 19]);
    const [pol, val] = model.predict(xs) as tfTypes.Tensor[];
    const P = pol!.dataSync() as Float32Array;
    const V = val!.dataSync() as Float32Array;
    tf.dispose([xs, pol!, val!]);
    for (let i = 0; i < batch.length; i++) {
      batch[i]!.resolve({ policy: P.slice(i * POLICY_SIZE, (i + 1) * POLICY_SIZE), value: V[i]! });
    }
  };
  return {
    evaluate: (fen) =>
      new Promise((resolve) => {
        queue.push({ fen, resolve });
        if (!scheduled) {
          scheduled = true;
          queueMicrotask(flush);
        }
      }),
  };
}
