import type { PieceSet, PieceSetId, Theme, ThemeId } from './types';
import { classicWood } from './boards/classic-wood';
import { midnight } from './boards/midnight';
import { tournamentGreen } from './boards/tournament-green';
import { standardPieceSet } from './pieces/standard';
import { modernPieceSet } from './pieces/modern';

/**
 * Central theme registry. To add a board theme or piece set, author its file and
 * add it to the arrays below — nothing else in the app needs to change, and the
 * board component never imports a theme directly.
 */
export const THEMES: readonly Theme[] = [tournamentGreen, classicWood, midnight];
export const PIECE_SETS: readonly PieceSet[] = [standardPieceSet, modernPieceSet];

export const DEFAULT_THEME_ID: ThemeId = tournamentGreen.id;
export const DEFAULT_PIECE_SET_ID: PieceSetId = standardPieceSet.id;

const themeById = new Map(THEMES.map((t) => [t.id, t]));
const pieceSetById = new Map(PIECE_SETS.map((s) => [s.id, s]));

export function getTheme(id: ThemeId): Theme {
  return themeById.get(id) ?? themeById.get(DEFAULT_THEME_ID)!;
}

export function getPieceSet(id: PieceSetId): PieceSet {
  return pieceSetById.get(id) ?? pieceSetById.get(DEFAULT_PIECE_SET_ID)!;
}

/**
 * Write the active theme's board colors to CSS variables on the root element.
 * Every themeable color flows through these variables; the board reads them only.
 */
export function applyThemeColors(theme: Theme, root: HTMLElement = document.documentElement): void {
  const c = theme.boardColors;
  const vars: Record<string, string> = {
    '--board-light': c.light,
    '--board-dark': c.dark,
    '--board-highlight': c.highlight,
    '--board-last-move': c.lastMove,
    '--board-check': c.check,
    '--board-legal': c.legalMove,
    '--board-coord-on-light': c.coordOnLight,
    '--board-coord-on-dark': c.coordOnDark,
    '--board-arrow': c.arrow,
    '--board-texture': theme.boardTexture ?? 'none',
  };
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}
