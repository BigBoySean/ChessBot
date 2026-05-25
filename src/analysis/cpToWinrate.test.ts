import { describe, expect, it } from 'vitest';
import { botValueToCp, cpToWinrate, winrateToCp } from './cpToWinrate';

describe('cpToWinrate', () => {
  it('is 0.5 at equality and monotonic', () => {
    expect(cpToWinrate(0)).toBeCloseTo(0.5, 6);
    expect(cpToWinrate(100)).toBeGreaterThan(0.5);
    expect(cpToWinrate(-100)).toBeLessThan(0.5);
    expect(cpToWinrate(100)).toBeGreaterThan(cpToWinrate(50));
  });
  it('is symmetric around 0', () => {
    expect(cpToWinrate(200) + cpToWinrate(-200)).toBeCloseTo(1, 6);
  });
  it('saturates near 0/1 for large evals', () => {
    expect(cpToWinrate(5000)).toBeGreaterThan(0.99);
    expect(cpToWinrate(-5000)).toBeLessThan(0.01);
  });
});

describe('winrateToCp', () => {
  it('inverts cpToWinrate', () => {
    for (const cp of [-300, -50, 0, 75, 240]) {
      expect(winrateToCp(cpToWinrate(cp))).toBeCloseTo(cp, -1);
    }
  });
});

describe('botValueToCp', () => {
  it('maps value head to centipawns', () => {
    expect(botValueToCp(0)).toBeCloseTo(0, 0);
    expect(botValueToCp(0.5)).toBeGreaterThan(0);
    expect(botValueToCp(-0.5)).toBeLessThan(0);
    expect(botValueToCp(1)).toBeGreaterThan(botValueToCp(0.5));
  });
});
