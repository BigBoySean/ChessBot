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
 * A skewer: like a pin, but the more valuable `color` piece is in *front* (closer
 * to the enemy slider) with a less valuable `color` piece behind it — when the
 * front piece moves out of attack, the rear piece is won. The king in front (a
 * check that wins the piece behind) is the classic case.
 */
export function detectSkewer(chess: Chess, color: Color): MotifResult[] {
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
      if (PIECE_VALUE[front.type] <= PIECE_VALUE[back.type]) continue; // front must be more valuable

      out.push({
        kind: 'skewer',
        byColor: colorName(opp),
        squares: [slider.square, front.square, back.square],
        description: `${colorName(opp)}'s ${PIECE_NAME[slider.type]} on ${slider.square} skewers ${colorName(color)}'s ${PIECE_NAME[front.type]} on ${front.square}, winning the ${PIECE_NAME[back.type]} on ${back.square} behind it`,
      });
    }
  }
  return out;
}
