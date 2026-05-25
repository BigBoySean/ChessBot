import { create } from 'zustand';
import { repositories } from '@/persistence';

/** Snapshot of the personalization profile for the dashboard. */
export interface ProfileStats {
  /** Games the player model has trained on. */
  gamesSeen: number;
  /** Recorded weaknesses (position memory entries). */
  weaknesses: number;
  /** Last incremental training loss, or null. */
  lastLoss: number | null;
  /** Base model generation from the manifest. */
  modelGeneration: number;
  /** Games saved to history. */
  gamesStored: number;
}

interface ProfileStore {
  stats: ProfileStats | null;
  /** The worker is currently learning from a finished game. */
  learning: boolean;
  setLearning: (b: boolean) => void;
  refresh: () => Promise<void>;
}

async function modelGeneration(): Promise<number> {
  try {
    const res = await fetch('/models/manifest.json', { cache: 'no-cache' });
    if (res.ok) return ((await res.json()) as { generation?: number }).generation ?? 0;
  } catch {
    // ignore — default below
  }
  return 0;
}

export const useProfile = create<ProfileStore>()((set) => ({
  stats: null,
  learning: false,
  setLearning: (learning) => set({ learning }),
  refresh: async () => {
    const [player, weaknesses, gamesStored, modelGen] = await Promise.all([
      repositories.playerModel.load(),
      repositories.positionMemory.list(),
      repositories.games.count(),
      modelGeneration(),
    ]);
    set({
      stats: {
        gamesSeen: player?.gamesSeen ?? 0,
        weaknesses: weaknesses.length,
        lastLoss: player?.lastLoss ?? null,
        modelGeneration: modelGen,
        gamesStored,
      },
    });
  },
}));
