import type { MoveClassification } from './types';

/**
 * Per-move quality on a 0–10 scale, derived purely from centipawn loss — no ML,
 * fully deterministic and transparent. Shown alongside (not instead of) the
 * classification label: the label is the category, the number is the magnitude.
 *
 * Curve: `10 · (1 − loss/1000)²`, capped at 1000 cp. This is gentle near zero
 * (small losses still read as "almost best": 50 cp → 9.0, 100 cp → 8.1) and
 * compresses large losses toward 0 (500 cp → 2.5, 1000+ → 0). It matches the
 * intended scoring table — the spec's literal `pow(loss, 0.5)` one-liner was a
 * typo: √ drops *fastest* near 0 (50 cp → 7.8), contradicting both the "almost
 * best" intent and the example table beside it. The (1−x)² curve hits the table:
 *   0→10, 50→9.0, 100→8.1, 150→7.2, 200→6.4, 400→3.6, 500→2.5, 1000→0.
 */
export function scoreMove(cpLoss: number, classification: MoveClassification): number {
  if (classification === 'book' || classification === 'only_move' || classification === 'best') {
    return 10;
  }
  if (classification === 'missed_mate') return 0;

  const normalized = Math.min(Math.max(cpLoss, 0) / 1000, 1);
  const raw = 10 * (1 - normalized) ** 2;
  return Math.max(0, Math.min(10, Math.round(raw * 10) / 10));
}
