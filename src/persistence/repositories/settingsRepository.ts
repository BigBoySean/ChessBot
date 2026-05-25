import { BaseRepository } from './repository';
import { getDeviceId, newId } from '../device';
import { SCHEMA_VERSION, STORE, type SettingRecord } from '../types';
import type { StorageBackend } from '../backends/types';

/**
 * Generic key-value settings / bot-brain metadata (e.g. stats counters, opening
 * preferences). The record id IS the setting key. (Reactive UI preferences such
 * as theme/sound live in the zustand settings store / localStorage; see
 * sync-contract.md for the boundary.)
 */
export class SettingsRepository extends BaseRepository<SettingRecord> {
  constructor(backend: StorageBackend) {
    super({ backend, store: STORE.settings, schemaVersion: SCHEMA_VERSION[STORE.settings] });
  }

  async getValue<V>(key: string, fallback: V): Promise<V> {
    const rec = await this.get(key);
    return rec ? (rec.value as V) : fallback;
  }

  async setValue<V>(key: string, value: V): Promise<void> {
    await this.upsert({
      id: key,
      value,
      updatedAt: Date.now(),
      schemaVersion: SCHEMA_VERSION[STORE.settings],
      deviceId: getDeviceId(),
    });
  }
}

/** Convenience for callers that don't care about the key. */
export const settingKey = (name: string): string => name || newId();
