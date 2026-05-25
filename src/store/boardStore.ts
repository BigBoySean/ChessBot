import { create } from 'zustand';
import type { Color, Square } from '@/game/types';

export interface Arrow {
  from: Square;
  to: Square;
}

export interface WeightedArrow {
  from: Square;
  to: Square;
  /** 0..1, scales arrow thickness (e.g. visit share). */
  weight: number;
}

export interface PendingPromotion {
  from: Square;
  to: Square;
  color: Color;
}

interface BoardStore {
  /** Currently selected source square (click-to-move), or null. */
  selected: Square | null;
  /** Legal destination squares from the selected square. */
  legalTargets: Square[];
  /** Lichess-style right-drag arrows, persisted until cleared. */
  arrows: Arrow[];
  /** Right-click square highlights, persisted until cleared. */
  highlights: Square[];
  /** A pending promotion awaiting the user's piece choice. */
  promotion: PendingPromotion | null;
  /** Engine analysis arrows (MCTS top moves), thickness scaled by weight. */
  analysisArrows: WeightedArrow[];

  select: (square: Square, targets: Square[]) => void;
  clearSelection: () => void;
  toggleArrow: (from: Square, to: Square) => void;
  toggleHighlight: (square: Square) => void;
  clearAnnotations: () => void;
  setPromotion: (p: PendingPromotion | null) => void;
  setAnalysisArrows: (arrows: WeightedArrow[]) => void;
  reset: () => void;
}

export const useBoard = create<BoardStore>()((set) => ({
  selected: null,
  legalTargets: [],
  arrows: [],
  highlights: [],
  promotion: null,
  analysisArrows: [],

  select: (square, targets) => set({ selected: square, legalTargets: targets }),
  clearSelection: () => set({ selected: null, legalTargets: [] }),

  toggleArrow: (from, to) =>
    set((s) => {
      const exists = s.arrows.some((a) => a.from === from && a.to === to);
      return {
        arrows: exists
          ? s.arrows.filter((a) => !(a.from === from && a.to === to))
          : [...s.arrows, { from, to }],
      };
    }),

  toggleHighlight: (square) =>
    set((s) => ({
      highlights: s.highlights.includes(square)
        ? s.highlights.filter((h) => h !== square)
        : [...s.highlights, square],
    })),

  clearAnnotations: () => set({ arrows: [], highlights: [], analysisArrows: [] }),
  setPromotion: (p) => set({ promotion: p }),
  setAnalysisArrows: (analysisArrows) => set({ analysisArrows }),
  reset: () =>
    set({
      selected: null,
      legalTargets: [],
      arrows: [],
      highlights: [],
      promotion: null,
      analysisArrows: [],
    }),
}));
