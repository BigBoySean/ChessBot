import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config';
import { SP_RECORD_SIZE } from '../src/ml/encoding';

const SELF_PLAY_DIR = path.join(DATA_DIR, 'self-play');

/**
 * Sliding window over the most recent self-play positions across batches. Newest
 * batches are loaded first until the window is full; older positions age out.
 */
export class ReplayBuffer {
  private buffer: Uint8Array = new Uint8Array(0);
  private count = 0;

  constructor(private readonly windowSize = 100_000) {}

  load(): void {
    const batches = fs.existsSync(SELF_PLAY_DIR)
      ? fs
          .readdirSync(SELF_PLAY_DIR)
          .filter((d) => fs.statSync(path.join(SELF_PLAY_DIR, d)).isDirectory())
          .sort()
          .reverse() // newest (timestamp) first
      : [];

    const maxBytes = this.windowSize * SP_RECORD_SIZE;
    const chunks: Buffer[] = [];
    let total = 0;
    for (const batch of batches) {
      const dir = path.join(SELF_PLAY_DIR, batch);
      for (const shard of fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.bin'))
        .sort()) {
        if (total >= maxBytes) break;
        const buf = fs.readFileSync(path.join(dir, shard));
        chunks.push(buf);
        total += buf.length;
      }
      if (total >= maxBytes) break;
    }

    this.buffer = chunks.length ? Buffer.concat(chunks) : new Uint8Array(0);
    this.count = Math.floor(this.buffer.length / SP_RECORD_SIZE);
  }

  get size(): number {
    return this.count;
  }

  get data(): Uint8Array {
    return this.buffer;
  }

  /** Byte offset of a uniformly-random record. */
  randomOffset(): number {
    return Math.floor(Math.random() * this.count) * SP_RECORD_SIZE;
  }
}
