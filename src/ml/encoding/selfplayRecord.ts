import { writeBoardMeta } from './record';
import type { EncPosition } from './types';

/**
 * Self-play training record. Reuses the Phase 2 board+metadata layout (bytes
 * 0..66, so `recordToPlanes` works directly) but stores the MCTS visit
 * distribution (the AlphaZero policy target) instead of a single move, plus the
 * game-result value.
 *
 * Layout:
 *   0..66  board + metadata (shared with the supervised record)
 *   67     value + 1  (0,1,2 for -1,0,+1, from side-to-move's perspective)
 *   68     count K (number of distribution entries, <= SP_MAX_DIST)
 *   69..   K * [ moveIndex (uint16 LE), weight (uint8, fraction*255) ]
 *
 * Fixed size for random access in the replay buffer; unused slots are zero.
 */
export const SP_MAX_DIST = 24;
export const SP_RECORD_SIZE = 69 + SP_MAX_DIST * 3; // 141

export interface DistEntry {
  index: number;
  /** Visit fraction in [0, 1]. */
  weight: number;
}

export function writeSelfPlayRecord(
  out: Uint8Array,
  offset: number,
  pos: EncPosition,
  dist: DistEntry[],
  value: number,
): void {
  writeBoardMeta(out, offset, pos);
  out[offset + 67] = value + 1;
  const k = Math.min(dist.length, SP_MAX_DIST);
  out[offset + 68] = k;
  for (let i = 0; i < k; i++) {
    const d = dist[i]!;
    const o = offset + 69 + i * 3;
    out[o] = d.index & 0xff;
    out[o + 1] = (d.index >> 8) & 0xff;
    out[o + 2] = Math.round(Math.max(0, Math.min(1, d.weight)) * 255);
  }
}

export const readSelfPlayValue = (buf: Uint8Array, offset: number): number => buf[offset + 67]! - 1;

/** Read the visit distribution (weights renormalized to sum to 1). */
export function readSelfPlayDist(buf: Uint8Array, offset: number): DistEntry[] {
  const k = buf[offset + 68]!;
  const out: DistEntry[] = [];
  let sum = 0;
  for (let i = 0; i < k; i++) {
    const o = offset + 69 + i * 3;
    const index = buf[o]! | (buf[o + 1]! << 8);
    const weight = buf[o + 2]! / 255;
    sum += weight;
    out.push({ index, weight });
  }
  if (sum > 0) for (const e of out) e.weight /= sum;
  return out;
}
