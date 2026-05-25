import { NUM_PLANES, PLANE, HALFMOVE_NORM, type EncPosition } from './types';

/**
 * Compact 70-byte training record (board + metadata + target). We store this
 * rather than full one-hot tensors: ~70 bytes vs ~23 KB per position keeps the
 * full 500k-game dataset well under the disk budget, and expansion to planes is
 * a cheap array fill done in the data loader.
 *
 * Layout:
 *   0..63  board piece codes (sq = rank*8 + file)
 *   64     meta bits: 0=whiteToMove, 1=K, 2=Q, 3=k, 4=q (castling)
 *   65     en-passant square (255 = none)
 *   66     halfmove clock (clamped 0..255)
 *   67..68 move index (uint16 LE)
 *   69     value + 1  (0,1,2 for -1,0,+1)
 */
export const RECORD_SIZE = 70;

export interface TrainingRecord {
  pos: EncPosition;
  moveIndex: number;
  /** Game result from the side-to-move's perspective: -1, 0, or +1. */
  value: number;
}

/** Write the shared board+metadata bytes (0..66): board, castling/stm, ep, halfmove.
 *  Shared by the supervised record and the self-play record so `recordToPlanes`
 *  (which reads bytes 0..66) works on both. */
export function writeBoardMeta(out: Uint8Array, offset: number, pos: EncPosition): void {
  out.set(pos.board, offset);
  let meta = pos.whiteToMove ? 1 : 0;
  if (pos.castling.K) meta |= 2;
  if (pos.castling.Q) meta |= 4;
  if (pos.castling.k) meta |= 8;
  if (pos.castling.q) meta |= 16;
  out[offset + 64] = meta;
  out[offset + 65] = pos.epSquare >= 0 ? pos.epSquare : 255;
  out[offset + 66] = Math.min(pos.halfmove, 255);
}

export function writeRecord(
  out: Uint8Array,
  offset: number,
  pos: EncPosition,
  moveIndex: number,
  value: number,
): void {
  writeBoardMeta(out, offset, pos);
  out[offset + 67] = moveIndex & 0xff;
  out[offset + 68] = (moveIndex >> 8) & 0xff;
  out[offset + 69] = value + 1;
}

export function readRecord(buf: Uint8Array, offset = 0): TrainingRecord {
  const meta = buf[offset + 64]!;
  const ep = buf[offset + 65]!;
  return {
    pos: {
      board: buf.slice(offset, offset + 64),
      whiteToMove: (meta & 1) !== 0,
      castling: {
        K: (meta & 2) !== 0,
        Q: (meta & 4) !== 0,
        k: (meta & 8) !== 0,
        q: (meta & 16) !== 0,
      },
      epSquare: ep === 255 ? -1 : ep,
      halfmove: buf[offset + 66]!,
    },
    moveIndex: buf[offset + 67]! | (buf[offset + 68]! << 8),
    value: buf[offset + 69]! - 1,
  };
}

export const recordMoveIndex = (buf: Uint8Array, offset: number): number =>
  buf[offset + 67]! | (buf[offset + 68]! << 8);

export const recordValue = (buf: Uint8Array, offset: number): number => buf[offset + 69]! - 1;

/**
 * Expand a record's position directly into a planes buffer, allocation-free
 * (no intermediate EncPosition). Used in the training data loader hot path.
 */
export function recordToPlanes(buf: Uint8Array, offset: number, out: Float32Array): void {
  out.fill(0);

  for (let sq = 0; sq < 64; sq++) {
    const code = buf[offset + sq]!;
    if (code === 0) continue;
    const plane = code <= 6 ? PLANE.WHITE_PIECES + (code - 1) : PLANE.BLACK_PIECES + (code - 7);
    out[sq * NUM_PLANES + plane] = 1;
  }

  const meta = buf[offset + 64]!;
  const fillPlane = (plane: number) => {
    for (let sq = 0; sq < 64; sq++) out[sq * NUM_PLANES + plane] = 1;
  };
  if (meta & 1) fillPlane(PLANE.SIDE_TO_MOVE);
  if (meta & 2) fillPlane(PLANE.CASTLE_K);
  if (meta & 4) fillPlane(PLANE.CASTLE_Q);
  if (meta & 8) fillPlane(PLANE.CASTLE_k);
  if (meta & 16) fillPlane(PLANE.CASTLE_q);

  const ep = buf[offset + 65]!;
  if (ep !== 255) out[ep * NUM_PLANES + PLANE.EN_PASSANT] = 1;

  const hm = Math.min(buf[offset + 66]!, HALFMOVE_NORM) / HALFMOVE_NORM;
  if (hm > 0) {
    for (let sq = 0; sq < 64; sq++) out[sq * NUM_PLANES + PLANE.HALFMOVE] = hm;
  }
}
