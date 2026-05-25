/**
 * Per-device identity. The id is a random UUID generated on first run and stored
 * in localStorage (the spec's device boundary). Web Workers have no localStorage,
 * so the main thread reads it and injects it into the worker via setDeviceId().
 */

const STORAGE_KEY = 'chessbot-device-id';
let cached: string | null = null;

export function getDeviceId(): string {
  if (cached) return cached;
  try {
    if (typeof localStorage !== 'undefined') {
      let id = localStorage.getItem(STORAGE_KEY);
      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem(STORAGE_KEY, id);
      }
      cached = id;
      return id;
    }
  } catch {
    // localStorage blocked/unavailable — fall through.
  }
  // No localStorage (e.g. worker before injection): use a transient id.
  if (!cached) cached = crypto.randomUUID();
  return cached;
}

/** Inject the device id (used in workers, which can't read localStorage). */
export function setDeviceId(id: string): void {
  cached = id;
}

/** A fresh stable record id. */
export function newId(): string {
  return crypto.randomUUID();
}
