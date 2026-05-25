import { getDeviceId } from '../device';
import type { StorageBackend } from '../backends/types';
import type { BaseRecord, ChangeEvent, Filter, Repository, Unsubscribe } from '../types';

export interface RepositoryConfig {
  backend: StorageBackend;
  store: string;
  schemaVersion: number;
  /** Upgrade an older record to the current schema. Default: identity. The
   *  plumbing exists from v1 so v2 isn't a panic. */
  migrate?: (raw: Record<string, unknown>) => Record<string, unknown>;
}

/**
 * Generic repository over a {@link StorageBackend}. Stamps meta on write, runs
 * schema migrations on read, returns immutable snapshots (fresh clones), and
 * emits change events to watchers.
 */
export class BaseRepository<T extends BaseRecord> implements Repository<T> {
  private readonly listeners = new Set<(change: ChangeEvent<T>) => void>();

  constructor(protected readonly config: RepositoryConfig) {}

  private migrate(raw: T): T {
    if (raw.schemaVersion === this.config.schemaVersion) return raw;
    const out = (this.config.migrate
      ? this.config.migrate(raw as unknown as Record<string, unknown>)
      : raw) as unknown as T;
    out.schemaVersion = this.config.schemaVersion;
    return out;
  }

  async get(id: string): Promise<T | null> {
    const raw = await this.config.backend.get<T>(this.config.store, id);
    return raw ? this.migrate(structuredClone(raw)) : null;
  }

  async list(filter?: Filter<T>): Promise<T[]> {
    const all = await this.config.backend.getAll<T>(this.config.store);
    const out = all.map((r) => this.migrate(structuredClone(r)));
    return filter ? out.filter(filter) : out;
  }

  async upsert(record: T): Promise<void> {
    const stamped: T = {
      ...structuredClone(record),
      updatedAt: Date.now(),
      schemaVersion: this.config.schemaVersion,
      deviceId: getDeviceId(),
    };
    await this.config.backend.put(this.config.store, stamped);
    this.emit({ type: 'upsert', id: stamped.id, record: structuredClone(stamped) });
  }

  async delete(id: string): Promise<void> {
    await this.config.backend.delete(this.config.store, id);
    this.emit({ type: 'delete', id });
  }

  /** Remove every record in this store (used by "Reset learned data"). */
  async clear(): Promise<void> {
    const all = await this.config.backend.getAll<T>(this.config.store);
    await this.config.backend.clear(this.config.store);
    for (const r of all) this.emit({ type: 'delete', id: r.id });
  }

  watch(callback: (change: ChangeEvent<T>) => void): Unsubscribe {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  private emit(change: ChangeEvent<T>): void {
    for (const l of this.listeners) l(change);
  }
}
