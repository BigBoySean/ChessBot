import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { DATA_DIR, parseArgs, argInt } from './config';
import { loadCurrentModel, makeEvaluator } from './model-node';
import { Mcts, uciToMove } from '../src/ml/mcts';
import {
  parseFen,
  encodeMove,
  writeSelfPlayRecord,
  SP_RECORD_SIZE,
  SP_MAX_DIST,
  type EncPosition,
} from '../src/ml/encoding';
import { ShardWriter } from './shards';

const SELF_PLAY_DIR = path.join(DATA_DIR, 'self-play');
const DIRICHLET = { alpha: 0.3, epsilon: 0.25 };
const TEMP_PLIES = 30; // τ=1 for the first 30 plies, then τ=0
const MAX_PLIES = 400; // adjudicate over-long games as draws
const SHARD_RECORDS = 50_000;

interface PlyRecord {
  pos: EncPosition;
  dist: { index: number; weight: number }[];
  color: 'w' | 'b';
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const smoke = Boolean(args.smoke);
  const games = smoke ? 2 : argInt(args, 'games', 50);
  const sims = smoke ? 20 : argInt(args, 'simulations', 200);
  const outDir =
    typeof args.output === 'string' ? args.output : path.join(SELF_PLAY_DIR, `batch-${Date.now()}`);

  if (typeof args.workers === 'string') {
    console.error(`(note: --workers is accepted but self-play runs single-process for now)`);
  }

  console.error(`Self-play: ${games} games @ ${sims} sims -> ${outDir}`);
  const model = await loadCurrentModel();
  const evaluator = makeEvaluator(model);
  const writer = new ShardWriter(outDir, 'shard', SHARD_RECORDS, SP_RECORD_SIZE);

  let totalPositions = 0;
  const t0 = Date.now();

  for (let g = 0; g < games; g++) {
    const chess = new Chess();
    const mcts = new Mcts(evaluator);
    const plies: PlyRecord[] = [];

    while (!chess.isGameOver() && plies.length < MAX_PLIES) {
      const fen = chess.fen();
      const temperature = plies.length < TEMP_PLIES ? 1.0 : 0;
      const result = await mcts.search(fen, {
        simulations: sims,
        temperature,
        dirichlet: DIRICHLET,
      });
      if (!result.bestMove) break;

      const totalVisits = result.visitCounts.reduce((a, m) => a + m.visits, 0) || 1;
      const dist = result.visitCounts.slice(0, SP_MAX_DIST).map((m) => ({
        index: encodeMove(uciToMove(m.move)),
        weight: m.visits / totalVisits,
      }));
      plies.push({ pos: parseFen(fen), dist, color: chess.turn() });
      chess.move(uciToMove(result.bestMove));
    }

    // Label every position with the final result from its side-to-move perspective.
    const whiteResult = chess.isCheckmate()
      ? chess.turn() === 'w'
        ? -1
        : 1 // side to move is mated
      : 0;
    for (const ply of plies) {
      const value = ply.color === 'w' ? whiteResult : -whiteResult;
      const slot = writer.nextSlot();
      writeSelfPlayRecord(slot.buf, slot.offset, ply.pos, ply.dist, value);
      writer.commit();
      totalPositions += 1;
    }
    console.error(`  game ${g + 1}/${games}: ${plies.length} plies, result ${whiteResult}`);
  }

  writer.close();
  fs.writeFileSync(
    path.join(outDir, 'meta.json'),
    JSON.stringify(
      {
        recordSize: SP_RECORD_SIZE,
        games,
        positions: totalPositions,
        shards: writer.shards,
        createdAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.error(`Done in ${secs}s: ${totalPositions} positions across ${games} games -> ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
