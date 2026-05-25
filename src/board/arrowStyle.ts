/**
 * Single source of truth for board-arrow *sizing* (all three arrow types: review
 * best/played, MCTS visit-weighted, and right-click annotations). Values are in
 * board units — the board SVG viewBox is `0 0 8 8`, so 1 = one square. Colors
 * stay theme-driven in CSS; only geometry/opacity live here.
 *
 * Slim, lichess-like proportions: a thin shaft and a compact arrowhead (~0.2
 * squares wide) that doesn't obscure the piece underneath. Tune arrows app-wide
 * by editing this one object. (Note: arrowhead `<polygon>`s must be FILL ONLY —
 * a stroke with no stroke-width defaults to a full-square outline; see index.css.)
 */
export const ARROW = {
  /** Static arrow line width (review + right-click). ~5% of a square. */
  width: 0.05,
  /** Base opacity for arrow lines + heads. */
  opacity: 0.72,
  /** Arrowhead length and half-width (full width = 2·headHalf ≈ 0.2 squares). */
  headLen: 0.18,
  headHalf: 0.1,
  /** MCTS line width = base + weight·scale (preserves the thickness *ratio*;
   *  thickest ≈ 0.075 ≈ 1.5× the fixed width). */
  mctsWidthBase: 0.03,
  mctsWidthScale: 0.045,
  /** MCTS head opacity = base + weight·scale. */
  mctsHeadOpacityBase: 0.3,
  mctsHeadOpacityScale: 0.47,
  /** Played-move arrows are a touch fainter than the best-move arrow. */
  playedOpacityFactor: 0.85,
} as const;
