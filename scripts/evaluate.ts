import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { DATA_DIR, parseArgs, argInt } from './config';
import {
  copyModelDir,
  loadModel,
  makeEvaluator,
  modelDir,
  readManifest,
  writeManifest,
} from './model-node';
import { Mcts, uciToMove, type Evaluator } from '../src/ml/mcts';
import { shouldPromote } from '../src/ml/bot/evalGate';

const MAX_PLIES = 400;
const TRAINING_LOG = path.join(DATA_DIR, 'training-log.jsonl');

type Outcome = 'white' | 'black' | 'draw';

async function playGame(
  whiteEval: Evaluator,
  blackEval: Evaluator,
  sims: number,
): Promise<Outcome> {
  const chess = new Chess();
  const white = new Mcts(whiteEval);
  const black = new Mcts(blackEval);
  let plies = 0;
  while (!chess.isGameOver() && plies < MAX_PLIES) {
    const mcts = chess.turn() === 'w' ? white : black;
    const r = await mcts.search(chess.fen(), { simulations: sims, temperature: 0 });
    if (!r.bestMove) break;
    chess.move(uciToMove(r.bestMove));
    plies += 1;
  }
  if (chess.isCheckmate()) return chess.turn() === 'w' ? 'black' : 'white';
  return 'draw';
}

function logLine(entry: Record<string, unknown>): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.appendFileSync(
    TRAINING_LOG,
    JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n',
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const smoke = Boolean(args.smoke);
  const games = smoke ? 2 : argInt(args, 'games', 40);
  const sims = smoke ? 20 : argInt(args, 'simulations', 200);
  const threshold = typeof args.threshold === 'string' ? parseFloat(args.threshold) : 0.55;

  const manifest = readManifest();
  if (!fs.existsSync(path.join(modelDir('model-candidate'), 'model.json'))) {
    throw new Error('No model-candidate — run rl-train first.');
  }

  console.error(
    `Evaluate: candidate vs ${manifest.current}, ${games} games @ ${sims} sims, gate ${threshold}`,
  );
  const bestEval = makeEvaluator(await loadModel(manifest.current));
  const candEval = makeEvaluator(await loadModel('model-candidate'));

  let wins = 0;
  let losses = 0;
  let draws = 0;
  for (let i = 0; i < games; i++) {
    const candWhite = i % 2 === 0;
    const outcome = await playGame(
      candWhite ? candEval : bestEval,
      candWhite ? bestEval : candEval,
      sims,
    );
    if (outcome === 'draw') draws += 1;
    else if ((outcome === 'white') === candWhite) wins += 1;
    else losses += 1;
    console.error(`  game ${i + 1}/${games}: candidate ${candWhite ? 'W' : 'B'} -> ${outcome}`);
  }

  const decisive = wins + losses;
  const winRate = decisive > 0 ? wins / decisive : 0;
  const promote = shouldPromote(wins, losses, threshold);

  if (promote) {
    const generation = manifest.generation + 1;
    copyModelDir('model-candidate', `model-v${generation}`);
    copyModelDir('model-candidate', 'model-best');
    writeManifest({ current: 'model-best', generation, updatedAt: Date.now() });
    fs.rmSync(modelDir('model-candidate'), { recursive: true, force: true });
    console.error(`PROMOTED candidate -> model-best (generation ${generation})`);
  } else {
    const archived = `model-rejected-${Date.now()}`;
    fs.renameSync(modelDir('model-candidate'), modelDir(archived));
    console.error(`REJECTED candidate -> ${archived} (best unchanged)`);
  }

  logLine({
    phase: 'evaluate',
    games,
    sims,
    wins,
    losses,
    draws,
    winRate: Number(winRate.toFixed(3)),
    threshold,
    decision: promote ? 'promoted' : 'rejected',
  });

  console.error(
    `Result: candidate ${wins}W ${losses}L ${draws}D (win rate ${(winRate * 100).toFixed(1)}% of decisive) -> ${promote ? 'PROMOTED' : 'REJECTED'}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
