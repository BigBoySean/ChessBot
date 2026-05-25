import fs from 'node:fs';
import path from 'node:path';
import { RECORD_SIZE } from '../src/ml/encoding';

export interface ShardInfo {
  file: string;
  count: number;
}

export interface Manifest {
  month: string;
  createdAt: string;
  recordSize: number;
  games: number;
  trainCount: number;
  valCount: number;
  trainShards: ShardInfo[];
  valShards: ShardInfo[];
}

/**
 * Accumulates fixed-size records into an in-memory buffer and flushes whole
 * shards to disk. Callers write directly into the buffer via nextSlot()/commit()
 * to avoid per-record allocations.
 */
export class ShardWriter {
  private buf: Uint8Array;
  private filled = 0;
  private shardIndex = 0;
  readonly shards: ShardInfo[] = [];
  total = 0;

  constructor(
    private readonly dir: string,
    private readonly prefix: string,
    private readonly recordsPerShard: number,
    private readonly recordSize: number = RECORD_SIZE,
  ) {
    fs.mkdirSync(dir, { recursive: true });
    this.buf = new Uint8Array(recordsPerShard * recordSize);
  }

  /** The buffer + offset for the next record to write. */
  nextSlot(): { buf: Uint8Array; offset: number } {
    return { buf: this.buf, offset: this.filled * this.recordSize };
  }

  /** Mark the slot from nextSlot() as written; flushes a shard when full. */
  commit(): void {
    this.filled += 1;
    this.total += 1;
    if (this.filled === this.recordsPerShard) this.flush();
  }

  private flush(): void {
    if (this.filled === 0) return;
    const file = `${this.prefix}-${String(this.shardIndex).padStart(4, '0')}.bin`;
    fs.writeFileSync(
      path.join(this.dir, file),
      this.buf.subarray(0, this.filled * this.recordSize),
    );
    this.shards.push({ file, count: this.filled });
    this.shardIndex += 1;
    this.filled = 0;
  }

  /** Flush any remaining records. */
  close(): void {
    this.flush();
  }
}
