import type { Chess } from 'chess.js';
import type { Color } from 'chess.js';
import {
  PIECE_NAME,
  PIECE_VALUE,
  allPieces,
  colorName,
  opposite,
  rayPieces,
  sliderDirs,
} from './util';
import type { MotifResult } from '../types';

/**
 * A pin: an enemy slider's ray hits a `color` piece, then a more valuable `color`
 * piece (or the king) directly behind it. Absolute when the rear piece is the king.
 * Found by ray-casting from every enemy slider (chess.js `attackers` can't see past
 * the front piece, so we walk the line ourselves).
 */
export function detectPin(chess: Chess, color: Color): MotifResult[] {
  const out: MotifResult[] = [];
  const opp = opposite(color);
  const sliders = allPieces(chess).filter(
    (p) => p.color === opp && (p.type === 'r' || p.type === 'b' || p.type === 'q'),
  );

  for (const slider of sliders) {
    for (const [df, dr] of sliderDirs(slider.type)) {
      const ray = rayPieces(chess, slider.square, df, dr);
      if (ray.length < 2) continue;
      const front = ray[0]!;
      const back = ray[1]!;
      if (front.color !== color || back.color !== color) continue;
      const pinnedToKing = back.type === 'k';
      if (!pinnedToKing && PIECE_VALUE[back.type] <= PIECE_VALUE[front.type]) continue;

      out.push({
        kind: 'pin',
        byColor: colorName(opp),
        squares: [slider.square, front.square, back.square],
        description: pinnedToKing
          ? `${colorName(color)}'s ${PIECE_NAME[front.type]} on ${front.square} is pinned to the king by ${colorName(opp)}'s ${PIECE_NAME[slider.type]} on ${slider.square}`
          : `${colorName(color)}'s ${PIECE_NAME[front.type]} on ${front.square} is pinned against the ${PIECE_NAME[back.type]} on ${back.square} by ${colorName(opp)}'s ${PIECE_NAME[slider.type]} on ${slider.square}`,
      });
    }
  }
  return out;
}
