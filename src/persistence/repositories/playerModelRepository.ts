import { BaseRepository } from './repository';
import { SCHEMA_VERSION, STORE, type PlayerModelRecord } from '../types';
import type { StorageBackend } from '../backends/types';

/** The player model is a singleton record under a fixed id. */
export const PLAYER_MODEL_ID = 'player-model';

export class PlayerModelRepository extends BaseRepository<PlayerModelRecord> {
  constructor(backend: StorageBackend) {
    super({ backend, store: STORE.playerModel, schemaVersion: SCHEMA_VERSION[STORE.playerModel] });
  }

  load(): Promise<PlayerModelRecord | null> {
    return this.get(PLAYER_MODEL_ID);
  }
}
