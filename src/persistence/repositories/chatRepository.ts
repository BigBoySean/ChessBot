import { BaseRepository } from './repository';
import { SCHEMA_VERSION, STORE, type ChatRecord } from '../types';
import type { StorageBackend } from '../backends/types';

/**
 * Coach chat history, one record per game (keyed by game id). Device-local and
 * outside the sync contract — conversations are tied to this device's review.
 */
export class ChatRepository extends BaseRepository<ChatRecord> {
  constructor(backend: StorageBackend) {
    super({ backend, store: STORE.chat, schemaVersion: SCHEMA_VERSION[STORE.chat] });
  }
}
