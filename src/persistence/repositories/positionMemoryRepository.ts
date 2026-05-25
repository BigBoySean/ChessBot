import { BaseRepository } from './repository';
import { SCHEMA_VERSION, STORE, type PositionMemoryRecord } from '../types';
import type { StorageBackend } from '../backends/types';

const MAX_ENTRIES = 1000;

export class PositionMemoryRepository extends BaseRepository<PositionMemoryRecord> {
  constructor(backend: StorageBackend) {
    super({
      backend,
      store: STORE.positionMemory,
      schemaVersion: SCHEMA_VERSION[STORE.positionMemory],
    });
  }

  /** Find an existing entry by dedup hash, or null. */
  async findByHash(hash: string): Promise<PositionMemoryRecord | null> {
    const all = await this.list((r) => r.hash === hash);
    return all[0] ?? null;
  }

  /** LRU eviction: keep the `max` most-recently-updated entries. */
  async prune(max = MAX_ENTRIES): Promise<void> {
    const all = await this.list();
    if (all.length <= max) return;
    all.sort((a, b) => b.updatedAt - a.updatedAt);
    for (const stale of all.slice(max)) await this.delete(stale.id);
  }
}
