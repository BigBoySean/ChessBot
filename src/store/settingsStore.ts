import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_PIECE_SET_ID, DEFAULT_THEME_ID } from '@/themes';
import type { PieceSetId, ThemeId } from '@/themes';
import type { Difficulty } from '@/ml/bot/difficulty';
import type { GameMode } from '@/store/gameStore';

export type ColorChoice = 'white' | 'black' | 'random';

interface SettingsState {
  themeId: ThemeId;
  pieceSetId: PieceSetId;
  showCoordinates: boolean;
  soundEnabled: boolean;
  /** Show legal-move dots when a piece is selected/grabbed. */
  showLegalMoves: boolean;
  /** Animate pieces when moving. */
  animations: boolean;
  /** Eval bar beside the board. */
  showEvalBar: boolean;
  /** MCTS top-move arrows during bot play. */
  showBotArrows: boolean;
  /** Let the bot adapt to your play (activates after 10 games). */
  personalizeBot: boolean;

  /** Last new-game choices, restored in the modal. */
  lastMode: GameMode;
  lastDifficulty: Difficulty;
  lastColorChoice: ColorChoice;

  setTheme: (id: ThemeId) => void;
  setPieceSet: (id: PieceSetId) => void;
  toggleCoordinates: () => void;
  toggleSound: () => void;
  toggleLegalMoves: () => void;
  toggleAnimations: () => void;
  toggleEvalBar: () => void;
  toggleBotArrows: () => void;
  togglePersonalize: () => void;
  rememberGameSetup: (s: {
    mode: GameMode;
    difficulty: Difficulty;
    colorChoice: ColorChoice;
  }) => void;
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
      showEvalBar: true,
      showBotArrows: false,
      personalizeBot: true,

      lastMode: 'human',
      lastDifficulty: 'casual',
      lastColorChoice: 'white',

      setTheme: (id) => set({ themeId: id }),
      setPieceSet: (id) => set({ pieceSetId: id }),
      toggleCoordinates: () => set((s) => ({ showCoordinates: !s.showCoordinates })),
      toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
      toggleLegalMoves: () => set((s) => ({ showLegalMoves: !s.showLegalMoves })),
      toggleAnimations: () => set((s) => ({ animations: !s.animations })),
      toggleEvalBar: () => set((s) => ({ showEvalBar: !s.showEvalBar })),
      toggleBotArrows: () => set((s) => ({ showBotArrows: !s.showBotArrows })),
      togglePersonalize: () => set((s) => ({ personalizeBot: !s.personalizeBot })),
      rememberGameSetup: ({ mode, difficulty, colorChoice }) =>
        set({ lastMode: mode, lastDifficulty: difficulty, lastColorChoice: colorChoice }),
    }),
    { name: 'chessbot-settings', version: 3 },
  ),
);
