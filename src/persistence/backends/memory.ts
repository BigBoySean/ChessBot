import type { StorageBackend } from './types';

/** In-memory backend (tests, and a fallback when IndexedDB is unavailable).
 *  Clones on read/write so callers can't mutate stored data. */
export class MemoryBackend implements StorageBackend {
  private stores = new Map<string, Map<string, unknown>>();

  private store(name: string): Map<string, unknown> {
    let s = this.stores.get(name);
    if (!s) {
      s = new Map();
      this.stores.set(name, s);
    }
    return s;
  }

  async get<T>(store: string, id: string): Promise<T | undefined> {
    const v = this.store(store).get(id);
    return v === undefined ? undefined : (structuredClone(v) as T);
  }

  async getAll<T>(store: string): Promise<T[]> {
    return [...this.store(store).values()].map((v) => structuredClone(v) as T);
  }

  async put<T extends { id: string }>(store: string, record: T): Promise<void> {
    this.store(store).set(record.id, structuredClone(record));
  }

  async delete(store: string, id: string): Promise<void> {
    this.store(store).delete(id);
  }

  async clear(store: string): Promise<void> {
    this.store(store).clear();
  }
}
