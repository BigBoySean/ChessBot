import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Chess } from 'chess.js';
import {
  GAMES_PGN,
  TRAIN_DIR,
  SHARD_RECORDS,
  VAL_PERCENT,
  DEFAULT_MONTH,
  parseArgs,
  argInt,
} from './config';
import { streamGames, openDumpFile } from './pgn';
import { ShardWriter, type Manifest } from './shards';
import { parseFen, encodeMove, writeRecord, RECORD_SIZE } from '../src/ml/encoding';

const RESULTS = new Set(['1-0', '0-1', '1/2-1/2']);

/** Game result from the side-to-move's perspective. */
function valueFor(result: string, color: 'w' | 'b'): number {
  const white = result === '1-0' ? 1 : result === '0-1' ? -1 : 0;
  return color === 'w' ? white : -white;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const smoke = Boolean(args.smoke);
  const input = typeof args.in === 'string' ? args.in : GAMES_PGN;
  const cap = smoke ? 100 : argInt(args, 'games', Number.MAX_SAFE_INTEGER);
  const month = typeof args.month === 'string' ? args.month : DEFAULT_MONTH;

  if (!fs.existsSync(input)) {
    throw new Error(`No games file at ${input} — run data:download first.`);
  }
  fs.mkdirSync(TRAIN_DIR, { recursive: true });

  const train = new ShardWriter(path.join(TRAIN_DIR, 'train'), 'shard', SHARD_RECORDS);
  const val = new ShardWriter(path.join(TRAIN_DIR, 'val'), 'shard', SHARD_RECORDS);

  let games = 0;
  let skipped = 0;
  let positions = 0;
  const t0 = Date.now();

  const ds = openDumpFile(input);
  for await (const g of streamGames(ds.stream)) {
    if (games >= cap) break;

    const result = g.headers.Result ?? '*';
    if (!RESULTS.has(result)) {
      skipped += 1;
      continue;
    }

    let verbose;
    try {
      const chess = new Chess();
      chess.loadPgn(g.raw);
      verbose = chess.history({ verbose: true });
    } catch {
      skipped += 1;
      continue;
    }
    if (verbose.length === 0) {
      skipped += 1;
      continue;
    }

    // Split by game (all positions go to the same side) — 95/5, deterministic.
    const hash = crypto.createHash('md5').update(g.movetext).digest();
    const writer = hash[0]! % 100 < VAL_PERCENT ? val : train;

    const replay = new Chess();
    for (const m of verbose) {
      let idx: number;
      try {
        idx = encodeMove(m);
      } catch {
        break;
      }
      const pos = parseFen(replay.fen());
      const slot = writer.nextSlot();
      writeRecord(slot.buf, slot.offset, pos, idx, valueFor(result, m.color));
      writer.commit();
      positions += 1;
      replay.move({ from: m.from, to: m.to, promotion: m.promotion });
    }

    games += 1;
    if (games % 5000 === 0) {
      console.error(
        `  games ${games}  positions ${positions}  (train ${train.total} / val ${val.total})`,
      );
    }
  }
  ds.abort();
  train.close();
  val.close();

  const manifest: Manifest = {
    month,
    createdAt: new Date().toISOString(),
    recordSize: RECORD_SIZE,
    games,
    trainCount: train.total,
    valCount: val.total,
    trainShards: train.shards,
    valShards: val.shards,
  };
  fs.writeFileSync(path.join(TRAIN_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

  const mb = ((train.total + val.total) * RECORD_SIZE) / 1e6;
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.error(
    `Done in ${secs}s: ${games} games, ${positions} positions ` +
      `(train ${train.total}, val ${val.total}, skipped ${skipped}). ~${mb.toFixed(1)} MB on disk.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
