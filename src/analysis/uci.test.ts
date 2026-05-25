import { describe, expect, it } from 'vitest';
import {
  MATE_CP,
  negateEval,
  parseBestmove,
  parseInfoLine,
  pliesToMate,
  toEngineEval,
} from './uci';

describe('parseInfoLine', () => {
  it('parses a cp score with depth, nodes, and pv', () => {
    const info = parseInfoLine(
      'info depth 18 seldepth 24 multipv 1 score cp 36 nodes 123456 nps 1 time 9 pv e2e4 e7e5 g1f3',
    )!;
    expect(info.depth).toBe(18);
    expect(info.multipv).toBe(1);
    expect(info.nodes).toBe(123456);
    expect(info.eval).toEqual({ cp: 36, mate: null });
    expect(info.pv).toEqual(['e2e4', 'e7e5', 'g1f3']);
  });

  it('parses a mate score and preserves the mate distance', () => {
    const info = parseInfoLine('info depth 30 multipv 1 score mate 3 nodes 9 pv d1h5 g6h5 f1c4')!;
    expect(info.eval.mate).toBe(3);
    expect(info.eval.cp).toBe(MATE_CP - pliesToMate(3)); // 10000 - 5
    expect(info.pv[0]).toBe('d1h5');
  });

  it('handles negative mate (getting mated)', () => {
    const info = parseInfoLine('info depth 20 score mate -2 pv a b c')!;
    expect(info.eval.mate).toBe(-2);
    expect(info.eval.cp).toBe(-(MATE_CP - pliesToMate(2)));
  });

  it('returns null for non-pv / non-score info and non-info lines', () => {
    expect(parseInfoLine('info depth 1 seldepth 1 currmove e2e4 currmovenumber 1')).toBeNull();
    expect(parseInfoLine('info string NNUE evaluation using ...')).toBeNull();
    expect(parseInfoLine('readyok')).toBeNull();
  });
});

describe('parseBestmove', () => {
  it('extracts the move and ignores ponder', () => {
    expect(parseBestmove('bestmove e2e4 ponder e7e5')).toBe('e2e4');
    expect(parseBestmove('bestmove e7e8q')).toBe('e7e8q');
  });
  it('returns null for (none)', () => {
    expect(parseBestmove('bestmove (none)')).toBeNull();
  });
  it('returns null for non-bestmove lines', () => {
    expect(parseBestmove('info depth 3 score cp 1 pv e2e4')).toBeNull();
  });
});

describe('toEngineEval / negateEval', () => {
  it('closer mates score higher', () => {
    expect(toEngineEval('mate', 1).cp).toBeGreaterThan(toEngineEval('mate', 5).cp);
  });
  it('negate flips cp and mate', () => {
    expect(negateEval({ cp: 36, mate: null })).toEqual({ cp: -36, mate: null });
    expect(negateEval({ cp: 9995, mate: 3 })).toEqual({ cp: -9995, mate: -3 });
  });
});
