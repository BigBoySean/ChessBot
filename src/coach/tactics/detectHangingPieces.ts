import type { Chess } from 'chess.js';
import { PIECE_VALUE, allPieces, opposite } from './util';
import type { HangingPiece } from '../types';

/**
 * A piece is "hanging" when the opponent attacks its square more times than the
 * owner defends it. Kings are excluded (their safety is the check logic's job).
 * Pure board query via chess.js `attackers()`.
 */
export function detectHangingPieces(chess: Chess): HangingPiece[] {
  const out: HangingPiece[] = [];
  for (const p of allPieces(chess)) {
    if (p.type === 'k') continue;
    const attackers = chess.attackers(p.square, opposite(p.color)).length;
    const defenders = chess.attackers(p.square, p.color).length;
    if (attackers > defenders) {
      out.push({
        square: p.square,
        piece: p.type,
        color: p.color,
        attackers,
        defenders,
        value: PIECE_VALUE[p.type],
      });
    }
  }
  return out;
}
