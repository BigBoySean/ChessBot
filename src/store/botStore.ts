import { create } from 'zustand';
import type { MoveStat } from '@/ml/mcts';

interface BotStore {
  /** The bot is currently searching. */
  thinking: boolean;
  simsRun: number;
  /** The bot's current best move (UCI) while thinking. */
  thinkingBest: string | null;
  /** Smoothed eval from White's perspective, [-1, 1]; null until known. */
  evalWhite: number | null;
  /** Top moves from the last hint (analyze), or null. */
  hint: MoveStat[] | null;
  /** Suggest a resignation modal (value stayed very bad for the user). */
  resignSuggested: boolean;

  setThinking: (t: boolean) => void;
  setProgress: (simsRun: number, best: string | null) => void;
  setEval: (white: number) => void;
  setHint: (h: MoveStat[] | null) => void;
  setResign: (b: boolean) => void;
  reset: () => void;
}

export const useBot = create<BotStore>()((set) => ({
  thinking: false,
  simsRun: 0,
  thinkingBest: null,
  evalWhite: null,
  hint: null,
  resignSuggested: false,

  setThinking: (thinking) =>
    set(thinking ? { thinking } : { thinking, simsRun: 0, thinkingBest: null }),
  setProgress: (simsRun, thinkingBest) => set({ simsRun, thinkingBest }),
  setEval: (white) =>
    set((s) => ({ evalWhite: s.evalWhite === null ? white : s.evalWhite * 0.55 + white * 0.45 })),
  setHint: (hint) => set({ hint }),
  setResign: (resignSuggested) => set({ resignSuggested }),
  reset: () =>
    set({
      thinking: false,
      simsRun: 0,
      thinkingBest: null,
      evalWhite: null,
      hint: null,
      resignSuggested: false,
    }),
}));
