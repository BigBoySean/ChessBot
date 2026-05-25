import { Chess } from 'chess.js';
import type { Color } from 'chess.js';
import { colorName, opposite } from './util';
import type { MotifResult } from '../types';

const TARGET: Record<Color, 'f7' | 'f2'> = { w: 'f7', b: 'f2' };

/**
 * The Scholar's-mate pattern: a queen and bishop both bearing on f7 (f2 for Black)
 * with the enemy king still home. `scholars_mate_delivered` when the queen sits on
 * the target giving mate with bishop support; `scholars_mate_threat` when both
 * pieces aim at the target and it's underdefended.
 */
export function detectScholarsMate(chess: Chess): MotifResult[] {
  const out: MotifResult[] = [];
  const mated = chess.isCheckmate();
  const sideToMove = chess.turn();

  for (const by of ['w', 'b'] as Color[]) {
    const target = TARGET[by];
    const onTarget = chess.get(target);

    // Delivered: a `by` queen sits on the target, mate on board, bishop supports it.
    if (mated && sideToMove === opposite(by) && onTarget?.type === 'q' && onTarget.color === by) {
      const bishopSupport = chess.attackers(target, by).some((sq) => chess.get(sq)?.type === 'b');
      if (bishopSupport) {
        out.push({
          kind: 'scholars_mate_delivered',
          byColor: colorName(by),
          squares: [target],
          description: `${colorName(by)} has delivered Scholar's mate: the queen on ${target} is checkmate, supported by the bishop`,
        });
        continue;
      }
    }

    // Threat: queen and bishop both attack the target square.
    const attackers = chess.attackers(target, by);
    const hasQueen = attackers.some((sq) => chess.get(sq)?.type === 'q');
    const hasBishop = attackers.some((sq) => chess.get(sq)?.type === 'b');
    if (hasQueen && hasBishop) {
      const defenders = chess.attackers(target, opposite(by)).length;
      out.push({
        kind: 'scholars_mate_threat',
        byColor: colorName(by),
        squares: [target],
        description: `${colorName(by)}'s queen and bishop both attack ${target}${
          defenders <= 1
            ? ` (only the king defends) — Scholar's mate (Qx${target}#) is threatened`
            : `, eyeing a Scholar's-mate strike on ${target}`
        }`,
      });
    }
  }
  return out;
}

/** Convenience: detect on a FEN string. */
export function detectScholarsMateFen(fen: string): MotifResult[] {
  return detectScholarsMate(new Chess(fen));
}
