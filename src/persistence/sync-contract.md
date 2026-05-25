# Sync contract

No sync code ships in Phase 4 — everything is local-first (IndexedDB + localStorage).
This document records what _would_ sync, what stays device-local, and how conflicts
would resolve, so adding a backend later is "write a sync adapter against the existing
`StorageBackend` / `Repository` interfaces", not "rewrite storage".

## How the layers fit

```
feature code ─▶ Repository<T> (typed, stamps meta, emits change events, migrates)
                     │
                     ▼
              StorageBackend (get/getAll/put/delete/clear)
                     │
        ┌────────────┴───────────────┐
   IndexedDbBackend             MemoryBackend            (future) CloudSyncBackend
   (browser/worker)             (tests/SSR)              same interface, + push/pull
```

Feature code never touches IndexedDB directly. To add sync, implement a
`CloudSyncBackend` (or wrap the existing backend with a sync layer) — the repositories
and all feature code are unchanged.

## Every record carries

- `id` — stable, globally unique (UUID).
- `updatedAt` — epoch millis of the last write.
- `schemaVersion` — per-record shape version; repositories migrate older records on read.
- `deviceId` — the device that last wrote the record (random UUID in localStorage).

These are exactly the fields a last-writer-wins sync needs.

## What syncs vs what's device-local

| Data                                                                                   | Store / location              | Syncs?                  | Why                                         |
| -------------------------------------------------------------------------------------- | ----------------------------- | ----------------------- | ------------------------------------------- |
| Game history (PGN + metadata)                                                          | `games` (IndexedDB)           | **No (device-local)**   | Personal game log; per-device by design     |
| UI settings (theme, sound, coordinates, animations, eval bar, arrows, last difficulty) | zustand → localStorage        | **No (device-local)**   | Pure presentation; reactive + synchronous   |
| Player move model weights                                                              | `player-model` (IndexedDB)    | **Yes (bot brain)**     | The learned "you"; valuable across devices  |
| Position memory (blunder embeddings)                                                   | `position-memory` (IndexedDB) | **Yes (bot brain)**     | Learned weaknesses; valuable across devices |
| Bot-brain settings / stats / opening prefs                                             | `settings` (IndexedDB)        | **Yes (bot brain)**     | Part of the adapted bot                     |
| Base model + `manifest.json`                                                           | shipped in the app build      | **No (ships with app)** | Same strong base for every install          |

The manual stand-in for sync today is **Export / Import profile** (Phase 4.3): a JSON
file containing the bot-brain records, which a user can move between devices.

## Conflict resolution (when sync exists)

- **Default: last-writer-wins** per record, by `updatedAt` (ties broken by `deviceId`).
  Adequate for settings, stats, and game history (append-only, ids never collide).
- **Position memory**: union/merge — records are independent observations keyed by a
  content `hash`; on conflict keep the newer, and apply the 1000-entry LRU cap after merge.
- **Player model weights**: not field-mergeable. Take the newer (`updatedAt`) wholesale,
  or (better, later) keep the model with more `gamesSeen`. Never blend weights blindly.
- **Schema**: a peer on an older `schemaVersion` migrates on read before comparing.

## Change events & cross-context freshness

Repositories emit in-process `ChangeEvent`s to `watch()` subscribers. Writes made in the
Web Worker (player-model / position-memory training) do **not** reach main-thread
watchers directly; the worker signals completion via a message and the UI re-fetches.
A future sync adapter (or a `BroadcastChannel`) would make change propagation
cross-context/cross-tab without changing the repository API.

## Migration discipline

`SCHEMA_VERSION` (per store) and the IndexedDB `DB_VERSION` (store structure) are
separate. Bump the per-store version and add a `migrate(raw) → raw` to that repository
when a record shape changes; the plumbing exists from v1 so v2 is routine.
