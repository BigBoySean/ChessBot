import type { PieceKey, PieceSet } from '@/themes/types';

/**
 * "Standard" piece set — classic, outlined silhouettes.
 *
 * Each piece is authored once as a color-agnostic shape function and rendered
 * twice (white / black) through a small palette. Adding or tweaking the set is a
 * single-file change; the board never knows what's inside.
 */

interface Palette {
  fill: string;
  stroke: string;
  /** Inner detail / accent stroke (slits, manes, etc.). */
  accent: string;
  sw: number;
}

const WHITE: Palette = { fill: '#f7f6f1', stroke: '#1c1a17', accent: '#1c1a17', sw: 1.5 };
const BLACK: Palette = { fill: '#2b2a28', stroke: '#0a0a09', accent: '#e9e7e0', sw: 1.5 };

const wrap = (p: Palette, body: string): string =>
  `<g fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.sw}" stroke-linejoin="round" stroke-linecap="round">${body}</g>`;

/** Shared rounded base used by every piece. */
const base = (): string =>
  `<path d="M11 34 h23 a2.6 2.6 0 0 1 2.6 2.6 V38.4 a1.4 1.4 0 0 1 -1.4 1.4 H9.8 a1.4 1.4 0 0 1 -1.4 -1.4 V36.6 A2.6 2.6 0 0 1 11 34 Z"/>`;

const pawn = (p: Palette): string =>
  wrap(
    p,
    [
      `<circle cx="22.5" cy="13" r="5.2"/>`,
      `<path d="M18 17.5 q4.5 2.6 9 0 c0.7 3 -0.9 5.6 -2.6 7.6 l2.7 9.4 h-13.2 l2.7 -9.4 c-1.7 -2 -3.3 -4.6 -2.6 -7.6 z"/>`,
      base(),
    ].join(''),
  );

const rook = (p: Palette): string =>
  wrap(
    p,
    [
      // Crenellated tower top.
      `<path d="M12.5 14 V8.5 h4 v2.4 h3.5 v-2.4 h5 v2.4 h3.5 v-2.4 h4 V14 l-2.4 2.6 v10.4 l2.4 2.5 v3 h-20 v-3 l2.4 -2.5 V16.6 Z"/>`,
      `<path d="M16.6 16.8 h11.8 v8.2 h-11.8 z" fill="none" stroke="${p.accent}" stroke-width="${p.sw * 0.7}"/>`,
      base(),
    ].join(''),
  );

const knight = (p: Palette): string =>
  wrap(
    p,
    [
      `<path d="M22.6 9.2 c3.4 0 6.6 1.6 8.2 4.9 c1.6 3.2 2 7.4 2 11.7 c0 3.4 0.2 5.6 1.2 8.2 H13 c0 -3.1 0.6 -5.4 2.3 -7.5 c1.9 -2.3 4.8 -4 6.9 -5.9 c1 -0.9 1.5 -2 0.7 -2.9 c-0.8 -0.9 -2.1 -0.4 -3.4 0.4 c-1.6 1 -3 2.4 -4.6 2.4 c-1.5 0 -2.5 -1.1 -2 -2.8 c0.7 -2.6 2.7 -4.8 5.1 -6.5 c1.7 -1.2 3.6 -2.1 5.6 -2.6 z"/>`,
      // Eye + ear detail.
      `<circle cx="19.6" cy="16.2" r="0.95" fill="${p.accent}" stroke="none"/>`,
      `<path d="M27.4 11.2 l2 -2.6 l0.9 3.1 z" fill="${p.accent}" stroke="none"/>`,
      // Mane line.
      `<path d="M31.2 16 c1 3 1.3 7 1.2 11" fill="none" stroke="${p.accent}" stroke-width="${p.sw * 0.7}"/>`,
      base(),
    ].join(''),
  );

const bishop = (p: Palette): string =>
  wrap(
    p,
    [
      `<circle cx="22.5" cy="8" r="2.2"/>`,
      `<path d="M22.5 10.4 c-5 1.4 -8.2 6.2 -8.2 11.3 c0 4.2 2.4 7.2 8.2 9.3 c5.8 -2.1 8.2 -5.1 8.2 -9.3 c0 -5.1 -3.2 -9.9 -8.2 -11.3 z"/>`,
      `<path d="M22.5 13 v9 M18.8 18 h7.4" fill="none" stroke="${p.accent}" stroke-width="${p.sw * 0.8}"/>`,
      `<path d="M15 31 q7.5 3 15 0 v3 h-15 z"/>`,
      base(),
    ].join(''),
  );

const queen = (p: Palette): string =>
  wrap(
    p,
    [
      `<circle cx="9" cy="9.5" r="1.9"/>`,
      `<circle cx="17" cy="7.6" r="1.9"/>`,
      `<circle cx="22.5" cy="6.6" r="2.0"/>`,
      `<circle cx="28" cy="7.6" r="1.9"/>`,
      `<circle cx="36" cy="9.5" r="1.9"/>`,
      `<path d="M9 10.5 l3.4 18.5 h20.2 L36 10.5 l-6 9 l-3.4 -10.6 l-4.1 11.4 l-4.1 -11.4 L15 19.5 z"/>`,
      `<path d="M12 29 h21 q1.6 2.2 0 4 h-21 q-1.6 -1.8 0 -4 z"/>`,
      base(),
    ].join(''),
  );

const king = (p: Palette): string =>
  wrap(
    p,
    [
      `<path d="M22.5 4 v6 M19.5 6.6 h6" fill="none" stroke="${p.stroke}" stroke-width="${p.sw * 1.4}"/>`,
      `<path d="M22.5 11 c-1.4 2.4 -3 4 -7 5.2 c-3.8 1.2 -5 4.4 -5 7.3 c0 3.4 2.6 5.6 5 6.9 h14 c2.4 -1.3 5 -3.5 5 -6.9 c0 -2.9 -1.2 -6.1 -5 -7.3 c-4 -1.2 -5.6 -2.8 -7 -5.2 z"/>`,
      `<path d="M16 23 q6.5 4 13 0" fill="none" stroke="${p.accent}" stroke-width="${p.sw * 0.8}"/>`,
      `<path d="M11.5 30 h22 q1.6 2.2 0 4 h-22 q-1.6 -1.8 0 -4 z"/>`,
      base(),
    ].join(''),
  );

function build(): Record<PieceKey, string> {
  return {
    wp: pawn(WHITE),
    wn: knight(WHITE),
    wb: bishop(WHITE),
    wr: rook(WHITE),
    wq: queen(WHITE),
    wk: king(WHITE),
    bp: pawn(BLACK),
    bn: knight(BLACK),
    bb: bishop(BLACK),
    br: rook(BLACK),
    bq: queen(BLACK),
    bk: king(BLACK),
  };
}

export const standardPieceSet: PieceSet = {
  id: 'standard',
  name: 'Standard',
  viewBox: '0 0 45 45',
  pieces: build(),
};
