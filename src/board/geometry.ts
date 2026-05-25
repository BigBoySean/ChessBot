import { coordsToSquare, squareToCoords, type Coords, type Orientation } from '@/lib/squares';
import type { Square } from '@/game/types';
import { ARROW } from './arrowStyle';

/** The board square under a client point, or null if outside the board. */
export function squareAtPoint(
  rect: DOMRect,
  clientX: number,
  clientY: number,
  orientation: Orientation,
): Square | null {
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
  const size = rect.width / 8;
  const col = Math.min(7, Math.max(0, Math.floor(x / size)));
  const row = Math.min(7, Math.max(0, Math.floor(y / size)));
  return coordsToSquare(col, row, orientation);
}

/** Center of a square in board user units (viewBox 0..8). */
export function squareCenter(square: Square, orientation: Orientation): Coords {
  const { col, row } = squareToCoords(square, orientation);
  return { col: col + 0.5, row: row + 0.5 };
}

export interface ArrowGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  head: string; // polygon points
}

/** Compute a line + arrowhead between two squares, in board user units. */
export function arrowGeometry(from: Square, to: Square, orientation: Orientation): ArrowGeometry {
  const a = squareCenter(from, orientation);
  const b = squareCenter(to, orientation);
  const dx = b.col - a.col;
  const dy = b.row - a.row;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;

  const headLen = ARROW.headLen;
  const headHalf = ARROW.headHalf;
  const tipX = b.col - ux * 0.06;
  const tipY = b.row - uy * 0.06;
  const baseX = tipX - ux * headLen;
  const baseY = tipY - uy * headLen;
  // Perpendicular unit vector.
  const px = -uy;
  const py = ux;

  const head = [
    `${tipX},${tipY}`,
    `${baseX + px * headHalf},${baseY + py * headHalf}`,
    `${baseX - px * headHalf},${baseY - py * headHalf}`,
  ].join(' ');

  return {
    x1: a.col + ux * 0.18,
    y1: a.row + uy * 0.18,
    x2: baseX,
    y2: baseY,
    head,
  };
}
