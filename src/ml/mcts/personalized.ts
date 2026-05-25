import type { Evaluation, Evaluator } from './types';

/**
 * Personalization wraps the base NN evaluator so the bot plays *this* opponent
 * rather than an abstract optimal player. Two effects, both applied as a thin
 * decorator over the evaluator the search already uses (no changes to the search
 * itself):
 *
 *  - **Opponent modeling.** On the human's move, blend the base policy with the
 *    per-user player model so the tree explores the moves they'll actually play,
 *    not just the engine-best ones. Makes traps and practical chances realistic.
 *  - **Weakness bias.** Nudge a position's value toward the bot when it resembles
 *    a spot the human has historically blundered (cosine similarity to position
 *    memory). Backed up through the tree, this steers the human into uncomfortable
 *    territory.
 *
 * The hooks are injected callbacks so this module stays pure (no tf, no IndexedDB,
 * no React). The worker builds the callbacks from the player model + embedding
 * model + stored memories, and only supplies them once personalization is active.
 */
export interface PersonalizationHooks {
  /** The bot's color. Opponent modeling only fires on the *other* side's move. */
  botColor: 'w' | 'b';
  /** The human's predicted policy for a fen, or null if the model isn't ready. */
  predictOpponent?: (fen: string) => Float32Array | null;
  /** Blend weight for opponent modeling, 0..1 (0 disables). */
  opponentWeight?: number;
  /** How much a position resembles a recorded human weakness, 0..1 (0 = none). */
  weaknessResemblance?: (fen: string) => number;
  /** Max value nudge (toward the bot) at maximal resemblance, 0 disables. */
  weaknessWeight?: number;
}

export function sideToMove(fen: string): 'w' | 'b' {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

/** Convex blend of two policies, renormalized to sum to 1. */
export function blendPolicies(
  base: Float32Array,
  other: Float32Array,
  weight: number,
): Float32Array {
  const w = weight < 0 ? 0 : weight > 1 ? 1 : weight;
  const n = base.length;
  const out = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = (1 - w) * base[i]! + w * (other[i] ?? 0);
    out[i] = v;
    sum += v;
  }
  if (sum > 0) for (let i = 0; i < n; i++) out[i]! /= sum;
  return out;
}

/** Wrap a base evaluator with opponent modeling + weakness bias. */
export function personalizeEvaluator(base: Evaluator, hooks: PersonalizationHooks): Evaluator {
  const opponentWeight = hooks.opponentWeight ?? 0;
  const weaknessWeight = hooks.weaknessWeight ?? 0;

  return {
    async evaluate(fen: string): Promise<Evaluation> {
      const result = await base.evaluate(fen);
      let policy = result.policy;
      let value = result.value;
      const stm = sideToMove(fen);

      // Opponent modeling: only on the human's move.
      if (stm !== hooks.botColor && opponentWeight > 0 && hooks.predictOpponent) {
        const human = hooks.predictOpponent(fen);
        if (human && human.length === policy.length) {
          policy = blendPolicies(policy, human, opponentWeight);
        }
      }

      // Weakness bias: value is from the side-to-move's perspective, so a position
      // that's bad for the human means lower value when the human is to move and
      // higher value when the bot is to move.
      if (weaknessWeight > 0 && hooks.weaknessResemblance) {
        const r = hooks.weaknessResemblance(fen);
        if (r > 0) {
          const nudge = (r > 1 ? 1 : r) * weaknessWeight;
          value += stm === hooks.botColor ? nudge : -nudge;
          value = value < -1 ? -1 : value > 1 ? 1 : value;
        }
      }

      return { policy, value };
    },
  };
}
