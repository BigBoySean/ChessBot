import { describe, expect, it } from 'vitest';
import { parseFen } from './fen';
import { encodeBoard } from './planes';
import { RECORD_SIZE, readRecord, recordToPlanes, writeRecord } from './record';
import { INPUT_SIZE } from './types';

const FENS = [
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  '4k3/8/8/3pP3/8/8/8/4K3 w - d6 7 1',
  'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R b kq - 5 5',
];

describe('compact record', () => {
  it('round-trips position and targets through write/read', () => {
    for (const [i, fen] of FENS.entries()) {
      const pos = parseFen(fen);
      const buf = new Uint8Array(RECORD_SIZE);
      const moveIndex = 100 * i + 7;
      const value = (i % 3) - 1; // -1, 0, 1
      writeRecord(buf, 0, pos, moveIndex, value);
      const rec = readRecord(buf, 0);

      expect(Array.from(rec.pos.board)).toEqual(Array.from(pos.board));
      expect(rec.pos.whiteToMove).toBe(pos.whiteToMove);
      expect(rec.pos.castling).toEqual(pos.castling);
      expect(rec.pos.epSquare).toBe(pos.epSquare);
      expect(rec.pos.halfmove).toBe(pos.halfmove);
      expect(rec.moveIndex).toBe(moveIndex);
      expect(rec.value).toBe(value);
    }
  });

  it('expands to identical planes as encodeBoard (the inference path)', () => {
    for (const fen of FENS) {
      const pos = parseFen(fen);
      const buf = new Uint8Array(RECORD_SIZE);
      writeRecord(buf, 0, pos, 0, 0);
      const fromRecord = new Float32Array(INPUT_SIZE);
      recordToPlanes(buf, 0, fromRecord);
      expect(Array.from(fromRecord)).toEqual(Array.from(encodeBoard(fen)));
    }
  });

  it('packs records back-to-back at arbitrary offsets', () => {
    const pos = parseFen(FENS[2]!);
    const buf = new Uint8Array(RECORD_SIZE * 3);
    writeRecord(buf, RECORD_SIZE * 2, pos, 4671, 1);
    const rec = readRecord(buf, RECORD_SIZE * 2);
    expect(rec.moveIndex).toBe(4671);
    expect(rec.value).toBe(1);
    expect(rec.pos.epSquare).toBe(pos.epSquare);
  });
});
