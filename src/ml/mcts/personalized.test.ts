import { describe, expect, it } from 'vitest';
import type { Evaluator } from './types';
import { blendPolicies, personalizeEvaluator, sideToMove } from './personalized';

const WHITE_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1';

/** A base evaluator that returns fixed values regardless of fen. */
function fixedEvaluator(policy: Float32Array, value: number): Evaluator {
  return { evaluate: () => Promise.resolve({ policy: policy.slice(), value }) };
}

describe('sideToMove', () => {
  it('reads the side-to-move field', () => {
    expect(sideToMove(WHITE_TO_MOVE)).toBe('w');
    expect(sideToMove(BLACK_TO_MOVE)).toBe('b');
  });
});

describe('blendPolicies', () => {
  const a = new Float32Array([0.8, 0.2]);
  const b = new Float32Array([0.0, 1.0]);

  const closeTo = (got: Float32Array, want: number[]) => {
    expect(got.length).toBe(want.length);
    want.forEach((w, i) => expect(got[i]!).toBeCloseTo(w, 6));
  };

  it('returns the base at weight 0 and the other at weight 1', () => {
    closeTo(blendPolicies(a, b, 0), [0.8, 0.2]);
    closeTo(blendPolicies(a, b, 1), [0, 1]);
  });

  it('mixes and stays normalized', () => {
    const m = blendPolicies(a, b, 0.5);
    expect(m[0]! + m[1]!).toBeCloseTo(1, 6);
    expect(m[0]!).toBeCloseTo(0.4, 6);
    expect(m[1]!).toBeCloseTo(0.6, 6);
  });

  it('clamps out-of-range weights', () => {
    closeTo(blendPolicies(a, b, -5), [0.8, 0.2]);
    closeTo(blendPolicies(a, b, 5), [0, 1]);
  });
});

describe('personalizeEvaluator', () => {
  const base = new Float32Array([0.5, 0.5]);

  it('is a passthrough when no hooks have weight', async () => {
    const ev = personalizeEvaluator(fixedEvaluator(base, 0.2), { botColor: 'w' });
    const out = await ev.evaluate(BLACK_TO_MOVE);
    expect(Array.from(out.policy)).toEqual([0.5, 0.5]);
    expect(out.value).toBe(0.2);
  });

  it('blends opponent policy only on the human move', async () => {
    const human = new Float32Array([1, 0]);
    const ev = personalizeEvaluator(fixedEvaluator(base, 0), {
      botColor: 'w',
      predictOpponent: () => human,
      opponentWeight: 1,
    });
    // Human is black: their move -> blended fully to the human policy.
    const onHuman = await ev.evaluate(BLACK_TO_MOVE);
    expect(Array.from(onHuman.policy)).toEqual([1, 0]);
    // Bot (white) to move -> base policy untouched.
    const onBot = await ev.evaluate(WHITE_TO_MOVE);
    expect(Array.from(onBot.policy)).toEqual([0.5, 0.5]);
  });

  it('nudges value toward the bot by resemblance, sign depends on side to move', async () => {
    const hooks = {
      botColor: 'w' as const,
      weaknessResemblance: () => 1,
      weaknessWeight: 0.4,
    };
    const ev = personalizeEvaluator(fixedEvaluator(base, 0), hooks);
    // Human (black) to move: a weakness is bad for them -> value (their POV) drops.
    expect((await ev.evaluate(BLACK_TO_MOVE)).value).toBeCloseTo(-0.4, 6);
    // Bot (white) to move: same resemblance is good for the bot -> value rises.
    expect((await ev.evaluate(WHITE_TO_MOVE)).value).toBeCloseTo(0.4, 6);
  });

  it('clamps the nudged value to [-1, 1]', async () => {
    const ev = personalizeEvaluator(fixedEvaluator(base, 0.9), {
      botColor: 'w',
      weaknessResemblance: () => 1,
      weaknessWeight: 0.5,
    });
    expect((await ev.evaluate(WHITE_TO_MOVE)).value).toBe(1);
  });
});
