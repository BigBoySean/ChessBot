import { parseFen } from './fen';
import { HALFMOVE_NORM, INPUT_SIZE, NUM_PLANES, PLANE, type EncPosition } from './types';

/**
 * Fill an input-plane buffer (length {@link INPUT_SIZE}) from a position.
 *
 * Layout is [square][plane] with square = rank * 8 + file, i.e. element
 * `out[sq * NUM_PLANES + plane]`. Fed to a tensor of shape [batch, 8, 8, 19],
 * this matches element [b, rank, file, plane] — the same square indexing the
 * policy head uses. The caller may reuse a buffer; it is zeroed here.
 */
export function fillPlanes(pos: EncPosition, out: Float32Array): void {
  out.fill(0);

  // 12 piece-presence planes.
  for (let sq = 0; sq < 64; sq++) {
    const code = pos.board[sq]!;
    if (code === 0) continue;
    const plane = code <= 6 ? PLANE.WHITE_PIECES + (code - 1) : PLANE.BLACK_PIECES + (code - 7);
    out[sq * NUM_PLANES + plane] = 1;
  }

  // Side to move (whole plane = 1 when white to move).
  if (pos.whiteToMove) {
    for (let sq = 0; sq < 64; sq++) out[sq * NUM_PLANES + PLANE.SIDE_TO_MOVE] = 1;
  }

  // Castling rights (each whole plane = 1 when the right exists).
  const fillPlane = (plane: number) => {
    for (let sq = 0; sq < 64; sq++) out[sq * NUM_PLANES + plane] = 1;
  };
  if (pos.castling.K) fillPlane(PLANE.CASTLE_K);
  if (pos.castling.Q) fillPlane(PLANE.CASTLE_Q);
  if (pos.castling.k) fillPlane(PLANE.CASTLE_k);
  if (pos.castling.q) fillPlane(PLANE.CASTLE_q);

  // En-passant target square.
  if (pos.epSquare >= 0) out[pos.epSquare * NUM_PLANES + PLANE.EN_PASSANT] = 1;

  // Halfmove clock, normalized and clamped to [0, 1].
  const hm = Math.min(pos.halfmove, HALFMOVE_NORM) / HALFMOVE_NORM;
  if (hm > 0) {
    for (let sq = 0; sq < 64; sq++) out[sq * NUM_PLANES + PLANE.HALFMOVE] = hm;
  }
}

/** Encode a FEN into a fresh input-plane buffer. */
export function encodeBoard(fen: string): Float32Array {
  const out = new Float32Array(INPUT_SIZE);
  fillPlanes(parseFen(fen), out);
  return out;
}
