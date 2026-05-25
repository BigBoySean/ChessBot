/**
 * Single source of truth for board-arrow *sizing* (all three arrow types: review
 * best/played, MCTS visit-weighted, and right-click annotations). Values are in
 * board units — the board SVG viewBox is `0 0 8 8`, so 1 = one square. Colors
 * stay theme-driven in CSS; only geometry/opacity live here.
 *
 * Slimmed in 5.5: line width ~40% thinner, arrowheads scaled to match, opacity
 * ×0.85. Tune arrows app-wide by editing this one object.
 */
export const ARROW = {
  /** Static arrow line width (review + right-click). ~7% of a square. */
  width: 0.1,
  /** Base opacity for arrow lines + heads. */
  opacity: 0.72,
  /** Arrowhead length and half-width, shared by every arrow type. */
  headLen: 0.2,
  headHalf: 0.12,
  /** MCTS line width = base + weight·scale (preserves the thickness *ratio*). */
  mctsWidthBase: 0.042,
  mctsWidthScale: 0.096,
  /** MCTS head opacity = base + weight·scale. */
  mctsHeadOpacityBase: 0.3,
  mctsHeadOpacityScale: 0.47,
  /** Played-move arrows are a touch fainter than the best-move arrow. */
  playedOpacityFactor: 0.85,
} as const;
