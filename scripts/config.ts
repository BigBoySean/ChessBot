import path from 'node:path';

export const DATA_DIR = path.resolve('data');
export const GAMES_PGN = path.join(DATA_DIR, 'games.pgn');
export const TRAIN_DIR = path.join(DATA_DIR, 'training');
export const METRICS_FILE = path.join(DATA_DIR, 'training-metrics.jsonl');
export const MODELS_DIR = path.resolve('public', 'models');

/** Most recent complete Lichess monthly dump at build time (see NOTES.md). */
export const DEFAULT_MONTH = '2026-04';
export const dumpUrl = (month: string): string =>
  `https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`;

export const MIN_ELO = 2000;
export const GAME_CAP = 500_000;
export const VAL_PERCENT = 5; // 95/5 split, by game
export const SHARD_RECORDS = 100_000; // ~7 MB per shard at 70 bytes/record

export type Args = Record<string, string | boolean>;

/** Minimal CLI parser: --flag, --key value, --key=value. */
export function parseArgs(argv: string[]): Args {
  const out: Args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--')) continue;
    const body = a.slice(2);
    const eq = body.indexOf('=');
    if (eq >= 0) {
      out[body.slice(0, eq)] = body.slice(eq + 1);
    } else if (i + 1 < argv.length && !argv[i + 1]!.startsWith('--')) {
      out[body] = argv[++i]!;
    } else {
      out[body] = true;
    }
  }
  return out;
}

export const argInt = (args: Args, key: string, fallback: number): number => {
  const v = args[key];
  return typeof v === 'string' ? parseInt(v, 10) : fallback;
};
