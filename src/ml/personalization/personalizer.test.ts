// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import * as tf from '@tensorflow/tfjs';
import { createModel } from '@/ml/model/network';
import { POLICY_SIZE } from '@/ml/encoding';
import type { MoveStat } from '@/ml/mcts/types';
import { MemoryBackend } from '@/persistence/backends/memory';
import { PlayerModelRepository } from '@/persistence/repositories/playerModelRepository';
import { PositionMemoryRepository } from '@/persistence/repositories/positionMemoryRepository';
import { Personalizer, type GameSample } from './personalizer';

beforeAll(async () => {
  await tf.setBackend('cpu');
  await tf.ready();
});

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';

const stat = (move: string, q: number): MoveStat => ({ move, q, visits: 10, p: 0.1 });

// e2e4 is a blunder here (engine prefers d2d4 by 0.5); e7e5 is fine (loses ~0.05).
function mockAnalyze(fen: string): Promise<MoveStat[]> {
  if (fen === START) return Promise.resolve([stat('d2d4', 0.5), stat('e2e4', 0.0)]);
  return Promise.resolve([stat('e7e5', 0.1), stat('c7c5', 0.15)]);
}

const SAMPLES: GameSample[] = [
  { fen: START, uciMove: 'e2e4' },
  { fen: AFTER_E4, uciMove: 'e7e5' },
];

function makePersonalizer(stores: {
  player: PlayerModelRepository;
  memory: PositionMemoryRepository;
}) {
  const main = createModel(tf, { channels: 8, blocks: 1 });
  const p = new Personalizer(
    tf,
    main,
    { playerModel: stores.player, positionMemory: stores.memory },
    { activationGames: 2, playerConfig: { channels: 8, blocks: 1 } },
  );
  return { main, p };
}

describe('Personalizer', () => {
  it('trains, records the blunder, and gates activation by games seen', async () => {
    const player = new PlayerModelRepository(new MemoryBackend());
    const memory = new PositionMemoryRepository(new MemoryBackend());
    const { p } = makePersonalizer({ player, memory });
    await p.init();

    expect(p.isActive(true)).toBe(false); // 0 games seen

    const r1 = await p.learnFromGame(SAMPLES, 'g1', mockAnalyze);
    expect(r1.trainedOn).toBe(2);
    expect(r1.loss).toBeGreaterThan(0);
    expect(r1.blundersRecorded).toBe(1); // only e2e4
    expect(r1.gamesSeen).toBe(1);

    // The player model was persisted.
    const saved = await player.load();
    expect(saved!.gamesSeen).toBe(1);
    expect(saved!.weightDataBase64.length).toBeGreaterThan(0);

    // The weakness was stored with the engine's better move.
    const weaknesses = await memory.list();
    expect(weaknesses).toHaveLength(1);
    expect(weaknesses[0]!.yourMove).toBe('e2e4');
    expect(weaknesses[0]!.betterMove).toBe('d2d4');
    expect(weaknesses[0]!.embedding.length).toBe(64);

    expect(p.isActive(true)).toBe(false); // still 1 < 2

    // Re-learning the same blunder doesn't double-store it (dedup by hash).
    const r2 = await p.learnFromGame(SAMPLES, 'g2', mockAnalyze);
    expect(r2.blundersRecorded).toBe(0);
    expect(r2.gamesSeen).toBe(2);
    expect(await memory.list()).toHaveLength(1);

    expect(p.isActive(true)).toBe(true); // 2 >= 2
    expect(p.isActive(false)).toBe(false); // disabled in settings
  }, 30_000);

  it('produces search hooks only when active', async () => {
    const player = new PlayerModelRepository(new MemoryBackend());
    const memory = new PositionMemoryRepository(new MemoryBackend());
    const { p } = makePersonalizer({ player, memory });
    await p.init();

    expect(p.hooks('w', true)).toBeNull(); // inactive

    await p.learnFromGame(SAMPLES, 'g1', mockAnalyze);
    await p.learnFromGame(SAMPLES, 'g2', mockAnalyze);

    expect(p.hooks('w', false)).toBeNull(); // disabled
    const hooks = p.hooks('w', true)!;
    expect(hooks).not.toBeNull();
    expect(hooks.botColor).toBe('w');

    const policy = hooks.predictOpponent!(AFTER_E4);
    expect(policy!.length).toBe(POLICY_SIZE);
    const resemblance = hooks.weaknessResemblance!(START);
    expect(resemblance).toBeGreaterThanOrEqual(0);
    expect(resemblance).toBeLessThanOrEqual(1);
  }, 30_000);

  it('reloads games-seen from storage in a fresh instance', async () => {
    const player = new PlayerModelRepository(new MemoryBackend());
    const memory = new PositionMemoryRepository(new MemoryBackend());
    const first = makePersonalizer({ player, memory });
    await first.p.init();
    await first.p.learnFromGame(SAMPLES, 'g1', mockAnalyze);

    // A brand-new Personalizer over the same stores picks up the saved model.
    const second = makePersonalizer({ player, memory });
    await second.p.init();
    expect(second.p.gamesSeen).toBe(1);
    expect(second.p.weaknessCount).toBe(1);
  }, 30_000);
});
