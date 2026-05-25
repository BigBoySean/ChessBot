import { BaseRepository } from './repository';
import { SCHEMA_VERSION, STORE, type ReviewRecord } from '../types';
import type { StorageBackend } from '../backends/types';

/**
 * Cached game reviews, keyed by game id (or a PGN hash for unsaved games).
 * Device-local and recomputable from the PGN, so deliberately outside the sync
 * contract. Cache freshness is the caller's call (compare `engine` +
 * `reviewSchemaVersion` against the current analysis layer).
 */
export class ReviewRepository extends BaseRepository<ReviewRecord> {
  constructor(backend: StorageBackend) {
    super({ backend, store: STORE.reviews, schemaVersion: SCHEMA_VERSION[STORE.reviews] });
  }
}
