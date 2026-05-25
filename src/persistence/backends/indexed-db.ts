import { openDB, type IDBPDatabase } from 'idb';
import { STORE } from '../types';
import type { StorageBackend } from './types';

const DB_NAME = 'chessbot';
/** IndexedDB store-structure version (distinct from per-record schemaVersion).
 *  Bump when adding/removing object stores. */
const DB_VERSION = 2;

/**
 * The ONLY module that touches IndexedDB. Object stores are keyed by record id.
 * Store-structure migrations live in the upgrade callback; record-shape
 * migrations live in the repositories (keyed on each record's schemaVersion).
 */
export class IndexedDbBackend implements StorageBackend {
  private dbPromise: Promise<IDBPDatabase> | null = null;

  private db(): Promise<IDBPDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db, oldVersion) {
          // v1: create the original stores. v2: add the reviews store.
          // Each createObjectStore is guarded, so a fresh DB (oldVersion 0) and an
          // upgrade from v1 both converge on the full current set.
          if (oldVersion < 2) {
            for (const name of Object.values(STORE)) {
              if (!db.objectStoreNames.contains(name)) {
                db.createObjectStore(name, { keyPath: 'id' });
              }
            }
          }
        },
      });
    }
    return this.dbPromise;
  }

  async get<T>(store: string, id: string): Promise<T | undefined> {
    return (await this.db()).get(store, id) as Promise<T | undefined>;
  }

  async getAll<T>(store: string): Promise<T[]> {
    return (await this.db()).getAll(store) as Promise<T[]>;
  }

  async put<T extends { id: string }>(store: string, record: T): Promise<void> {
    await (await this.db()).put(store, record);
  }

  async delete(store: string, id: string): Promise<void> {
    await (await this.db()).delete(store, id);
  }

  async clear(store: string): Promise<void> {
    await (await this.db()).clear(store);
  }
}

/** True when IndexedDB is usable in the current context. */
export function indexedDbAvailable(): boolean {
  try {
    return typeof indexedDB !== 'undefined';
  } catch {
    return false;
  }
}
