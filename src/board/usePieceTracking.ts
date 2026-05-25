import { useState } from 'react';
import type { MoveInfo, PlacedPiece, Square } from '@/game/types';
import type { PieceKey } from '@/themes';

export interface TrackedPiece {
  id: string;
  square: Square;
  type: PlacedPiece['type'];
  color: PlacedPiece['color'];
  key: PieceKey;
}

interface Snapshot {
  fen: string;
  bySquare: Map<Square, TrackedPiece>;
  list: TrackedPiece[];
  nextId: number;
}

/** Pure reconciliation of piece identities from the previous snapshot. */
function reconcile(
  prev: Snapshot,
  placements: PlacedPiece[],
  lastMove: MoveInfo | null,
  fen: string,
): Snapshot {
  let counter = prev.nextId;
  const newId = () => `p${counter++}`;

  const result = new Map<Square, TrackedPiece>();
  const used = new Set<string>();
  const bySquareNew = new Map<Square, PlacedPiece>();
  for (const p of placements) bySquareNew.set(p.square, p);

  const place = (sq: Square, p: PlacedPiece, id: string) => {
    result.set(sq, {
      id,
      square: sq,
      type: p.type,
      color: p.color,
      key: `${p.color}${p.type}` as PieceKey,
    });
    used.add(id);
  };

  // Step A: the moved piece (and castling rook) inherit their previous ids.
  if (lastMove) {
    const fromTracked = prev.bySquare.get(lastMove.from);
    const movedPiece = bySquareNew.get(lastMove.to);
    if (fromTracked && movedPiece && !used.has(fromTracked.id)) {
      place(lastMove.to, movedPiece, fromTracked.id);
    }
    if (lastMove.flags.includes('k') || lastMove.flags.includes('q')) {
      const rank = lastMove.color === 'w' ? '1' : '8';
      const [rookFrom, rookTo]: [Square, Square] = lastMove.flags.includes('k')
        ? [`h${rank}` as Square, `f${rank}` as Square]
        : [`a${rank}` as Square, `d${rank}` as Square];
      const rt = prev.bySquare.get(rookFrom);
      const rp = bySquareNew.get(rookTo);
      if (rt && rp && !used.has(rt.id)) place(rookTo, rp, rt.id);
    }
  }

  // Step B: stationary pieces keep their id; everything else is new.
  for (const p of placements) {
    if (result.has(p.square)) continue;
    const prevT = prev.bySquare.get(p.square);
    const key = `${p.color}${p.type}` as PieceKey;
    if (prevT && prevT.key === key && !used.has(prevT.id)) {
      place(p.square, p, prevT.id);
    } else {
      place(p.square, p, newId());
    }
  }

  return { fen, bySquare: result, list: Array.from(result.values()), nextId: counter };
}

/**
 * Assign each piece a stable id that follows it across positions so the board can
 * animate moves (slide), castles, promotions and captures correctly. Forward
 * single-ply moves animate; large jumps / take-backs reassign by square (no slide),
 * which is an acceptable simplification.
 *
 * Implemented via the "adjust state during render" pattern: when the position
 * changes we derive the next snapshot from the previous one and store it.
 */
export function usePieceTracking(
  placements: PlacedPiece[],
  lastMove: MoveInfo | null,
  fen: string,
): TrackedPiece[] {
  const [snap, setSnap] = useState<Snapshot>(() => ({
    fen: '',
    bySquare: new Map(),
    list: [],
    nextId: 0,
  }));

  if (snap.fen !== fen) {
    const next = reconcile(snap, placements, lastMove, fen);
    setSnap(next);
    return next.list;
  }
  return snap.list;
}
