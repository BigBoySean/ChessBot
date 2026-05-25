import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_PIECE_SET_ID, DEFAULT_THEME_ID } from '@/themes';
import type { PieceSetId, ThemeId } from '@/themes';

interface SettingsState {
  themeId: ThemeId;
  pieceSetId: PieceSetId;
  showCoordinates: boolean;
  soundEnabled: boolean;
  /** Show legal-move dots when a piece is selected/grabbed. */
  showLegalMoves: boolean;
  /** Animate pieces when moving. */
  animations: boolean;

  setTheme: (id: ThemeId) => void;
  setPieceSet: (id: PieceSetId) => void;
  toggleCoordinates: () => void;
  toggleSound: () => void;
  toggleLegalMoves: () => void;
  toggleAnimations: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      themeId: DEFAULT_THEME_ID,
      pieceSetId: DEFAULT_PIECE_SET_ID,
      showCoordinates: true,
      soundEnabled: true,
      showLegalMoves: true,
      animations: true,

      setTheme: (id) => set({ themeId: id }),
      setPieceSet: (id) => set({ pieceSetId: id }),
      toggleCoordinates: () => set((s) => ({ showCoordinates: !s.showCoordinates })),
      toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
      toggleLegalMoves: () => set((s) => ({ showLegalMoves: !s.showLegalMoves })),
      toggleAnimations: () => set((s) => ({ animations: !s.animations })),
    }),
    { name: 'chessbot-settings', version: 1 },
  ),
);
