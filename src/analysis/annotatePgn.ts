import { Chess } from 'chess.js';
import type { MoveAnnotation, MoveClassification } from './types';

/**
 * Export a reviewed game as an annotated PGN: standard NAG glyphs for the notable
 * mistakes plus a comment with the engine's better move (including a `[%cal ...]`
 * arrow that lichess renders). Round-trips through any PGN reader.
 */
const NAG: Partial<Record<MoveClassification, string>> = {
  blunder: '$4', // ??
  mistake: '$2', // ?
  inaccuracy: '$6', // ?!
  missed_mate: '$4',
};

const FLAGGED = new Set<MoveClassification>(['blunder', 'mistake', 'inaccuracy', 'missed_mate']);

export function toAnnotatedPgn(
  moves: MoveAnnotation[],
  opts: { headers?: Record<string, string> } = {},
): string {
  const chess = new Chess();
  const parts: string[] = [];
  let prevComment = false;

  for (const m of moves) {
    const no = Math.floor(m.ply / 2) + 1;
    if (m.color === 'w') parts.push(`${no}.`);
    else if (parts.length === 0 || prevComment) parts.push(`${no}...`);

    const nag = NAG[m.classification];
    parts.push(nag ? `${m.san} ${nag}` : m.san);
    prevComment = false;

    if (FLAGGED.has(m.classification) && m.bestSan && m.bestMove && m.bestMove !== m.uci) {
      parts.push(`{ best: ${m.bestSan} [%cal G${m.bestMove.slice(0, 4)}] }`);
      prevComment = true;
    }

    try {
      chess.move(m.san);
    } catch {
      /* keep going — annotation shouldn't fail on a quirky SAN */
    }
  }

  let result = '*';
  if (chess.isCheckmate()) result = chess.turn() === 'w' ? '0-1' : '1-0';
  else if (chess.isDraw()) result = '1/2-1/2';
  parts.push(result);

  const headers = { Annotator: 'ChessBot', ...(opts.headers ?? {}) };
  const head = Object.entries(headers)
    .map(([k, v]) => `[${k} "${v}"]`)
    .join('\n');

  return `${head}\n\n${parts.join(' ')}\n`;
}
