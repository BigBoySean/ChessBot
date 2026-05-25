import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  DATA_DIR,
  GAMES_PGN,
  DEFAULT_MONTH,
  dumpUrl,
  MIN_ELO,
  GAME_CAP,
  parseArgs,
  argInt,
  type Args,
} from './config';
import { streamGames, openDumpUrl, openDumpFile, type DumpStream, type RawGame } from './pgn';

const RESULTS = new Set(['1-0', '0-1', '1/2-1/2']);

/** Rated rapid/classical, both players >= MIN_ELO, with a decisive/draw result. */
function qualifies(h: Record<string, string>): boolean {
  if (!/Rated (Rapid|Classical)/i.test(h.Event ?? '')) return false;
  if (parseInt(h.WhiteElo ?? '0', 10) < MIN_ELO) return false;
  if (parseInt(h.BlackElo ?? '0', 10) < MIN_ELO) return false;
  if (!RESULTS.has(h.Result ?? '')) return false;
  return true;
}

/** Strip eval/clock comments and NAGs; keep just SAN + result. */
function cleanMovetext(movetext: string): string {
  return movetext
    .replace(/\{[^}]*\}/g, '')
    .replace(/\$\d+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Minimal, comment-free PGN block: enough for replay + value labeling. */
function minimalPgn(g: RawGame): string {
  const h = g.headers;
  return (
    `[Event "${h.Event ?? '?'}"]\n` +
    `[Result "${h.Result ?? '*'}"]\n` +
    `[WhiteElo "${h.WhiteElo ?? '?'}"]\n` +
    `[BlackElo "${h.BlackElo ?? '?'}"]\n\n` +
    `${cleanMovetext(g.movetext)}\n\n`
  );
}

function write(ws: fs.WriteStream, chunk: string): Promise<void> | void {
  if (!ws.write(chunk)) return new Promise((res) => ws.once('drain', res));
}

async function main(): Promise<void> {
  const args: Args = parseArgs(process.argv.slice(2));
  const smoke = Boolean(args.smoke);
  const month = typeof args.month === 'string' ? args.month : DEFAULT_MONTH;
  const cap = smoke ? 100 : argInt(args, 'games', GAME_CAP);
  const out = typeof args.out === 'string' ? args.out : GAMES_PGN;

  fs.mkdirSync(DATA_DIR, { recursive: true });

  let ds: DumpStream;
  if (typeof args.file === 'string') {
    console.error(`Reading local dump ${args.file}`);
    ds = openDumpFile(args.file);
  } else {
    console.error(
      `Streaming ${dumpUrl(month)} (filter: rated rapid/classical, both >= ${MIN_ELO})`,
    );
    ds = await openDumpUrl(dumpUrl(month));
  }

  const ws = fs.createWriteStream(out);
  const seen = new Set<string>();
  let scanned = 0;
  let kept = 0;
  let dups = 0;
  const t0 = Date.now();

  try {
    for await (const g of streamGames(ds.stream)) {
      scanned += 1;
      if (qualifies(g.headers)) {
        const hash = crypto.createHash('md5').update(g.movetext).digest('hex');
        if (seen.has(hash)) {
          dups += 1;
        } else {
          seen.add(hash);
          await write(ws, minimalPgn(g));
          kept += 1;
          if (kept >= cap) break;
        }
      }
      if (scanned % 200_000 === 0) {
        const rate = Math.round(scanned / ((Date.now() - t0) / 1000));
        console.error(`  scanned ${scanned}  kept ${kept}  dups ${dups}  (${rate}/s)`);
      }
    }
  } finally {
    ds.abort();
    await new Promise<void>((res) => ws.end(res));
  }

  fs.writeFileSync(
    path.join(DATA_DIR, 'dataset-meta.json'),
    JSON.stringify(
      { month, scanned, kept, dups, cap, smoke, generatedAt: new Date().toISOString() },
      null,
      2,
    ),
  );

  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.error(
    `Done in ${secs}s: kept ${kept} games (scanned ${scanned}, ${dups} dups) -> ${out}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
