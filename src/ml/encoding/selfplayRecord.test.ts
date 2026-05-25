import { describe, expect, it } from 'vitest';
import { parseFen } from './fen';
import { encodeBoard } from './planes';
import { recordToPlanes } from './record';
import {
  SP_RECORD_SIZE,
  writeSelfPlayRecord,
  readSelfPlayValue,
  readSelfPlayDist,
} from './selfplayRecord';
import { INPUT_SIZE } from './types';

const FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R b kq - 5 5';

describe('self-play record', () => {
  it('reuses the board encoding (recordToPlanes matches encodeBoard)', () => {
    const buf = new Uint8Array(SP_RECORD_SIZE);
    writeSelfPlayRecord(buf, 0, parseFen(FEN), [{ index: 100, weight: 1 }], 0);
    const planes = new Float32Array(INPUT_SIZE);
    recordToPlanes(buf, 0, planes);
    expect(Array.from(planes)).toEqual(Array.from(encodeBoard(FEN)));
  });

  it('round-trips value and a renormalized visit distribution', () => {
    const buf = new Uint8Array(SP_RECORD_SIZE * 2);
    const dist = [
      { index: 1234, weight: 0.6 },
      { index: 56, weight: 0.3 },
      { index: 4000, weight: 0.1 },
    ];
    writeSelfPlayRecord(buf, SP_RECORD_SIZE, parseFen(FEN), dist, -1);

    expect(readSelfPlayValue(buf, SP_RECORD_SIZE)).toBe(-1);
    const back = readSelfPlayDist(buf, SP_RECORD_SIZE);
    expect(back.map((e) => e.index)).toEqual([1234, 56, 4000]);
    // Weights are quantized to uint8 then renormalized; check they're close.
    expect(back[0]!.weight).toBeCloseTo(0.6, 1);
    expect(back.reduce((a, e) => a + e.weight, 0)).toBeCloseTo(1, 5);
  });

  it('caps the distribution at SP_MAX_DIST entries', () => {
    const buf = new Uint8Array(SP_RECORD_SIZE);
    const dist = Array.from({ length: 40 }, (_, i) => ({ index: i, weight: 1 / 40 }));
    writeSelfPlayRecord(buf, 0, parseFen(FEN), dist, 1);
    expect(readSelfPlayDist(buf, 0).length).toBe(24);
  });
});
