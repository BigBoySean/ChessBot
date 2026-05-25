import { Chess } from 'chess.js';
import type { GameSample } from './personalizer';

/**
 * Extract the human's decisions from a finished game's PGN: for every ply the
 * human was to move, the position before the move and the move they chose (UCI).
 * These are the training pairs for the player model and the positions re-analyzed
 * for blunders. chess.js verbose history gives us `before` (FEN) and `lan` (UCI)
 * per move, so no manual replay is needed.
 */
export function humanSamplesFromPgn(pgn: string, humanColor: 'w' | 'b'): GameSample[] {
  const chess = new Chess();
  chess.loadPgn(pgn);
  return chess
    .history({ verbose: true })
    .filter((m) => m.color === humanColor)
    .map((m) => ({ fen: m.before, uciMove: m.lan }));
}
