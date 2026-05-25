import type { PieceKey, PieceSet } from '@/themes/types';

/**
 * "Modern" piece set — flat, minimalist geometric silhouettes. No outlines; a
 * single fill per color with a faint tonal accent for depth. Authored in 45x45.
 */

interface Palette {
  fill: string;
  /** Faint accent layered for a hint of depth (kept subtle). */
  accent: string;
  /** Thin edge so light pieces stay legible on light squares. */
  stroke: string;
  sw: number;
}

const WHITE: Palette = { fill: '#eef0f3', accent: '#b9c0cb', stroke: '#9aa3b2', sw: 0.7 };
const BLACK: Palette = { fill: '#363b45', accent: '#1c2027', stroke: '#10131a', sw: 0.7 };

const wrap = (p: Palette, body: string): string =>
  `<g fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.sw}" stroke-linejoin="round" stroke-linecap="round">${body}</g>`;

/** Shared flat base. */
const base = (p: Palette): string =>
  `<rect x="9.5" y="35" width="26" height="4.2" rx="2.1"/>` +
  `<rect x="11.5" y="33.4" width="22" height="2.2" rx="1.1" fill="${p.accent}"/>`;

const pawn = (p: Palette): string =>
  wrap(
    p,
    `<circle cx="22.5" cy="14" r="6"/>` + `<path d="M16.5 21 h12 l2.4 13 h-16.8 z"/>` + base(p),
  );

const rook = (p: Palette): string =>
  wrap(
    p,
    `<path d="M13 9 h4 v2.8 h4 v-2.8 h3 v2.8 h4 v-2.8 h4 v8 h-23 z"/>` +
      `<path d="M15 18 h15 l1.6 16 h-18.2 z"/>` +
      base(p),
  );

const knight = (p: Palette): string =>
  wrap(
    p,
    `<path d="M21 9 l8 2.5 c3.4 1.1 4.8 4.4 4.8 9 v13.5 H12.5 c0 -4 1.4 -6.6 4.4 -8.9 c2.6 -2 5.2 -3.6 5.2 -5.2 c0 -1.3 -1.3 -1.7 -2.7 -1 l-3.8 1.9 c-1.7 0.9 -3.4 -0.2 -3.1 -2.1 c0.5 -3.6 3.4 -6.7 8.5 -10.1 z"/>` +
      `<circle cx="19.3" cy="16.6" r="1.1" fill="${p.accent}"/>` +
      base(p),
  );

const bishop = (p: Palette): string =>
  wrap(
    p,
    `<circle cx="22.5" cy="8.5" r="2.6"/>` +
      `<path d="M22.5 11 c-5.6 2.2 -8.8 7.2 -8.8 12.4 c0 4.6 3.4 8 8.8 9.6 c5.4 -1.6 8.8 -5 8.8 -9.6 c0 -5.2 -3.2 -10.2 -8.8 -12.4 z"/>` +
      `<rect x="21.4" y="15.5" width="2.2" height="9" rx="1.1" fill="${p.accent}"/>` +
      `<rect x="18" y="18.9" width="9" height="2.2" rx="1.1" fill="${p.accent}"/>` +
      base(p),
  );

const queen = (p: Palette): string =>
  wrap(
    p,
    `<path d="M8 11 l4 19 h21 l4 -19 l-7.5 8 l-4 -10 l-3.5 11 l-3.5 -11 l-4 10 z"/>` +
      `<circle cx="8" cy="9.5" r="2.4"/>` +
      `<circle cx="22.5" cy="6.6" r="2.6"/>` +
      `<circle cx="37" cy="9.5" r="2.4"/>` +
      `<rect x="11.5" y="30" width="22" height="3.6" rx="1.8"/>` +
      base(p),
  );

const king = (p: Palette): string =>
  wrap(
    p,
    `<rect x="20.9" y="3.5" width="3.2" height="9" rx="1.2"/>` +
      `<rect x="17.5" y="6.3" width="10" height="3.2" rx="1.2"/>` +
      `<path d="M22.5 12.5 c-2 3 -5 4.4 -8.4 5.6 c-3 1.1 -4.1 4 -4.1 6.6 c0 3.6 3 6.3 6 7.8 h13 c3 -1.5 6 -4.2 6 -7.8 c0 -2.6 -1.1 -5.5 -4.1 -6.6 c-3.4 -1.2 -6.4 -2.6 -8.4 -5.6 z"/>` +
      base(p),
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

export const modernPieceSet: PieceSet = {
  id: 'modern',
  name: 'Modern',
  viewBox: '0 0 45 45',
  pieces: build(),
};
