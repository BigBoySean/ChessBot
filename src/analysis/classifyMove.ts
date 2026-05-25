import type { MoveClassification } from './types';

/**
 * Pure move classification. Inputs are White-POV evals (centipawns, with mates
 * normalized to large finite values; see uci.ts) before and after the move, plus
 * the side that moved. Centipawn loss is taken from the *mover's* perspective —
 * for White, a drop in the White-POV eval is a loss; for Black, a rise is a loss.
 *
 * Thresholds (pawns of loss): best 0–0.1, excellent 0.1–0.25, good 0.25–0.5,
 * inaccuracy 0.5–1, mistake 1–2, blunder 2+. Overrides: a forced move is
 * `only_move` (never a blunder); recognized opening moves are `book`; throwing
 * away a forced mate is `missed_mate`.
 */
export interface ClassifyInput {
  /** White-POV eval before the move. */
  cpBefore: number;
  /** White-POV eval after the move. */
  cpAfter: number;
  sideToMove: 'w' | 'b';
  /** This position is a recognized opening (book) move. */
  isOpeningBook?: boolean;
  /** Only one legal move was available. */
  onlyMove?: boolean;
  /** White-POV signed moves-to-mate before the move (+ = White mates), or null. */
  mateBefore?: number | null;
  /** White-POV signed moves-to-mate after the move, or null. */
  mateAfter?: number | null;
}

/** Centipawn loss from the moving side's perspective (never negative). */
export function centipawnLoss(cpBefore: number, cpAfter: number, sideToMove: 'w' | 'b'): number {
  const drop = sideToMove === 'w' ? cpBefore - cpAfter : cpAfter - cpBefore;
  return Math.max(0, drop);
}

const moverHasMate = (mate: number | null | undefined, side: 'w' | 'b'): boolean =>
  mate != null && (side === 'w' ? mate > 0 : mate < 0);

export function classifyMove(input: ClassifyInput): MoveClassification {
  const { cpBefore, cpAfter, sideToMove, isOpeningBook, onlyMove, mateBefore, mateAfter } = input;

  // A forced move is never a blunder, whatever it costs.
  if (onlyMove) return 'only_move';
  // Recognized opening theory, regardless of cp loss.
  if (isOpeningBook) return 'book';

  // Threw away a forced mate (the mover had one before and has none after).
  if (moverHasMate(mateBefore, sideToMove) && !moverHasMate(mateAfter, sideToMove)) {
    return 'missed_mate';
  }

  const loss = centipawnLoss(cpBefore, cpAfter, sideToMove);
  if (loss <= 10) return 'best';
  if (loss <= 25) return 'excellent';
  if (loss <= 50) return 'good';
  if (loss <= 100) return 'inaccuracy';
  if (loss <= 200) return 'mistake';
  return 'blunder';
}
