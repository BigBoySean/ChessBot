// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { detectOpeningWith, type EcoMap } from './detectOpening';

const eco = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../../public/data/eco.json', import.meta.url)), 'utf8'),
) as EcoMap;

describe('detectOpeningWith', () => {
  it('recognizes the Italian Game', () => {
    const o = detectOpeningWith(eco, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
    expect(o?.name).toBe('Italian Game');
    expect(o?.eco).toBe('C50');
  });

  it('recognizes the Sicilian Najdorf', () => {
    const o = detectOpeningWith(eco, [
      'e4',
      'c5',
      'Nf3',
      'd6',
      'd4',
      'cxd4',
      'Nxd4',
      'Nf6',
      'Nc3',
      'a6',
    ]);
    expect(o?.name).toBe('Sicilian Defense');
    expect(o?.variation).toMatch(/Najdorf/);
  });

  it('recognizes the Caro-Kann', () => {
    const o = detectOpeningWith(eco, ['e4', 'c6']);
    expect(o?.name).toBe('Caro-Kann Defense');
  });

  it('matches the longest known prefix, ignoring out-of-book tail', () => {
    const o = detectOpeningWith(eco, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'h6', 'O-O', 'a5']);
    expect(o?.name).toBe('Italian Game'); // tail (h6, a5...) isn't in book
  });

  it('returns null when no prefix is in book', () => {
    expect(detectOpeningWith(eco, ['Zz9', 'Qx0'])).toBeNull();
  });

  it('returns null for an empty move list', () => {
    expect(detectOpeningWith(eco, [])).toBeNull();
  });
});
