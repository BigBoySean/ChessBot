import type { Chess } from 'chess.js';
import type { Color } from 'chess.js';
import { PIECE_NAME, colorName, fileRank, kingSquare, opposite, toSquare } from './util';
import type { MotifResult } from '../types';

/**
 * Back-rank mate threat: a king stuck on its own back rank with all three forward
 * escape squares blocked by friendly pieces (the unmoved pawn shield), while an
 * enemy rook or queen on that back rank attacks the king's square.
 */
export function detectBackRankMate(chess: Chess): MotifResult[] {
  const out: MotifResult[] = [];

  for (const color of ['w', 'b'] as Color[]) {
    const k = kingSquare(chess, color);
    if (!k) continue;
    const [kf, kr] = fileRank(k);
    const backRank = color === 'w' ? 0 : 7;
    if (kr !== backRank) continue;

    const fwd = color === 'w' ? 1 : -1;
    const escapes = [-1, 0, 1]
      .map((df) => toSquare(kf + df, kr + fwd))
      .filter((sq): sq is NonNullable<typeof sq> => sq !== null);
    const trapped = escapes.every((sq) => {
      const p = chess.get(sq);
      return p && p.color === color; // blocked by own piece (the pawn shield)
    });
    if (!trapped) continue;

    const majorAttackers = chess.attackers(k, opposite(color)).filter((sq) => {
      const p = chess.get(sq);
      return (p?.type === 'r' || p?.type === 'q') && fileRank(sq)[1] === backRank;
    });
    if (majorAttackers.length === 0) continue;

    const atk = majorAttackers[0]!;
    out.push({
      kind: 'back_rank_mate_threat',
      byColor: colorName(opposite(color)),
      squares: [k, ...majorAttackers],
      description: `${colorName(color)}'s king on ${k} is trapped on the back rank behind its own pawns; ${colorName(opposite(color))}'s ${PIECE_NAME[chess.get(atk)!.type]} on ${atk} delivers a back-rank mate`,
    });
  }
  return out;
}
