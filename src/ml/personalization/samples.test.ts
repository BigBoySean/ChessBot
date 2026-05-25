import { describe, expect, it } from 'vitest';
import { humanSamplesFromPgn } from './samples';

const PGN = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6';

describe('humanSamplesFromPgn', () => {
  it('extracts only the chosen color, with before-FEN and UCI', () => {
    const white = humanSamplesFromPgn(PGN, 'w');
    expect(white.map((s) => s.uciMove)).toEqual(['e2e4', 'g1f3', 'f1b5']);
    // The first sample is from the start position.
    expect(white[0]!.fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')).toBe(true);

    const black = humanSamplesFromPgn(PGN, 'b');
    expect(black.map((s) => s.uciMove)).toEqual(['e7e5', 'b8c6', 'a7a6']);
    // Each black sample's FEN must have black to move.
    for (const s of black) expect(s.fen.split(' ')[1]).toBe('b');
  });

  it('handles an empty / no-move game', () => {
    expect(humanSamplesFromPgn('*', 'w')).toEqual([]);
  });
});
