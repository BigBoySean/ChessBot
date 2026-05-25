// Build public/data/eco.json from the lichess chess-openings TSVs (CC0).
// Usage: download a.tsv..e.tsv from
//   https://raw.githubusercontent.com/lichess-org/chess-openings/master/{a..e}.tsv
// into a directory, then: node scripts/build-eco.mjs <tsv-dir>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const dir = process.argv[2] || '/tmp';
const out = {};

for (const f of ['a', 'b', 'c', 'd', 'e']) {
  const text = readFileSync(join(dir, `eco_${f}.tsv`), 'utf8');
  const lines = text.split('\n').slice(1); // skip header
  for (const line of lines) {
    if (!line.trim()) continue;
    const [eco, name, pgn] = line.split('\t');
    if (!eco || !name || !pgn) continue;
    // Normalize PGN move text → space-joined SAN, no move numbers / results.
    const sans = pgn
      .replace(/\d+\.(\.\.)?/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const [base, ...rest] = name.split(': ');
    out[sans] = { eco, name: base, variation: rest.length ? rest.join(': ') : null };
  }
}

const dest = process.argv[3] || join(process.cwd(), 'public/data/eco.json');
mkdirSync(dirname(dest), { recursive: true });
writeFileSync(dest, JSON.stringify(out));
console.error(`wrote ${Object.keys(out).length} openings -> ${dest}`);
