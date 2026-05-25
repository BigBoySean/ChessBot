import { describe, expect, it } from 'vitest';
import { centipawnLoss, classifyMove, type ClassifyInput } from './classifyMove';

const base: ClassifyInput = { cpBefore: 0, cpAfter: 0, sideToMove: 'w' };

describe('centipawnLoss', () => {
  it('is the eval drop from the mover perspective, clamped at 0', () => {
    expect(centipawnLoss(50, -100, 'w')).toBe(150); // white lost 150
    expect(centipawnLoss(-100, 50, 'b')).toBe(150); // black: white-eval rose 150
    expect(centipawnLoss(0, 80, 'w')).toBe(0); // white improved -> no loss
    expect(centipawnLoss(80, 0, 'b')).toBe(0); // black improved -> no loss
  });
});

describe('classifyMove tiers (white)', () => {
  const cls = (loss: number) =>
    classifyMove({ ...base, cpBefore: 0, cpAfter: -loss, sideToMove: 'w' });
  it('maps cp loss to the right tier', () => {
    expect(cls(0)).toBe('best');
    expect(cls(10)).toBe('best');
    expect(cls(11)).toBe('excellent');
    expect(cls(25)).toBe('excellent');
    expect(cls(40)).toBe('good');
    expect(cls(80)).toBe('inaccuracy');
    expect(cls(150)).toBe('mistake');
    expect(cls(201)).toBe('blunder');
    expect(cls(900)).toBe('blunder');
  });
});

describe('classifyMove (black) flips signs', () => {
  it('a rise in white-eval is a black loss', () => {
    // Black to move; white-eval goes 0 -> +300 means black blundered 300.
    expect(classifyMove({ cpBefore: 0, cpAfter: 300, sideToMove: 'b' })).toBe('blunder');
    // white-eval goes 0 -> -300 (good for black) -> best.
    expect(classifyMove({ cpBefore: 0, cpAfter: -300, sideToMove: 'b' })).toBe('best');
  });
});

describe('classifyMove overrides', () => {
  it('only_move beats everything, even a huge loss', () => {
    expect(classifyMove({ ...base, cpBefore: 500, cpAfter: -500, onlyMove: true })).toBe(
      'only_move',
    );
  });
  it('book is tagged regardless of cp loss', () => {
    expect(classifyMove({ ...base, cpBefore: 0, cpAfter: -300, isOpeningBook: true })).toBe('book');
  });
  it('only_move takes precedence over book', () => {
    expect(classifyMove({ ...base, onlyMove: true, isOpeningBook: true })).toBe('only_move');
  });
});

describe('classifyMove mate transitions', () => {
  it('flags missed_mate when the mover had a forced mate and loses it', () => {
    // White had mate (+), after the move no mate -> missed_mate.
    expect(
      classifyMove({
        cpBefore: 9997,
        cpAfter: 400,
        sideToMove: 'w',
        mateBefore: 2,
        mateAfter: null,
      }),
    ).toBe('missed_mate');
  });
  it('keeping the mate (mate 2 -> mate 3) is best, not missed', () => {
    expect(
      classifyMove({ cpBefore: 9997, cpAfter: 9995, sideToMove: 'w', mateBefore: 2, mateAfter: 3 }),
    ).toBe('best');
  });
  it('black missing a mate flips correctly', () => {
    expect(
      classifyMove({
        cpBefore: -9997,
        cpAfter: -400,
        sideToMove: 'b',
        mateBefore: -2,
        mateAfter: null,
      }),
    ).toBe('missed_mate');
  });
  it('finding a mate (no mate before, mate after) is best', () => {
    expect(
      classifyMove({
        cpBefore: 300,
        cpAfter: 9997,
        sideToMove: 'w',
        mateBefore: null,
        mateAfter: 2,
      }),
    ).toBe('best');
  });
});
