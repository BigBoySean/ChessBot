import { Chess } from 'chess.js';
import type { Color } from 'chess.js';
import { PIECE_NAME, colorName, opposite } from './util';
import { detectHangingPieces } from './detectHangingPieces';
import { detectFork } from './detectFork';
import { detectPin } from './detectPin';
import { detectSkewer } from './detectSkewer';
import { detectDiscoveredAttack } from './detectDiscoveredAttack';
import { detectScholarsMate } from './detectScholarsMate';
import { detectBackRankMate } from './detectBackRankMate';
import type { MotifResult } from '../types';

export {
  detectHangingPieces,
  detectFork,
  detectPin,
  detectSkewer,
  detectDiscoveredAttack,
  detectScholarsMate,
  detectBackRankMate,
};

/** All tactical motifs present in one position. */
export function detectMotifs(fen: string): MotifResult[] {
  const chess = new Chess(fen);
  const motifs: MotifResult[] = [];

  for (const color of ['w', 'b'] as Color[]) {
    motifs.push(...detectFork(chess, color));
    motifs.push(...detectDiscoveredAttack(chess, color));
    motifs.push(...detectPin(chess, color));
    motifs.push(...detectSkewer(chess, color));
  }
  motifs.push(...detectScholarsMate(chess));
  motifs.push(...detectBackRankMate(chess));

  for (const h of detectHangingPieces(chess)) {
    motifs.push({
      kind: 'hanging_piece',
      byColor: colorName(opposite(h.color)),
      squares: [h.square],
      description: `${colorName(h.color)}'s ${PIECE_NAME[h.piece]} on ${h.square} is hanging (${h.attackers} attacker${h.attackers === 1 ? '' : 's'} vs ${h.defenders} defender${h.defenders === 1 ? '' : 's'})`,
    });
  }
  return motifs;
}

/** Motifs for the positions before and after a move. */
export function detectAllMotifs(
  beforeFen: string,
  afterFen: string,
): { before: MotifResult[]; after: MotifResult[] } {
  return { before: detectMotifs(beforeFen), after: detectMotifs(afterFen) };
}
