import { describe, expect, it } from 'vitest';
import { scoreMove } from './moveScore';
import type { MoveClassification } from './types';

describe('scoreMove special cases', () => {
  it('always-10 classifications ignore cp loss', () => {
    expect(scoreMove(0, 'best')).toBe(10);
    expect(scoreMove(300, 'best')).toBe(10);
    expect(scoreMove(900, 'book')).toBe(10);
    expect(scoreMove(900, 'only_move')).toBe(10);
  });
  it('missed mate is always 0', () => {
    expect(scoreMove(0, 'missed_mate')).toBe(0);
    expect(scoreMove(50, 'missed_mate')).toBe(0);
    expect(scoreMove(5000, 'missed_mate')).toBe(0);
  });
});

describe('scoreMove cp-loss curve', () => {
  // [cpLoss, classification, expected]
  const cases: [number, MoveClassification, number][] = [
    [0, 'excellent', 10],
    [50, 'inaccuracy', 9.0],
    [100, 'inaccuracy', 8.1],
    [150, 'mistake', 7.2],
    [200, 'mistake', 6.4],
    [300, 'mistake', 4.9],
    [400, 'blunder', 3.6],
    [500, 'blunder', 2.5],
    [750, 'blunder', 0.6],
    [1000, 'blunder', 0],
    [2000, 'blunder', 0],
  ];
  it.each(cases)('cpLoss %d (%s) -> %d', (cp, cls, expected) => {
    expect(scoreMove(cp, cls)).toBeCloseTo(expected, 1);
  });

  it('is monotonically non-increasing in cp loss', () => {
    let prev = 11;
    for (let cp = 0; cp <= 1200; cp += 25) {
      const s = scoreMove(cp, 'mistake');
      expect(s).toBeLessThanOrEqual(prev);
      prev = s;
    }
  });

  it('stays within [0, 10] and rounds to one decimal', () => {
    for (let cp = 0; cp <= 1500; cp += 17) {
      const s = scoreMove(cp, 'inaccuracy');
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(10);
      expect(Math.round(s * 10)).toBe(s * 10); // one decimal place
    }
  });

  it('clamps negative cp loss to a perfect score', () => {
    expect(scoreMove(-50, 'good')).toBe(10);
  });
});
