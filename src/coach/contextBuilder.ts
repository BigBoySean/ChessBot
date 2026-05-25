import { Chess } from 'chess.js';
import type { ReviewResult } from '@/analysis';
import { detectMotifs, detectHangingPieces } from './tactics';
import { allPieces, colorName, PIECE_NAME } from './tactics/util';
import { detectOpeningWith, type EcoMap, type Opening } from './openings/detectOpening';
import type { ChessContext } from './types';

export interface BuildContextOpts {
  humanColor: 'white' | 'black';
  /** ECO map for opening detection; omit/null to skip openings. */
  eco?: EcoMap | null;
  gameResult?: ChessContext['gameResult'];
}

/**
 * Assemble the grounded {@link ChessContext} for one ply of a reviewed game,
 * purely from the cached {@link ReviewResult} (its SAN move list lets us replay
 * exact positions) plus the tactical detectors and the ECO map. No engine call,
 * no LLM — this is the deterministic substrate the coach narrates. Fast (<50ms).
 */
export function buildChessContext(
  review: ReviewResult,
  ply: number,
  opts: BuildContextOpts,
): ChessContext {
  const moveIndex = ply - 1;
  const ann = review.moves[moveIndex];

  // Replay to the position before the move at `ply`.
  const chess = new Chess();
  for (let i = 0; i < moveIndex; i++) chess.move(review.moves[i]!.san);
  const fenBefore = chess.fen();
  let fenAfter = fenBefore;
  if (ann) {
    chess.move(ann.san);
    fenAfter = chess.fen();
  }

  const after = new Chess(fenAfter);
  const sideToMove = after.turn() === 'w' ? 'white' : 'black';
  const pieces = allPieces(after).map((p) => ({
    square: p.square,
    piece: PIECE_NAME[p.type],
    color: colorName(p.color),
  }));

  const opening: Opening | null = opts.eco
    ? detectOpeningWith(
        opts.eco,
        review.moves.slice(0, ply).map((m) => m.san),
      )
    : null;

  const evalBefore = ann
    ? { cp: ann.evalBefore.cp, mate: ann.evalBefore.mate, pv: ann.bestLine }
    : { cp: 0, mate: null, pv: [] };
  const evalAfter = ann
    ? { cp: ann.evalAfter.cp, mate: ann.evalAfter.mate, pv: [] }
    : { cp: 0, mate: null, pv: [] };

  const bestMove =
    ann && ann.bestMove && ann.bestMove !== ann.uci
      ? {
          san: ann.bestSan ?? ann.bestMove,
          uci: ann.bestMove,
          line: ann.bestLine,
          eval: { cp: ann.evalBefore.cp, mate: ann.evalBefore.mate },
        }
      : null;

  return {
    fenBefore,
    fenAfter,
    moveSan: ann?.san ?? '',
    moveUci: ann?.uci ?? '',
    evalBefore,
    evalAfter,
    cpLoss: ann?.cpLoss ?? 0,
    classification: ann?.classification ?? 'book',
    bestMove,
    alternateMoves: [], // review uses MultiPV 1; no alternates stored
    pieces,
    sideToMove,
    motifsBefore: detectMotifs(fenBefore),
    motifsAfter: detectMotifs(fenAfter),
    hangingAfter: detectHangingPieces(after),
    opening,
    ply,
    totalPlies: review.moves.length,
    gameResult: opts.gameResult ?? null,
    humanColor: opts.humanColor,
    isHumanMove: ann ? colorName(ann.color) === opts.humanColor : false,
  };
}
