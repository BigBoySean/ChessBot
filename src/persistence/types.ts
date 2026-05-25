/**
 * Persistence record types. Every persistent record carries a stable id, an
 * updatedAt timestamp, a schemaVersion, and the deviceId that last wrote it.
 * All records are plain JSON-serializable data (no Date/Map/class instances) so
 * they can be stored, exported, and (later) synced without transformation.
 */

export interface BaseRecord {
  id: string;
  /** Epoch millis of the last write (used for last-writer-wins conflict resolution). */
  updatedAt: number;
  /** Per-record shape version; repositories migrate older records on read. */
  schemaVersion: number;
  /** The device that last wrote this record. */
  deviceId: string;
}

/** Object-store names. One store per record type. */
export const STORE = {
  games: 'games',
  playerModel: 'player-model',
  positionMemory: 'position-memory',
  settings: 'settings',
  reviews: 'reviews',
  chat: 'chat',
} as const;
export type StoreName = (typeof STORE)[keyof typeof STORE];

/** Current per-record schema versions. Bump + add a migration when a shape changes. */
export const SCHEMA_VERSION = {
  [STORE.games]: 1,
  [STORE.playerModel]: 1,
  [STORE.positionMemory]: 1,
  [STORE.settings]: 1,
  [STORE.reviews]: 1,
  [STORE.chat]: 1,
} as const;

// ---- Record shapes -------------------------------------------------------

/** A completed game (device-local; PGN + metadata). */
export interface GameRecord extends BaseRecord {
  pgn: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  mode: 'human' | 'bot';
  botColor?: 'w' | 'b';
  difficulty?: string;
  /** The human's color in a bot game ('w'/'b'), or null. */
  humanColor?: 'w' | 'b' | null;
  playedAt: number;
  plies: number;
}

/** The personalization player model — serialized tfjs artifacts (bot brain). */
export interface PlayerModelRecord extends BaseRecord {
  /** tf.io.ModelArtifacts.modelTopology (JSON). */
  topology: unknown;
  /** tf.io.WeightsManifestEntry[] (JSON). */
  weightSpecs: unknown[];
  /** Base64-encoded concatenated weight data (JSON-serializable). */
  weightDataBase64: string;
  gamesSeen: number;
  lastLoss: number | null;
}

/** One position where the player blundered (bot brain). */
export interface PositionMemoryRecord extends BaseRecord {
  fen: string;
  /** ~64-dim value-head penultimate embedding. */
  embedding: number[];
  /** The move the player made (UCI). */
  yourMove: string;
  /** The engine's preferred move (UCI). */
  betterMove: string;
  /** How much worse the player's move was, on the [-1,1] value scale. */
  valueLoss: number;
  gameId: string;
  /** Dedup key (position + your move). */
  hash: string;
}

/** A generic key-value setting / bot-brain datum. id is the setting key. */
export interface SettingRecord extends BaseRecord {
  value: unknown;
}

/**
 * A cached game review (device-local; recomputable from the PGN, so not synced).
 * `engine` + `reviewSchemaVersion` are duplicated at the top level for cache
 * invalidation without deserializing `review` (which is the analysis-layer
 * ReviewResult, kept opaque here so persistence stays independent of analysis).
 */
export interface ReviewRecord extends BaseRecord {
  engine: string;
  reviewSchemaVersion: number;
  review: unknown;
}

/** Coach chat history for a game (device-local; never synced). id = game id. */
export interface ChatRecord extends BaseRecord {
  messages: { role: 'user' | 'assistant'; content: string }[];
}

// ---- Repository contract -------------------------------------------------

export type Filter<T> = (record: T) => boolean;
export type Unsubscribe = () => void;

export interface ChangeEvent<T> {
  type: 'upsert' | 'delete';
  id: string;
  /** Present for 'upsert'. */
  record?: T;
}

/**
 * The storage abstraction every feature uses. Swapping IndexedDB for a cloud
 * backend later is "implement this against a sync adapter", not a rewrite.
 * Reads return immutable snapshots (fresh copies); writes emit change events.
 */
export interface Repository<T extends BaseRecord> {
  get(id: string): Promise<T | null>;
  list(filter?: Filter<T>): Promise<T[]>;
  upsert(record: T): Promise<void>;
  delete(id: string): Promise<void>;
  watch(callback: (change: ChangeEvent<T>) => void): Unsubscribe;
}
