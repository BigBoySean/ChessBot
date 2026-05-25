import path from 'node:path';
import type * as tfTypes from '@tensorflow/tfjs';
import { Chess } from 'chess.js';
import { tf } from './tfnode';
import { MODELS_DIR, parseArgs } from './config';
import { encodeBoard, encodeMove } from '../src/ml/encoding';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const which = typeof args.model === 'string' ? args.model : 'model-best';
  const fen = typeof args.fen === 'string' ? args.fen : START;

  const jsonPath = path.join(MODELS_DIR, which, 'model.json');
  console.log(`Loading ${jsonPath}`);
  const model = await tf.loadLayersModel(`file://${jsonPath}`);

  const xs = tf.tensor4d(encodeBoard(fen), [1, 8, 8, 19]);
  const t0 = Date.now();
  const [pol, val] = model.predict(xs) as tfTypes.Tensor[];
  const policy = pol!.dataSync();
  const value = val!.dataSync()[0]!;
  const ms = Date.now() - t0;

  const chess = new Chess(fen);
  const ranked = chess
    .moves({ verbose: true })
    .map((m) => ({ san: m.san, p: policy[encodeMove(m)] ?? 0 }));
  const sum = ranked.reduce((a, b) => a + b.p, 0) || 1;
  ranked.forEach((r) => (r.p /= sum));
  ranked.sort((a, b) => b.p - a.p);

  console.log(`FEN: ${fen}`);
  console.log(`value (side to move): ${value.toFixed(4)}    [forward pass ${ms} ms]`);
  console.log('top policy moves:');
  for (const r of ranked.slice(0, 8))
    console.log(`  ${r.san.padEnd(6)} ${(r.p * 100).toFixed(1)}%`);

  tf.dispose([xs, pol!, val!]);
  model.dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
