import type { Color, PieceSymbol } from 'chess.js';

/** A piece identity key, e.g. 'wk' (white king) or 'bp' (black pawn). */
export type PieceKey = `${Color}${PieceSymbol}`;

/** Every colors that the board reads through CSS variables. */
export interface BoardColors {
  /** Light squares. */
  light: string;
  /** Dark squares. */
  dark: string;
  /** Selected square / click-to-move source highlight. */
  highlight: string;
  /** Last move from/to squares. */
  lastMove: string;
  /** King-in-check square. */
  check: string;
  /** Legal-move target indicators. */
  legalMove: string;
  /** Coordinate label color when drawn over a light square. */
  coordOnLight: string;
  /** Coordinate label color when drawn over a dark square. */
  coordOnDark: string;
  /** Right-click arrow color. */
  arrow: string;
}

export type PieceSetId = string;
export type ThemeId = string;

/**
 * A board theme. Adding a new theme is a single-file change: author the object,
 * register it in the registry. The board component never references a theme by id.
 */
export interface Theme {
  id: ThemeId;
  name: string;
  boardColors: BoardColors;
  pieceSet: PieceSetId;
  /** Optional CSS background value layered under the squares (e.g. a gradient). */
  boardTexture?: string;
}

/**
 * A piece set: 12 glyphs (6 piece types x 2 colors), authored as inner SVG markup
 * in a shared coordinate space (`viewBox`). The board renders each glyph inside an
 * <svg viewBox=...> sized to a square, so designs are resolution-independent.
 */
export interface PieceSet {
  id: PieceSetId;
  name: string;
  /** The viewBox the glyph markup is authored in, e.g. '0 0 45 45'. */
  viewBox: string;
  /** Inner SVG markup for each of the 12 pieces. */
  pieces: Record<PieceKey, string>;
}
