import { IndexedDbBackend, indexedDbAvailable } from './backends/indexed-db';
import { MemoryBackend } from './backends/memory';
import type { StorageBackend } from './backends/types';
import { GameRepository } from './repositories/gameRepository';
import { PlayerModelRepository } from './repositories/playerModelRepository';
import { PositionMemoryRepository } from './repositories/positionMemoryRepository';
import { SettingsRepository } from './repositories/settingsRepository';
import { ReviewRepository } from './repositories/reviewRepository';
import { ChatRepository } from './repositories/chatRepository';

/** IndexedDB in the browser/worker; in-memory elsewhere (tests, SSR). */
const backend: StorageBackend = indexedDbAvailable() ? new IndexedDbBackend() : new MemoryBackend();

/**
 * App-wide repositories. Both the main thread and the worker import this module
 * (separate instances, shared IndexedDB). Change events are in-process per
 * context; cross-context freshness is handled by re-fetching when the worker
 * signals completion (see sync-contract.md).
 */
export const repositories = {
  games: new GameRepository(backend),
  playerModel: new PlayerModelRepository(backend),
  positionMemory: new PositionMemoryRepository(backend),
  settings: new SettingsRepository(backend),
  reviews: new ReviewRepository(backend),
  chat: new ChatRepository(backend),
} as const;

export type Repositories = typeof repositories;

export * from './types';
export { getDeviceId, setDeviceId, newId } from './device';
export { GameRepository } from './repositories/gameRepository';
export { PlayerModelRepository, PLAYER_MODEL_ID } from './repositories/playerModelRepository';
export { PositionMemoryRepository } from './repositories/positionMemoryRepository';
export { SettingsRepository } from './repositories/settingsRepository';
export { ReviewRepository } from './repositories/reviewRepository';
export { ChatRepository } from './repositories/chatRepository';
export { BaseRepository } from './repositories/repository';
export { MemoryBackend } from './backends/memory';
export type { StorageBackend } from './backends/types';
