import { describe, expect, it, vi } from 'vitest';
import { Chess } from 'chess.js';
import { reviewGame, type ReviewDeps } from './reviewEngine';
import type { AnalysisResult } from './types';

/** Build an analyzer from a fen -> white-POV centipawn map (converted to stm POV). */
function scriptedAnalyzer(whiteCp: Record<string, number>): ReviewDeps['analyze'] {
  return (fen: string) => {
    const stm = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const cpWhite = whiteCp[fen] ?? 0;
    const cpStm = stm === 'w' ? cpWhite : -cpWhite;
    const best = new Chess(fen).moves({ verbose: true })[0];
    const result: AnalysisResult = {
      depth: 12,
      nodes: 1,
      bestMove: best ? best.lan : null,
      eval: { cp: cpStm, mate: null },
      lines: best
        ? [{ multipv: 1, eval: { cp: cpStm, mate: null }, pv: [best.lan], depth: 12 }]
        : [],
    };
    return Promise.resolve(result);
  };
}

// A 4-ply game; we script the eval so Black's 2nd move is a blunder.
const PGN = '1. e4 e5 2. Nf3 Qf6';
function fensOf(pgn: string): string[] {
  const g = new Chess();
  g.loadPgn(pgn);
  const v = g.history({ verbose: true });
  const fens = [v[0]!.before];
  for (const m of v) fens.push(m.after);
  return fens;
}

describe('reviewGame orchestration', () => {
  it('produces a sample per position and an annotation per move', async () => {
    const fens = fensOf(PGN);
    const analyze = scriptedAnalyzer({}); // all equal
    const r = await reviewGame(PGN, { analyze });
    expect(r.evalSamples).toHaveLength(fens.length); // 5 positions
    expect(r.moves).toHaveLength(4); // 4 plies
    expect(r.moves.map((m) => m.color)).toEqual(['w', 'b', 'w', 'b']);
    expect(r.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Qf6']);
  });

  it('classifies a scripted blunder on the right ply and side', async () => {
    const fens = fensOf(PGN);
    // White-POV eval jumps +400 after Black's 4th-ply move (index 3) -> black blunder.
    const analyze = scriptedAnalyzer({ [fens[4]!]: 400 });
    const r = await reviewGame(PGN, { analyze, engineId: 'test' });
    expect(r.moves[3]!.classification).toBe('blunder');
    expect(r.moves[3]!.color).toBe('b');
    expect(r.moves[3]!.cpLoss).toBe(400);
    expect(r.summary.black.blunder).toBe(1);
    expect(r.engine).toBe('test');
  });

  it('tags the first plies as book while the eval stays balanced', async () => {
    const analyze = scriptedAnalyzer({});
    const r = await reviewGame(PGN, { analyze }, { bookPlies: 8 });
    expect(r.moves.every((m) => m.classification === 'book')).toBe(true);
  });

  it('reports progress and streams partials', async () => {
    const analyze = scriptedAnalyzer({});
    const progress: [number, number][] = [];
    let partials = 0;
    await reviewGame(
      PGN,
      { analyze },
      {
        onProgress: (d, t) => progress.push([d, t]),
        onPartial: () => partials++,
      },
    );
    expect(progress[progress.length - 1]).toEqual([5, 5]);
    expect(partials).toBe(4); // one per finalized move
  });

  it('honors an abort signal', async () => {
    const ctrl = new AbortController();
    let calls = 0;
    const analyze: ReviewDeps['analyze'] = (fen) => {
      calls++;
      if (calls === 2) ctrl.abort();
      return scriptedAnalyzer({})(fen, {});
    };
    await expect(reviewGame(PGN, { analyze }, { signal: ctrl.signal })).rejects.toThrow(/abort/i);
  });

  it('scores a delivered checkmate as best (terminal handling)', async () => {
    // Fool's mate: 1. f3 e5 2. g4 Qh4#
    const mate = '1. f3 e5 2. g4 Qh4#';
    const analyze = scriptedAnalyzer({});
    const r = await reviewGame(mate, { analyze });
    const last = r.moves[r.moves.length - 1]!;
    expect(last.san).toBe('Qh4#');
    expect(last.classification).toBe('best');
    expect(last.cpLoss).toBe(0);
  });

  it('includes a bot view when requested', async () => {
    const analyze = scriptedAnalyzer({});
    const botAnalyze = vi.fn((fen: string) =>
      Promise.resolve({
        value: fen.split(' ')[1] === 'w' ? 0.2 : -0.2,
        bestMove: 'e2e4',
        topMoves: [{ move: 'e2e4', visits: 80 }],
      }),
    );
    const r = await reviewGame(PGN, { analyze, botAnalyze }, { includeBotView: true });
    expect(r.includeBotView).toBe(true);
    expect(r.moves[0]!.botView?.bestMove).toBe('e2e4');
    expect(r.evalSamples[0]!.botValueWhite).toBeCloseTo(0.2, 6);
  });
});
