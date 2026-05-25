import type { Chess } from 'chess.js';
import type { Color } from 'chess.js';
import { PIECE_NAME, PIECE_VALUE, allPieces, colorName, rayPieces, sliderDirs } from './util';
import type { MotifResult } from '../types';

/**
 * A discovered attack: a `byColor` slider's ray is blocked by one of its own
 * pieces (the "mask"); directly beyond the mask is an enemy piece. Moving the mask
 * uncovers the slider's attack on that piece (discovered check when it's the king).
 * Only flagged for meaningful targets (minor value or higher / king).
 */
export function detectDiscoveredAttack(chess: Chess, byColor: Color): MotifResult[] {
  const out: MotifResult[] = [];
  const sliders = allPieces(chess).filter(
    (p) => p.color === byColor && (p.type === 'r' || p.type === 'b' || p.type === 'q'),
  );

  for (const slider of sliders) {
    for (const [df, dr] of sliderDirs(slider.type)) {
      const ray = rayPieces(chess, slider.square, df, dr);
      if (ray.length < 2) continue;
      const mask = ray[0]!;
      const target = ray[1]!;
      if (mask.color !== byColor || target.color === byColor) continue;
      if (mask.type === 'k') continue; // the king isn't a discovery mask in practice
      if (target.type !== 'k' && PIECE_VALUE[target.type] < 3) continue;

      const check = target.type === 'k';
      out.push({
        kind: 'discovered_attack',
        byColor: colorName(byColor),
        squares: [slider.square, mask.square, target.square],
        description: `moving ${colorName(byColor)}'s ${PIECE_NAME[mask.type]} on ${mask.square} uncovers a discovered ${check ? 'check' : 'attack'} from the ${PIECE_NAME[slider.type]} on ${slider.square} against the ${PIECE_NAME[target.type]} on ${target.square}`,
      });
    }
  }
  return out;
}
