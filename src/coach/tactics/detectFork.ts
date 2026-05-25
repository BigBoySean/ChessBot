import type { Chess } from 'chess.js';
import type { Color } from 'chess.js';
import { PIECE_NAME, PIECE_VALUE, allPieces, colorName, isCapturableForFree } from './util';
import type { MotifResult } from '../types';

/**
 * A fork: one piece of `byColor` attacks ≥2 enemy pieces of higher value (the king
 * counts as highest), and the forker isn't itself capturable for free. `attacker`
 * attacks enemy square `e` iff `attacker.square ∈ attackers(e, byColor)`.
 */
export function detectFork(chess: Chess, byColor: Color): MotifResult[] {
  const out: MotifResult[] = [];
  const pieces = allPieces(chess);
  const enemies = pieces.filter((p) => p.color !== byColor);

  for (const attacker of pieces.filter((p) => p.color === byColor)) {
    const vAtt = PIECE_VALUE[attacker.type];
    const victims = enemies.filter(
      (e) =>
        chess.attackers(e.square, byColor).includes(attacker.square) &&
        (e.type === 'k' || PIECE_VALUE[e.type] > vAtt),
    );
    if (victims.length < 2) continue;
    if (isCapturableForFree(chess, attacker.square, byColor)) continue;

    out.push({
      kind: 'fork',
      byColor: colorName(byColor),
      squares: [attacker.square, ...victims.map((v) => v.square)],
      description: `${colorName(byColor)}'s ${PIECE_NAME[attacker.type]} on ${attacker.square} forks ${victims
        .map((v) => `the ${PIECE_NAME[v.type]} on ${v.square}`)
        .join(' and ')}`,
    });
  }
  return out;
}
