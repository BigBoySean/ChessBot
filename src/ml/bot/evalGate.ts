/**
 * The evaluation gate: a candidate model is promoted to "best" only if it wins
 * at least `threshold` of the *decisive* games (draws excluded). This is the
 * safety mechanism that prevents self-play from regressing the base model.
 */
export function shouldPromote(wins: number, losses: number, threshold = 0.55): boolean {
  const decisive = wins + losses;
  return decisive > 0 && wins / decisive >= threshold;
}
