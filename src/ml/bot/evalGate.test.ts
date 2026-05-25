import { describe, expect, it } from 'vitest';
import { shouldPromote } from './evalGate';

describe('evaluation gate', () => {
  it('promotes at or above the threshold of decisive games', () => {
    expect(shouldPromote(22, 18)).toBe(true); // 55%
    expect(shouldPromote(23, 17)).toBe(true);
    expect(shouldPromote(6, 4, 0.55)).toBe(true); // 60%
  });

  it('rejects below the threshold', () => {
    expect(shouldPromote(21, 19)).toBe(false); // 52.5%
    expect(shouldPromote(0, 0)).toBe(false); // all draws / no games
    expect(shouldPromote(10, 30)).toBe(false);
  });

  it('ignores draws (only decisive games count)', () => {
    // 6 wins, 4 losses, (draws don't enter) -> 60% -> promote.
    expect(shouldPromote(6, 4, 0.55)).toBe(true);
  });
});
