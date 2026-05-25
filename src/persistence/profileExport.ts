import type { PlayerModelRecord, PositionMemoryRecord } from './types';

/**
 * Portable "bot brain" snapshot — the syncable half of the device boundary
 * (player model + position memory; see sync-contract.md). Export writes this as a
 * JSON file the user can carry to another device; import folds it back in through
 * the repositories (which re-stamp deviceId/updatedAt, so the records adopt the
 * importing device). This is the same shape a cloud sync backend would move.
 */
export const PROFILE_SCHEMA = 'chessbot-profile';
export const PROFILE_VERSION = 1;

export interface ProfileExport {
  schema: typeof PROFILE_SCHEMA;
  version: number;
  exportedAt: number;
  playerModel: PlayerModelRecord | null;
  positionMemory: PositionMemoryRecord[];
}

/** Minimal storage surface this needs (satisfied by the real repositories). */
export interface ProfileStores {
  playerModel: {
    load(): Promise<PlayerModelRecord | null>;
    upsert(rec: PlayerModelRecord): Promise<void>;
  };
  positionMemory: {
    list(): Promise<PositionMemoryRecord[]>;
    upsert(rec: PositionMemoryRecord): Promise<void>;
  };
}

export async function exportProfile(stores: ProfileStores): Promise<ProfileExport> {
  const [playerModel, positionMemory] = await Promise.all([
    stores.playerModel.load(),
    stores.positionMemory.list(),
  ]);
  return {
    schema: PROFILE_SCHEMA,
    version: PROFILE_VERSION,
    exportedAt: Date.now(),
    playerModel,
    positionMemory,
  };
}

export interface ImportResult {
  playerModel: boolean;
  positionMemory: number;
}

/** Validate then fold a profile into storage. Throws on a malformed file. */
export async function importProfile(stores: ProfileStores, data: unknown): Promise<ImportResult> {
  if (!isProfileExport(data)) {
    throw new Error('Not a valid ChessBot profile file.');
  }
  if (data.playerModel) await stores.playerModel.upsert(data.playerModel);
  for (const mem of data.positionMemory) await stores.positionMemory.upsert(mem);
  return {
    playerModel: data.playerModel != null,
    positionMemory: data.positionMemory.length,
  };
}

function isProfileExport(data: unknown): data is ProfileExport {
  if (typeof data !== 'object' || data === null) return false;
  const d = data as Record<string, unknown>;
  return d.schema === PROFILE_SCHEMA && Array.isArray(d.positionMemory);
}
