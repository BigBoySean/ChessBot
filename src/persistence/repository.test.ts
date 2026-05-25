import { describe, expect, it, vi } from 'vitest';
import { MemoryBackend } from './backends/memory';
import { BaseRepository } from './repositories/repository';
import { GameRepository } from './repositories/gameRepository';
import { PositionMemoryRepository } from './repositories/positionMemoryRepository';
import { SettingsRepository } from './repositories/settingsRepository';
import { getDeviceId } from './device';
import type { BaseRecord, ChangeEvent, GameRecord, PositionMemoryRecord } from './types';

function makeGame(id: string, over: Partial<GameRecord> = {}): GameRecord {
  return {
    id,
    updatedAt: 0,
    schemaVersion: 1,
    deviceId: '',
    pgn: '1. e4 e5',
    result: '1-0',
    mode: 'bot',
    playedAt: Date.now(),
    plies: 2,
    ...over,
  };
}

describe('BaseRepository (via GameRepository, memory backend)', () => {
  it('round-trips and stamps meta on upsert', async () => {
    const repo = new GameRepository(new MemoryBackend());
    await repo.upsert(makeGame('g1', { updatedAt: 0, deviceId: '' }));
    const got = await repo.get('g1');
    expect(got).not.toBeNull();
    expect(got!.pgn).toBe('1. e4 e5');
    expect(got!.updatedAt).toBeGreaterThan(0); // stamped
    expect(got!.schemaVersion).toBe(1);
    expect(got!.deviceId).toBe(getDeviceId());
    expect(got!.deviceId.length).toBeGreaterThan(0);
  });

  it('returns null for a missing record', async () => {
    const repo = new GameRepository(new MemoryBackend());
    expect(await repo.get('nope')).toBeNull();
  });

  it('returns immutable snapshots (mutation does not leak into the store)', async () => {
    const repo = new GameRepository(new MemoryBackend());
    await repo.upsert(makeGame('g1'));
    const a = await repo.get('g1');
    a!.pgn = 'MUTATED';
    const b = await repo.get('g1');
    expect(b!.pgn).toBe('1. e4 e5');
    expect(a).not.toBe(b); // distinct objects per read
  });

  it('lists and filters', async () => {
    const repo = new GameRepository(new MemoryBackend());
    await repo.upsert(makeGame('g1', { mode: 'bot' }));
    await repo.upsert(makeGame('g2', { mode: 'human' }));
    expect((await repo.list()).length).toBe(2);
    const bots = await repo.list((r) => r.mode === 'bot');
    expect(bots.map((r) => r.id)).toEqual(['g1']);
  });

  it('deletes', async () => {
    const repo = new GameRepository(new MemoryBackend());
    await repo.upsert(makeGame('g1'));
    await repo.delete('g1');
    expect(await repo.get('g1')).toBeNull();
  });

  it('emits change events to watchers and stops after unsubscribe', async () => {
    const repo = new GameRepository(new MemoryBackend());
    const events: ChangeEvent<GameRecord>[] = [];
    const unsub = repo.watch((c) => events.push(c));
    await repo.upsert(makeGame('g1'));
    await repo.delete('g1');
    expect(events.map((e) => e.type)).toEqual(['upsert', 'delete']);
    expect(events[0]!.record?.id).toBe('g1');
    unsub();
    await repo.upsert(makeGame('g2'));
    expect(events.length).toBe(2);
  });

  it('clears the whole store and notifies', async () => {
    const repo = new GameRepository(new MemoryBackend());
    await repo.upsert(makeGame('g1'));
    await repo.upsert(makeGame('g2'));
    const seen = vi.fn();
    repo.watch(seen);
    await repo.clear();
    expect(await repo.list()).toHaveLength(0);
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it('recent() returns newest first', async () => {
    const repo = new GameRepository(new MemoryBackend());
    await repo.upsert(makeGame('old', { playedAt: 100 }));
    await repo.upsert(makeGame('new', { playedAt: 200 }));
    const recent = await repo.recent();
    expect(recent[0]!.id).toBe('new');
  });
});

describe('schema migration', () => {
  interface V2 extends BaseRecord {
    name: string;
    label?: string;
  }
  it('migrates older records on read and stamps the current version', async () => {
    const backend = new MemoryBackend();
    // Seed a v1 record directly (bypassing the repo's stamping).
    await backend.put('settings', {
      id: 'x',
      updatedAt: 1,
      schemaVersion: 1,
      deviceId: 'd',
      name: 'foo',
    });
    const repo = new BaseRepository<V2>({
      backend,
      store: 'settings',
      schemaVersion: 2,
      migrate: (raw) => ({ ...raw, label: `migrated:${String(raw.name)}` }),
    });
    const got = await repo.get('x');
    expect(got!.schemaVersion).toBe(2);
    expect(got!.label).toBe('migrated:foo');
  });
});

describe('PositionMemoryRepository', () => {
  const mem = (id: string, hash: string, updatedAt: number): PositionMemoryRecord => ({
    id,
    updatedAt,
    schemaVersion: 1,
    deviceId: '',
    fen: 'startpos',
    embedding: [0.1, 0.2],
    yourMove: 'e2e4',
    betterMove: 'd2d4',
    valueLoss: 0.6,
    gameId: 'g1',
    hash,
  });

  it('finds by hash and prunes to the most recent N', async () => {
    const repo = new PositionMemoryRepository(new MemoryBackend());
    await repo.upsert(mem('a', 'h1', 1));
    await repo.upsert(mem('b', 'h2', 1));
    expect((await repo.findByHash('h2'))!.id).toBe('b');

    for (let i = 0; i < 5; i++) await repo.upsert(mem(`p${i}`, `hp${i}`, i));
    await repo.prune(3);
    expect((await repo.list()).length).toBe(3);
  });
});

describe('SettingsRepository', () => {
  it('reads and writes key-value settings with a fallback', async () => {
    const repo = new SettingsRepository(new MemoryBackend());
    expect(await repo.getValue('selfPlayGames', 0)).toBe(0);
    await repo.setValue('selfPlayGames', 42);
    expect(await repo.getValue('selfPlayGames', 0)).toBe(42);
  });
});
