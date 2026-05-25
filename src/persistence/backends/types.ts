/**
 * Low-level storage abstraction. The IndexedDB implementation is the only code
 * that touches IndexedDB; repositories depend on this interface, and tests use an
 * in-memory implementation. A future cloud backend implements the same contract.
 */
export interface StorageBackend {
  get<T>(store: string, id: string): Promise<T | undefined>;
  getAll<T>(store: string): Promise<T[]>;
  put<T extends { id: string }>(store: string, record: T): Promise<void>;
  delete(store: string, id: string): Promise<void>;
  clear(store: string): Promise<void>;
}
