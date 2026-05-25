import path from 'node:path';
import type * as tfTypes from '@tensorflow/tfjs';
import { Chess } from 'chess.js';
import { tf } from './tfnode';
import { MODELS_DIR } from './config';
import { encodeBoard, INPUT_SIZE, POLICY_SIZE } from '../src/ml/encoding';
import { Mcts, uciToMove, type Evaluator } from '../src/ml/mcts';

/**
 * Real-model mate-in-N integration check. This DOCUMENTS the playing strength of
 * the committed model; the gating "search correctness" suite is the mocked-NN
 * Vitest suite (src/ml/mcts/mcts.test.ts). The model finds all mate-in-1 but only
 * solves a fraction of mate-in-2 — expected for a small model from a reduced
 * supervised run (see NOTES.md). Exits non-zero only if mate-in-1 regresses.
 */

// Back-rank / K+Q mate-in-1 (terminal handling end-to-end with the real model).
const MATE_IN_1 = [
  '6k1/5ppp/8/8/8/8/8/R6K w - - 0 1',
  '6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1',
  '7k/6pp/8/8/8/8/8/R6K w - - 0 1',
  '6k1/5ppp/8/8/8/8/8/Q6K w - - 0 1',
  '6k1/5ppp/8/8/8/8/8/3Q3K w - - 0 1',
];

// Representative real-game tactical mate-in-2 positions (mix; not cherry-picked).
const MATE_IN_2 = [
  '6k1/p4p2/5R1K/3B4/5N2/1P1n3P/P2r2P1/8 w - - 3 34',
  '8/8/8/p2k4/P7/4Q3/5Q2/6K1 w - - 1 64',
  'rn3k2/1pp2P2/p3PQp1/3p4/3Pr3/2P5/PP1q1P1P/R4K1R b - - 2 21',
  '5k2/R7/4pK2/4P3/8/8/8/3r4 w - - 3 61',
  '3Q4/8/7p/4Nkp1/rqB5/7P/5PP1/4R1K1 w - - 3 47',
  '6k1/5p1p/b4Q2/p2Br3/8/PPq1P1P1/5P1P/1R4K1 w - - 1 29',
  '3k4/1Q6/3P1p2/3R1ppp/3N4/6PP/1P3PK1/8 w - - 2 43',
  'r5kr/pp2Qp2/5Ppp/qBp5/8/2N5/bPP5/2KR2R1 w - - 2 26',
];

function canMate(c: Chess, moves: number): boolean {
  if (moves <= 0) return false;
  for (const m of c.moves()) {
    c.move(m);
    let win: boolean;
    if (c.isCheckmate()) win = true;
    else if (c.isGameOver()) win = false;
    else {
      win = true;
      for (const om of c.moves()) {
        c.move(om);
        const sub = canMate(c, moves - 1);
        c.undo();
        if (!sub) {
          win = false;
          break;
        }
      }
    }
    c.undo();
    if (win) return true;
  }
  return false;
}

function forcesMate(fen: string, uci: string | null, n: number): boolean {
  if (!uci) return false;
  const c = new Chess(fen);
  if (!c.move(uciToMove(uci))) return false;
  if (c.isCheckmate()) return true;
  if (c.isGameOver()) return false;
  for (const om of c.moves()) {
    c.move(om);
    const ok = canMate(c, n - 1);
    c.undo();
    if (!ok) return false;
  }
  return true;
}

function makeEvaluator(model: tfTypes.LayersModel): Evaluator {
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
    for (let i = 0; i < batch.length; i++)
      batch[i]!.resolve({ policy: P.slice(i * POLICY_SIZE, (i + 1) * POLICY_SIZE), value: V[i]! });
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

async function runSet(label: string, fens: string[], sims: number, n: number, ev: Evaluator) {
  let solved = 0;
  for (const fen of fens) {
    const t0 = Date.now();
    const r = await new Mcts(ev).search(fen, { simulations: sims, temperature: 0 });
    const ok = forcesMate(fen, r.bestMove, n);
    if (ok) solved += 1;
    console.log(`  [${ok ? 'PASS' : 'MISS'}] ${label} -> ${r.bestMove} (${Date.now() - t0}ms)`);
  }
  return solved;
}

async function main(): Promise<void> {
  const model = await tf.loadLayersModel(
    `file://${path.join(MODELS_DIR, 'model-best', 'model.json')}`,
  );
  const ev = makeEvaluator(model);

  console.log('Mate-in-1 (100 sims):');
  const m1 = await runSet('M1', MATE_IN_1, 100, 1, ev);
  console.log('Mate-in-2, real-game tactics (400 sims):');
  const m2 = await runSet('M2', MATE_IN_2, 400, 2, ev);

  console.log(
    `\nReal-model strength: mate-in-1 ${m1}/${MATE_IN_1.length}, mate-in-2 ${m2}/${MATE_IN_2.length}.`,
  );
  console.log('(Search correctness is gated by the mocked-NN Vitest suite.)');
  model.dispose();
  process.exit(m1 === MATE_IN_1.length ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
