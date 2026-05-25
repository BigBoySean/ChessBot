// @vitest-environment node
import { createRequire } from 'node:module';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseBestmove, parseInfoLine } from './uci';
import { reviewGame, type ReviewDeps } from './reviewEngine';
import type { AnalysisResult } from './types';

/**
 * Real end-to-end review using node-loaded Stockfish (single-threaded lite). This
 * is the spec's integration check: review a known game and confirm the blunder is
 * detected. Shallow depth keeps it fast; mate-in-1 is found regardless of depth.
 */
const require = createRequire(import.meta.url);

interface NodeEngine {
  listener: ((line: unknown) => void) | undefined;
  sendCommand: (cmd: string) => void;
}

let engine: NodeEngine;

beforeAll(async () => {
  const initEngine = require('stockfish') as (p: string) => Promise<NodeEngine>;
  const dir = path.dirname(require.resolve('stockfish'));
  const bin = path.join(dir, 'bin', 'stockfish-18-lite-single.js');
  engine = await initEngine(bin);
  await new Promise<void>((res) => {
    engine.listener = (l) => {
      if (typeof l === 'string' && l.includes('uciok')) res();
    };
    engine.sendCommand('uci');
  });
}, 60_000);

afterAll(() => {
  engine?.sendCommand('quit');
});

const analyze: ReviewDeps['analyze'] = (fen, opts) =>
  new Promise<AnalysisResult>((resolve) => {
    let last: ReturnType<typeof parseInfoLine> = null;
    const depth = opts.depth ?? 14;
    let timer: ReturnType<typeof setTimeout> | null = null;
    engine.listener = (line) => {
      if (typeof line !== 'string') return;
      const info = parseInfoLine(line);
      if (info) last = info;
      if (line.startsWith('bestmove')) {
        if (timer) clearTimeout(timer);
        const best = parseBestmove(line) ?? last?.pv[0] ?? null;
        const ev = last?.eval ?? { cp: 0, mate: null };
        resolve({
          depth: last?.depth ?? 0,
          nodes: last?.nodes ?? 0,
          bestMove: best,
          eval: ev,
          lines: last ? [{ multipv: 1, eval: ev, pv: last.pv, depth: last.depth }] : [],
        });
      }
    };
    engine.sendCommand('ucinewgame');
    engine.sendCommand(`position fen ${fen}`);
    if (opts.timeMs) timer = setTimeout(() => engine.sendCommand('stop'), opts.timeMs);
    engine.sendCommand(`go depth ${depth}`);
  });

describe('reviewGame (real Stockfish)', () => {
  it("flags Black's scholar's-mate blunder and scores the mate as best", async () => {
    // 5: Nf6?? allows 6: Qxf7#
    const pgn = '1. e4 e5 2. Bc4 Bc5 3. Qh5 Nf6 4. Qxf7#';
    const r = await reviewGame(pgn, { analyze, engineId: 'sf-lite' }, { depth: 14, timeMs: 800 });

    expect(r.moves).toHaveLength(7);
    expect(r.evalSamples).toHaveLength(8);

    const nf6 = r.moves[5]!;
    expect(nf6.san).toBe('Nf6');
    expect(nf6.color).toBe('b');
    expect(nf6.classification).toBe('blunder');
    expect(nf6.cpLoss).toBeGreaterThan(200);

    const mate = r.moves[6]!;
    expect(mate.san).toBe('Qxf7#');
    expect(mate.classification).toBe('best');

    expect(r.summary.black.blunder).toBeGreaterThanOrEqual(1);
  }, 60_000);
});
