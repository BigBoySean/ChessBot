export type Difficulty = 'beginner' | 'casual' | 'strong' | 'maximum';

export interface DifficultySpec {
  label: string;
  simulations: number;
  /** 0 = greedy; higher = more move variety (samples ∝ visits^(1/temp)). */
  temperature: number;
  blurb: string;
}

export const DIFFICULTIES: Record<Difficulty, DifficultySpec> = {
  beginner: {
    label: 'Beginner',
    simulations: 50,
    temperature: 1.0,
    blurb: 'Quick, varied, beatable',
  },
  casual: { label: 'Casual', simulations: 200, temperature: 0.5, blurb: 'A friendly game' },
  strong: { label: 'Strong', simulations: 600, temperature: 0.0, blurb: 'Plays its best move' },
  maximum: {
    label: 'Maximum',
    simulations: 1500,
    temperature: 0.0,
    blurb: 'Deepest search, slowest',
  },
};

export const DIFFICULTY_ORDER: Difficulty[] = ['beginner', 'casual', 'strong', 'maximum'];

/**
 * Per-move time cap (ms). Search stops at the difficulty's sim count OR this,
 * whichever comes first — full strength on fast/GPU hardware, responsive on slow
 * CPU-only machines (where high sim counts would otherwise take 15s+).
 */
export const MOVE_TIME_CAP_MS = 6000;
