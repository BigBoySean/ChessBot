import { BaseRepository } from './repository';
import { SCHEMA_VERSION, STORE, type GameRecord } from '../types';
import type { StorageBackend } from '../backends/types';

export class GameRepository extends BaseRepository<GameRecord> {
  constructor(backend: StorageBackend) {
    super({ backend, store: STORE.games, schemaVersion: SCHEMA_VERSION[STORE.games] });
  }

  /** Completed games, newest first. */
  async recent(limit = 100): Promise<GameRecord[]> {
    const all = await this.list();
    all.sort((a, b) => b.playedAt - a.playedAt);
    return all.slice(0, limit);
  }

  async count(): Promise<number> {
    return (await this.list()).length;
  }
}
