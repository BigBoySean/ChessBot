// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import type { ReviewResult } from '@/analysis';
import { buildChessContext } from './contextBuilder';
import type { EcoMap } from './openings/detectOpening';

const eco = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../public/data/eco.json', import.meta.url)), 'utf8'),
) as EcoMap;

/** Build a minimal ReviewResult (correct SANs; dummy evals) from a PGN. */
function mockReview(pgn: string): ReviewResult {
  const g = new Chess();
  g.loadPgn(pgn);
  const moves = g.history({ verbose: true }).map((m, i) => ({
    ply: i,
    color: m.color,
    san: m.san,
    uci: m.lan,
    classification: 'good' as const,
    cpLoss: 0,
    evalBefore: { cp: 0, mate: null },
    evalAfter: { cp: 0, mate: null },
    bestMove: m.lan,
    bestSan: m.san,
    bestLine: [],
  }));
  return {
    schemaVersion: 1,
    engine: 'test',
    depth: 18,
    moves,
    evalSamples: [],
    summary: { white: {}, black: {} },
    includeBotView: false,
  } as unknown as ReviewResult;
}

const SCHOLARS = mockReview('1. e4 e5 2. Bc4 Bc5 3. Qh5 Nf6 4. Qxf7#');

describe('buildChessContext', () => {
  it('surfaces the scholar’s-mate threat after Qh5 (ply 5)', () => {
    const ctx = buildChessContext(SCHOLARS, 5, { humanColor: 'black', eco });
    expect(ctx.moveSan).toBe('Qh5');
    expect(ctx.motifsAfter.some((m) => m.kind === 'scholars_mate_threat')).toBe(true);
  });

  it('surfaces scholar’s-mate delivered after Qxf7# (ply 7)', () => {
    const ctx = buildChessContext(SCHOLARS, 7, { humanColor: 'black', eco });
    expect(ctx.moveSan).toBe('Qxf7#');
    expect(ctx.motifsAfter.some((m) => m.kind === 'scholars_mate_delivered')).toBe(true);
    expect(ctx.gameResult).toBeNull();
  });

  it('reconstructs exact positions and board state', () => {
    const ctx = buildChessContext(SCHOLARS, 5, { humanColor: 'black', eco });
    expect(ctx.fenBefore).toContain('w'); // white to move before Qh5
    expect(ctx.sideToMove).toBe('black'); // black to move after Qh5
    expect(ctx.pieces.some((p) => p.piece === 'queen' && p.color === 'white')).toBe(true);
  });

  it('detects the opening', () => {
    const ctx = buildChessContext(SCHOLARS, 4, { humanColor: 'black', eco });
    expect(ctx.opening?.name).toMatch(/Italian|Bishop|Open/i);
  });

  it('marks human vs bot moves', () => {
    const w = buildChessContext(SCHOLARS, 5, { humanColor: 'black', eco }); // Qh5 is white
    expect(w.isHumanMove).toBe(false);
    const b = buildChessContext(SCHOLARS, 6, { humanColor: 'black', eco }); // Nf6 is black
    expect(b.isHumanMove).toBe(true);
  });

  it('builds in well under 50ms', () => {
    const t = performance.now();
    for (let p = 1; p <= 7; p++) buildChessContext(SCHOLARS, p, { humanColor: 'black', eco });
    expect((performance.now() - t) / 7).toBeLessThan(50);
  });
});
