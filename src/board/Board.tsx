import { useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { coordsToSquare, squareColor, squareToCoords } from '@/lib/squares';
import type { Square } from '@/game/types';
import { getPieceSet } from '@/themes';
import { useGame } from '@/store/gameStore';
import { useBoard } from '@/store/boardStore';
import { useSettings } from '@/store/settingsStore';
import { Piece } from './Piece';
import { PromotionDialog } from './PromotionDialog';
import { usePieceTracking } from './usePieceTracking';
import { arrowGeometry, squareAtPoint } from './geometry';
import { ARROW } from './arrowStyle';

interface DragState {
  from: Square;
  pieceId: string;
  pointerId: number;
  /** Translation in px for the dragged piece. */
  tx: number;
  ty: number;
  x0: number;
  y0: number;
  moved: boolean;
  isPremove: boolean;
}

interface RightDrag {
  active: boolean;
  from: Square | null;
}

const MOVE_THRESHOLD = 6;

function isPromotionMove(color: 'w' | 'b', to: Square): boolean {
  return (color === 'w' && to[1] === '8') || (color === 'b' && to[1] === '1');
}

export function Board() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const rightDrag = useRef<RightDrag>({ active: false, from: null });

  // Game state.
  const placements = useGame((s) => s.placements);
  const fen = useGame((s) => s.fen);
  const turn = useGame((s) => s.turn);
  const lastMove = useGame((s) => s.lastMove);
  const checkSquare = useGame((s) => s.checkSquare);
  const status = useGame((s) => s.status);
  const orientation = useGame((s) => s.orientation);
  const premove = useGame((s) => s.premove);
  const game = useGame((s) => s.game);
  const playMove = useGame((s) => s.playMove);
  const setPremove = useGame((s) => s.setPremove);
  const clearPremove = useGame((s) => s.clearPremove);

  // Board UI state.
  const selected = useBoard((s) => s.selected);
  const legalTargets = useBoard((s) => s.legalTargets);
  const arrows = useBoard((s) => s.arrows);
  const analysisArrows = useBoard((s) => s.analysisArrows);
  const highlights = useBoard((s) => s.highlights);
  const select = useBoard((s) => s.select);
  const clearSelection = useBoard((s) => s.clearSelection);
  const toggleArrow = useBoard((s) => s.toggleArrow);
  const toggleHighlight = useBoard((s) => s.toggleHighlight);
  const clearAnnotations = useBoard((s) => s.clearAnnotations);
  const setPromotion = useBoard((s) => s.setPromotion);

  // Settings.
  const showCoordinates = useSettings((s) => s.showCoordinates);
  const showLegalMoves = useSettings((s) => s.showLegalMoves);
  const animations = useSettings((s) => s.animations);
  const pieceSetId = useSettings((s) => s.pieceSetId);
  const pieceSet = getPieceSet(pieceSetId);

  const tracked = usePieceTracking(placements, lastMove, fen);
  const idBySquare = useMemo(() => {
    const m = new Map<Square, string>();
    for (const t of tracked) m.set(t.square, t.id);
    return m;
  }, [tracked]);

  const occupied = useMemo(() => new Set(placements.map((p) => p.square)), [placements]);

  // 64 rendered cells with their true square + color.
  const cells = useMemo(() => {
    const out: { square: Square; col: number; row: number; color: 'light' | 'dark' }[] = [];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const square = coordsToSquare(col, row, orientation);
        out.push({ square, col, row, color: squareColor(square) });
      }
    }
    return out;
  }, [orientation]);

  const capturePointer = (id: number) => {
    try {
      wrapRef.current?.setPointerCapture(id);
    } catch {
      // Synthetic or already-released pointers can throw; ignore.
    }
  };
  const releasePointer = (id: number) => {
    try {
      wrapRef.current?.releasePointerCapture(id);
    } catch {
      // Ignore.
    }
  };

  const attemptMove = (from: Square, to: Square) => {
    const piece = game.pieceAt(from);
    if (piece && piece.type === 'p' && isPromotionMove(piece.color, to)) {
      setPromotion({ from, to, color: piece.color });
      return;
    }
    playMove({ from, to });
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sq = squareAtPoint(rect, e.clientX, e.clientY, orientation);

    // Right button → arrow / highlight gesture.
    if (e.button === 2) {
      rightDrag.current = { active: true, from: sq };
      return;
    }
    if (e.button !== 0) return;

    // Left button clears annotations and starts move/select.
    clearAnnotations();
    if (!sq) {
      clearSelection();
      if (premove) clearPremove();
      return;
    }

    // Complete a click-to-move if a target was selected.
    if (selected && legalTargets.includes(sq)) {
      attemptMove(selected, sq);
      clearSelection();
      return;
    }

    const piece = game.pieceAt(sq);
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const half = rect.width / 16;

    if (piece && !status.over && piece.color === turn) {
      const targets = game.legalMoves(sq).map((m) => m.to);
      select(sq, targets);
      capturePointer(e.pointerId);
      setDrag({
        from: sq,
        pieceId: idBySquare.get(sq) ?? '',
        pointerId: e.pointerId,
        tx: x - half,
        ty: y - half,
        x0: e.clientX,
        y0: e.clientY,
        moved: false,
        isPremove: false,
      });
      return;
    }

    if (piece && !status.over && piece.color !== turn) {
      // Pre-move source (side not to move).
      clearSelection();
      capturePointer(e.pointerId);
      setDrag({
        from: sq,
        pieceId: idBySquare.get(sq) ?? '',
        pointerId: e.pointerId,
        tx: x - half,
        ty: y - half,
        x0: e.clientX,
        y0: e.clientY,
        moved: false,
        isPremove: true,
      });
      return;
    }

    clearSelection();
    if (premove) clearPremove();
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const half = rect.width / 16;
    const moved =
      drag.moved || Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > MOVE_THRESHOLD;
    setDrag({ ...drag, tx: e.clientX - rect.left - half, ty: e.clientY - rect.top - half, moved });
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    const rect = wrapRef.current?.getBoundingClientRect();

    // Resolve a right-drag arrow/highlight gesture.
    if (e.button === 2 && rightDrag.current.active) {
      const start = rightDrag.current.from;
      rightDrag.current = { active: false, from: null };
      const end = rect ? squareAtPoint(rect, e.clientX, e.clientY, orientation) : null;
      if (start && end) {
        if (start === end) toggleHighlight(end);
        else toggleArrow(start, end);
      }
      return;
    }

    if (!drag || e.pointerId !== drag.pointerId) return;
    releasePointer(drag.pointerId);
    const dropSq = rect ? squareAtPoint(rect, e.clientX, e.clientY, orientation) : null;
    const d = drag;
    setDrag(null);

    if (!d.moved) return; // A click: selection is retained for click-to-move.

    if (dropSq && dropSq !== d.from) {
      if (d.isPremove) {
        const piece = game.pieceAt(d.from);
        const promo = piece && piece.type === 'p' && isPromotionMove(piece.color, dropSq);
        setPremove({ from: d.from, to: dropSq, ...(promo ? { promotion: 'q' as const } : {}) });
        clearSelection();
        return;
      }
      const legal = game.legalMoves(d.from).some((m) => m.to === dropSq);
      if (legal) attemptMove(d.from, dropSq);
      clearSelection();
    }
    // Dropped on origin or outside → snap back; selection retained.
  };

  const onPointerCancel = () => {
    if (drag) {
      releasePointer(drag.pointerId);
      setDrag(null);
    }
    rightDrag.current = { active: false, from: null };
  };

  // ---- Render helpers ------------------------------------------------------

  const restingStyle = (square: Square): CSSProperties => {
    const { col, row } = squareToCoords(square, orientation);
    return {
      transform: `translate(${col * 100}%, ${row * 100}%)`,
      transition: animations ? 'transform 150ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
    };
  };

  const lastMoveSquares = lastMove ? [lastMove.from, lastMove.to] : [];

  return (
    <div className="board-frame">
      <div
        ref={wrapRef}
        className="board-wrap no-select"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg className="board-bg" viewBox="0 0 8 8" preserveAspectRatio="xMidYMid meet">
          <defs>
            <radialGradient id="checkGlow">
              <stop offset="0%" style={{ stopColor: 'var(--board-check)', stopOpacity: 0.95 }} />
              <stop offset="50%" style={{ stopColor: 'var(--board-check)', stopOpacity: 0.7 }} />
              <stop offset="100%" style={{ stopColor: 'var(--board-check)', stopOpacity: 0 }} />
            </radialGradient>
          </defs>

          {/* Squares */}
          {cells.map((c) => (
            <rect
              key={c.square}
              x={c.col}
              y={c.row}
              width={1}
              height={1}
              className={c.color === 'light' ? 'sq-light' : 'sq-dark'}
            />
          ))}

          {/* Last move */}
          {lastMoveSquares.map((sq) => {
            const { col, row } = squareToCoords(sq, orientation);
            return (
              <rect key={`lm-${sq}`} x={col} y={row} width={1} height={1} className="ov-lastmove" />
            );
          })}

          {/* Pre-move */}
          {premove &&
            [premove.from, premove.to].map((sq) => {
              const { col, row } = squareToCoords(sq, orientation);
              return (
                <rect
                  key={`pm-${sq}`}
                  x={col}
                  y={row}
                  width={1}
                  height={1}
                  className="ov-premove"
                />
              );
            })}

          {/* Right-click square highlights */}
          {highlights.map((sq) => {
            const { col, row } = squareToCoords(sq, orientation);
            return (
              <rect
                key={`hl-${sq}`}
                x={col}
                y={row}
                width={1}
                height={1}
                className="ov-highlight"
              />
            );
          })}

          {/* Selected source */}
          {selected &&
            (() => {
              const { col, row } = squareToCoords(selected, orientation);
              return <rect x={col} y={row} width={1} height={1} className="ov-selected" />;
            })()}

          {/* Check glow */}
          {checkSquare &&
            (() => {
              const { col, row } = squareToCoords(checkSquare, orientation);
              return (
                <rect
                  x={col}
                  y={row}
                  width={1}
                  height={1}
                  fill="url(#checkGlow)"
                  className="ov-check"
                />
              );
            })()}

          {/* Legal-move indicators */}
          {showLegalMoves &&
            legalTargets.map((sq) => {
              const { col, row } = squareToCoords(sq, orientation);
              const isCapture = occupied.has(sq);
              return isCapture ? (
                <circle
                  key={`lt-${sq}`}
                  cx={col + 0.5}
                  cy={row + 0.5}
                  r={0.45}
                  className="ov-legal-capture"
                />
              ) : (
                <circle
                  key={`lt-${sq}`}
                  cx={col + 0.5}
                  cy={row + 0.5}
                  r={0.16}
                  className="ov-legal-dot"
                />
              );
            })}

          {/* Coordinates */}
          {showCoordinates &&
            cells.map((c) => {
              const nodes = [];
              if (c.row === 7) {
                nodes.push(
                  <text
                    key={`f-${c.square}`}
                    x={c.col + 0.94}
                    y={7.94}
                    textAnchor="end"
                    className={c.color === 'light' ? 'coord-on-light' : 'coord-on-dark'}
                  >
                    {c.square[0]}
                  </text>,
                );
              }
              if (c.col === 0) {
                nodes.push(
                  <text
                    key={`r-${c.square}`}
                    x={0.06}
                    y={c.row + 0.3}
                    className={c.color === 'light' ? 'coord-on-light' : 'coord-on-dark'}
                  >
                    {c.square[1]}
                  </text>,
                );
              }
              return nodes;
            })}
        </svg>

        <div className="board-texture" />

        {/* Pieces */}
        <div className="pieces-layer">
          {tracked.map((t) => {
            const isDragging = drag?.pieceId === t.id && drag.moved;
            const style: CSSProperties = isDragging
              ? {
                  transform: `translate(${drag.tx}px, ${drag.ty}px) scale(1.06)`,
                  transition: 'none',
                  zIndex: 30,
                }
              : restingStyle(t.square);
            return (
              <Piece
                key={t.id}
                glyph={pieceSet.pieces[t.key]}
                viewBox={pieceSet.viewBox}
                style={style}
                dragging={isDragging}
              />
            );
          })}
        </div>

        {/* Arrows render above the pieces. */}
        <svg className="board-arrows" viewBox="0 0 8 8" preserveAspectRatio="xMidYMid meet">
          {/* Engine analysis arrows (thickness scaled by visit share). */}
          {analysisArrows.map((a) => {
            const g = arrowGeometry(a.from, a.to, orientation);
            const w = ARROW.mctsWidthBase + a.weight * ARROW.mctsWidthScale;
            return (
              <g key={`an-${a.from}-${a.to}`} className="ov-analysis">
                <line
                  x1={g.x1}
                  y1={g.y1}
                  x2={g.x2}
                  y2={g.y2}
                  strokeWidth={w}
                  opacity={ARROW.opacity}
                />
                <polygon
                  points={g.head}
                  opacity={ARROW.mctsHeadOpacityBase + a.weight * ARROW.mctsHeadOpacityScale}
                />
              </g>
            );
          })}
          {/* Right-click user arrows. */}
          {arrows.map((a) => {
            const g = arrowGeometry(a.from, a.to, orientation);
            return (
              <g key={`ar-${a.from}-${a.to}`} className="ov-arrow">
                <line
                  x1={g.x1}
                  y1={g.y1}
                  x2={g.x2}
                  y2={g.y2}
                  strokeWidth={ARROW.width}
                  opacity={ARROW.opacity}
                />
                <polygon points={g.head} opacity={ARROW.opacity} />
              </g>
            );
          })}
        </svg>

        <PromotionDialog />
      </div>
    </div>
  );
}
