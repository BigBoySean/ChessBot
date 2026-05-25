import { describe, expect, it } from 'vitest';
import { MemoryBackend } from './backends/memory';
import { PlayerModelRepository } from './repositories/playerModelRepository';
import { PositionMemoryRepository } from './repositories/positionMemoryRepository';
import { exportProfile, importProfile, PROFILE_SCHEMA } from './profileExport';
import type { PlayerModelRecord, PositionMemoryRecord } from './types';

function stores() {
  return {
    playerModel: new PlayerModelRepository(new MemoryBackend()),
    positionMemory: new PositionMemoryRepository(new MemoryBackend()),
  };
}

const model: PlayerModelRecord = {
  id: 'player-model',
  updatedAt: 0,
  schemaVersion: 1,
  deviceId: '',
  topology: { ok: true },
  weightSpecs: [],
  weightDataBase64: 'AAAA',
  gamesSeen: 7,
  lastLoss: 0.5,
};

const mem = (id: string): PositionMemoryRecord => ({
  id,
  updatedAt: 0,
  schemaVersion: 1,
  deviceId: '',
  fen: 'startpos',
  embedding: [0.1, 0.2],
  yourMove: 'e2e4',
  betterMove: 'd2d4',
  valueLoss: 0.6,
  gameId: 'g1',
  hash: `h-${id}`,
});

describe('profile export/import', () => {
  it('exports the bot brain as a versioned snapshot', async () => {
    const src = stores();
    await src.playerModel.upsert(model);
    await src.positionMemory.upsert(mem('a'));
    await src.positionMemory.upsert(mem('b'));

    const out = await exportProfile(src);
    expect(out.schema).toBe(PROFILE_SCHEMA);
    expect(out.playerModel!.gamesSeen).toBe(7);
    expect(out.positionMemory).toHaveLength(2);
    // JSON-serializable.
    expect(() => JSON.stringify(out)).not.toThrow();
  });

  it('round-trips into a fresh, empty store', async () => {
    const src = stores();
    await src.playerModel.upsert(model);
    await src.positionMemory.upsert(mem('a'));
    const snapshot = JSON.parse(JSON.stringify(await exportProfile(src))) as unknown;

    const dst = stores();
    const result = await importProfile(dst, snapshot);
    expect(result.playerModel).toBe(true);
    expect(result.positionMemory).toBe(1);

    expect((await dst.playerModel.load())!.gamesSeen).toBe(7);
    expect(await dst.positionMemory.list()).toHaveLength(1);
  });

  it('rejects a malformed file', async () => {
    await expect(importProfile(stores(), { nope: 1 })).rejects.toThrow();
    await expect(importProfile(stores(), null)).rejects.toThrow();
  });
});
