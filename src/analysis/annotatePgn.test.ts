import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { toAnnotatedPgn } from './annotatePgn';
import type { MoveAnnotation, MoveClassification } from './types';

// Build real move annotations for a game so SANs are valid for round-tripping.
function annotate(pgn: string, classify: (i: number) => Partial<MoveAnnotation>): MoveAnnotation[] {
  const g = new Chess();
  g.loadPgn(pgn);
  return g.history({ verbose: true }).map((mv, i) => ({
    ply: i,
    color: mv.color,
    san: mv.san,
    uci: mv.lan,
    classification: 'good' as MoveClassification,
    cpLoss: 0,
    evalBefore: { cp: 0, mate: null },
    evalAfter: { cp: 0, mate: null },
    bestMove: mv.lan,
    bestSan: mv.san,
    bestLine: [],
    ...classify(i),
  }));
}

const PGN = '1. e4 e5 2. Bc4 Bc5 3. Qh5 Nf6 4. Qxf7#';

describe('toAnnotatedPgn', () => {
  const moves = annotate(PGN, (i) =>
    i === 5
      ? { classification: 'blunder', bestSan: 'g6', bestMove: 'g7g6' }
      : i === 6
        ? { classification: 'best' }
        : { classification: 'book' },
  );
  const out = toAnnotatedPgn(moves, { headers: { Event: 'Test' } });

  it('adds a NAG and better-move comment on the blunder', () => {
    expect(out).toContain('Nf6 $4');
    expect(out).toContain('best: g6');
    expect(out).toContain('[%cal Gg7g6]');
  });

  it('includes headers and the decisive result', () => {
    expect(out).toContain('[Event "Test"]');
    expect(out).toContain('[Annotator "ChessBot"]');
    expect(out.trimEnd().endsWith('1-0')).toBe(true);
  });

  it('round-trips: a PGN reader parses it back to the same moves', () => {
    const g = new Chess();
    g.loadPgn(out);
    expect(g.history()).toEqual(['e4', 'e5', 'Bc4', 'Bc5', 'Qh5', 'Nf6', 'Qxf7#']);
  });
});
