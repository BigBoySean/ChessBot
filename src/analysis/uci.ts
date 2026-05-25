/**
 * Pure UCI text parsing — the testable core of the Stockfish bridge. The worker
 * feeds raw engine lines through these; nothing here touches a Worker or WASM, so
 * it unit-tests without a browser. Scores are kept from the **side-to-move's**
 * perspective (UCI's native convention: positive = side to move is better).
 */

/** A normalized evaluation: centipawns (side-to-move POV) + preserved mate distance. */
export interface EngineEval {
  /** Centipawns from the side-to-move's perspective. Mates map to large finite
   *  values so callers can compare/clamp without special-casing. */
  cp: number;
  /** Moves to mate (signed; + = side to move mates), or null when not a mate. */
  mate: number | null;
}

export interface ParsedInfo {
  depth: number;
  multipv: number;
  eval: EngineEval;
  nodes: number;
  pv: string[];
}

/** Centipawn sentinel for a mate; closer mates score higher (10000 - plies). */
export const MATE_CP = 10000;

/** Plies for "mate in N moves" (UCI counts moves): N=1 → 1 ply, N=2 → 3 plies. */
export function pliesToMate(movesToMate: number): number {
  return 2 * Math.abs(movesToMate) - 1;
}

/** Build a normalized eval from a UCI score token. */
export function toEngineEval(kind: 'cp' | 'mate', value: number): EngineEval {
  if (kind === 'mate') {
    const cp = Math.sign(value) * (MATE_CP - pliesToMate(value));
    return { cp, mate: value };
  }
  return { cp: value, mate: null };
}

const intToken = (tokens: string[], key: string): number | null => {
  const i = tokens.indexOf(key);
  if (i < 0 || i + 1 >= tokens.length) return null;
  const n = Number(tokens[i + 1]);
  return Number.isFinite(n) ? n : null;
};

/**
 * Parse a UCI `info` line. Returns null for lines without a score+pv (e.g. the
 * periodic `info depth 1 ... currmove` lines or `info string ...`).
 */
export function parseInfoLine(line: string): ParsedInfo | null {
  if (!line.startsWith('info ')) return null;
  const tokens = line.split(/\s+/);
  const scoreIdx = tokens.indexOf('score');
  const pvIdx = tokens.indexOf('pv');
  if (scoreIdx < 0 || pvIdx < 0) return null;

  const kind = tokens[scoreIdx + 1];
  const value = Number(tokens[scoreIdx + 2]);
  if ((kind !== 'cp' && kind !== 'mate') || !Number.isFinite(value)) return null;

  const pv = tokens.slice(pvIdx + 1).filter(Boolean);
  if (pv.length === 0) return null;

  return {
    depth: intToken(tokens, 'depth') ?? 0,
    multipv: intToken(tokens, 'multipv') ?? 1,
    eval: toEngineEval(kind, value),
    nodes: intToken(tokens, 'nodes') ?? 0,
    pv,
  };
}

/** Parse a `bestmove` line; returns the UCI move, or null for `bestmove (none)`. */
export function parseBestmove(line: string): string | null {
  if (!line.startsWith('bestmove')) return null;
  const move = line.split(/\s+/)[1];
  return !move || move === '(none)' ? null : move;
}

/** Flip an eval to the opposite side's perspective (used to compare before/after). */
export function negateEval(e: EngineEval): EngineEval {
  return { cp: -e.cp, mate: e.mate === null ? null : -e.mate };
}
