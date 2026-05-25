import { describe, expect, it } from 'vitest';
import { arrowGeometry, squareAtPoint, squareCenter } from './geometry';

const rect = { left: 0, top: 0, width: 800, height: 800 } as DOMRect;

describe('squareAtPoint', () => {
  it('maps the center of each square (white orientation)', () => {
    // a8 is top-left for white: col 0, row 0.
    expect(squareAtPoint(rect, 50, 50, 'white')).toBe('a8');
    // h1 is bottom-right: col 7, row 7.
    expect(squareAtPoint(rect, 750, 750, 'white')).toBe('h1');
    // e2: file e (col 4), rank 2 -> row 6.
    expect(squareAtPoint(rect, 4 * 100 + 50, 6 * 100 + 50, 'white')).toBe('e2');
  });

  it('mirrors for black orientation', () => {
    expect(squareAtPoint(rect, 50, 50, 'black')).toBe('h1');
    expect(squareAtPoint(rect, 750, 750, 'black')).toBe('a8');
  });

  it('returns null outside the board', () => {
    expect(squareAtPoint(rect, -1, 50, 'white')).toBeNull();
    expect(squareAtPoint(rect, 50, 801, 'white')).toBeNull();
  });
});

describe('squareCenter', () => {
  it('returns center in board units', () => {
    expect(squareCenter('a8', 'white')).toEqual({ col: 0.5, row: 0.5 });
    expect(squareCenter('h1', 'white')).toEqual({ col: 7.5, row: 7.5 });
  });
});

describe('arrowGeometry', () => {
  it('produces a line and a 3-point arrowhead', () => {
    const g = arrowGeometry('e2', 'e4', 'white');
    expect(g.head.split(' ')).toHaveLength(3);
    expect(typeof g.x1).toBe('number');
    expect(typeof g.y2).toBe('number');
  });
});
