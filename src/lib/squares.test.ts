import { describe, expect, it } from 'vitest';
import {
  allSquares,
  coordsToSquare,
  fileIndex,
  rankIndex,
  squareColor,
  squareToCoords,
} from './squares';
import type { Orientation } from './squares';

describe('square helpers', () => {
  it('computes file and rank indices', () => {
    expect(fileIndex('a1')).toBe(0);
    expect(fileIndex('h1')).toBe(7);
    expect(rankIndex('a1')).toBe(0);
    expect(rankIndex('a8')).toBe(7);
  });

  it('classifies square colors correctly', () => {
    expect(squareColor('a1')).toBe('dark');
    expect(squareColor('h1')).toBe('light');
    expect(squareColor('a8')).toBe('light');
    expect(squareColor('h8')).toBe('dark');
    expect(squareColor('e4')).toBe('light');
  });

  it('round-trips square <-> coords for both orientations', () => {
    const orientations: Orientation[] = ['white', 'black'];
    for (const orientation of orientations) {
      for (const sq of allSquares()) {
        const { col, row } = squareToCoords(sq, orientation);
        expect(col).toBeGreaterThanOrEqual(0);
        expect(col).toBeLessThanOrEqual(7);
        expect(row).toBeGreaterThanOrEqual(0);
        expect(row).toBeLessThanOrEqual(7);
        expect(coordsToSquare(col, row, orientation)).toBe(sq);
      }
    }
  });

  it('places a1 at bottom-left for white, top-right for black', () => {
    expect(squareToCoords('a1', 'white')).toEqual({ col: 0, row: 7 });
    expect(squareToCoords('a1', 'black')).toEqual({ col: 7, row: 0 });
    expect(squareToCoords('h8', 'white')).toEqual({ col: 7, row: 0 });
  });

  it('enumerates all 64 squares once', () => {
    const all = allSquares();
    expect(all).toHaveLength(64);
    expect(new Set(all).size).toBe(64);
    expect(all[0]).toBe('a8');
    expect(all[63]).toBe('h1');
  });
});
