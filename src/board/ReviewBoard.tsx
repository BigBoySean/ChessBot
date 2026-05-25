import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { Chess } from 'chess.js';
import { coordsToSquare, squareColor, squareToCoords } from '@/lib/squares';
import type { Orientation } from '@/lib/squares';
import type { MoveInfo, PlacedPiece, Square } from '@/game/types';
import { getPieceSet } from '@/themes';
import { useSettings } from '@/store/settingsStore';
import { arrowGeometry } from './geometry';
import { ARROW } from './arrowStyle';
import { Piece } from './Piece';
import { usePieceTracking } from './usePieceTracking';

/** A move drawn on the review board (best / played alternative). */
export interface ReviewArrow {
  from: Square;
  to: Square;
  kind: 'best' | 'played';
}

interface ReviewBoardProps {
  fen: string;
  orientation: Orientation;
  arrows?: ReviewArrow[];
  /** The move that produced this position; enables the slide animation. */
  lastMove?: MoveInfo | null;
}

function placementsOf(fen: string): PlacedPiece[] {
  const out: PlacedPiece[] = [];
  try {
    for (const row of new Chess(fen).board()) {
      for (const cell of row) {
        if (cell) out.push({ square: cell.square, type: cell.type, color: cell.color });
      }
    }
  } catch {
    /* invalid fen — render empty */
  }
  return out;
}

/**
 * Read-only board for game review: renders a position from a FEN with best/played
 * arrows. Reuses the same SVG/Piece primitives and CSS as the interactive Board
 * but has no game-store coupling or interaction, so it never disturbs live play.
 */
export function ReviewBoard({ fen, orientation, arrows = [], lastMove = null }: ReviewBoardProps) {
  const showCoordinates = useSettings((s) => s.showCoordinates);
  const pieceSetId = useSettings((s) => s.pieceSetId);
  const animations = useSettings((s) => s.animations);
  const pieceSet = getPieceSet(pieceSetId);

  const placements = useMemo(() => placementsOf(fen), [fen]);
  const tracked = usePieceTracking(placements, lastMove, fen);

  const cells = useMemo(() => {
    const out: { square: Square; color: 'light' | 'dark' }[] = [];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const square = coordsToSquare(col, row, orientation);
        out.push({ square, color: squareColor(square) });
      }
    }
    return out;
  }, [orientation]);

  const restingStyle = (square: Square): CSSProperties => {
    const { col, row } = squareToCoords(square, orientation);
    return {
      transform: `translate(${col * 100}%, ${row * 100}%)`,
      transition: animations ? 'transform 350ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
    };
  };

  return (
    <div className="board-frame">
      <div className="board-wrap no-select">
        <svg className="board-bg" viewBox="0 0 8 8" preserveAspectRatio="xMidYMid meet">
          {cells.map((c) => {
            const { col, row } = squareToCoords(c.square, orientation);
            return (
              <rect
                key={c.square}
                x={col}
                y={row}
                width={1}
                height={1}
                className={c.color === 'light' ? 'sq-light' : 'sq-dark'}
              />
            );
          })}
          {showCoordinates &&
            cells
              .filter((c) => squareToCoords(c.square, orientation).col === 0)
              .map((c) => {
                const { row } = squareToCoords(c.square, orientation);
                return (
                  <text
                    key={`r-${c.square}`}
                    x={0.06}
                    y={row + 0.28}
                    className={c.color === 'light' ? 'coord-on-light' : 'coord-on-dark'}
                  >
                    {c.square[1]}
                  </text>
                );
              })}
          {showCoordinates &&
            cells
              .filter((c) => squareToCoords(c.square, orientation).row === 7)
              .map((c) => {
                const { col } = squareToCoords(c.square, orientation);
                return (
                  <text
                    key={`f-${c.square}`}
                    x={col + 0.94}
                    y={7.94}
                    textAnchor="end"
                    className={c.color === 'light' ? 'coord-on-light' : 'coord-on-dark'}
                  >
                    {c.square[0]}
                  </text>
                );
              })}
        </svg>
        <div className="board-texture" />

        <div className="pieces-layer">
          {tracked.map((t) => (
            <Piece
              key={t.id}
              glyph={pieceSet.pieces[t.key]}
              viewBox={pieceSet.viewBox}
              style={restingStyle(t.square)}
            />
          ))}
        </div>

        <svg className="board-arrows" viewBox="0 0 8 8" preserveAspectRatio="xMidYMid meet">
          {arrows.map((a) => {
            const g = arrowGeometry(a.from, a.to, orientation);
            const opacity =
              a.kind === 'played' ? ARROW.opacity * ARROW.playedOpacityFactor : ARROW.opacity;
            return (
              <g
                key={`${a.kind}-${a.from}-${a.to}`}
                className={`ov-review-arrow ov-review-${a.kind}`}
              >
                <line
                  x1={g.x1}
                  y1={g.y1}
                  x2={g.x2}
                  y2={g.y2}
                  strokeWidth={ARROW.width}
                  opacity={opacity}
                />
                <polygon points={g.head} opacity={opacity} />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
