/**
 * Centipawns → expected score (0..1) for the side the eval favors. The logistic
 * curve (lichess's fitted constant) is what makes eval differences meaningful:
 * a pawn near equality matters far more than a pawn when already +8. Used for the
 * eval graph's optional win% view and for comparing Stockfish vs the bot on one scale.
 */
const K = 0.00368208;

export function cpToWinrate(cp: number): number {
  return 1 / (1 + Math.exp(-K * cp));
}

/** Inverse: expected score (0..1) → centipawns. Clamped to a sane finite range. */
export function winrateToCp(winrate: number): number {
  const w = Math.min(0.9999, Math.max(0.0001, winrate));
  return Math.round(-Math.log(1 / w - 1) / K);
}

/** Map the bot's value head [-1, 1] onto the same centipawn scale as Stockfish. */
export function botValueToCp(valueWhite: number): number {
  // value ~ 2*winrate - 1, so winrate = (value + 1) / 2.
  const v = Math.min(1, Math.max(-1, valueWhite));
  return winrateToCp((v + 1) / 2);
}
