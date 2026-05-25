import { fileOf, isPawnCode, nameFromSq, rankOf, sqFromName } from './fen';
import { NUM_MOVE_PLANES, type DecodedMove } from './types';

/**
 * AlphaZero 8x8x73 move encoding. For each from-square, 73 planes:
 *   0..55  queen moves: 8 directions x 7 distances
 *   56..63 knight moves: 8 offsets
 *   64..72 underpromotions: 3 file-deltas x 3 pieces (knight, bishop, rook)
 *
 * Queen promotions are encoded as ordinary "queen" moves (the implicit default);
 * decodeMove re-adds promotion='q' when a pawn reaches the last rank that way.
 * Castling is the king's 2-square horizontal move, a normal queen move.
 *
 * policyIndex = fromSquare * 73 + plane.
 */

// (dRank, dFile), order: N, NE, E, SE, S, SW, W, NW.
const QUEEN_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

// (dRank, dFile) for the 8 knight moves.
const KNIGHT_DIRS: ReadonlyArray<readonly [number, number]> = [
  [2, 1],
  [1, 2],
  [-1, 2],
  [-2, 1],
  [-2, -1],
  [-1, -2],
  [1, -2],
  [2, -1],
];

const UNDERPROMO_PIECES = ['n', 'b', 'r'] as const;

const QUEEN_PLANES = 56; // 0..55
const KNIGHT_PLANES = 8; // 56..63
const UNDERPROMO_BASE = QUEEN_PLANES + KNIGHT_PLANES; // 64

const sign = (n: number): number => (n > 0 ? 1 : n < 0 ? -1 : 0);

interface MoveLike {
  from: string;
  to: string;
  promotion?: string;
}

/** Encode a (legal) move into its policy index 0..4671. Throws if not representable. */
export function encodeMove(move: MoveLike): number {
  const from = sqFromName(move.from);
  const to = sqFromName(move.to);
  const dRank = rankOf(to) - rankOf(from);
  const dFile = fileOf(to) - fileOf(from);

  // Underpromotion (knight/bishop/rook). Queen promotions fall through to queen moves.
  if (move.promotion && move.promotion !== 'q') {
    const pieceIndex = UNDERPROMO_PIECES.indexOf(
      move.promotion as (typeof UNDERPROMO_PIECES)[number],
    );
    if (pieceIndex < 0) throw new Error(`Bad promotion: ${move.promotion}`);
    const dirIndex = dFile + 1; // -1,0,1 -> 0,1,2
    if (dirIndex < 0 || dirIndex > 2) throw new Error(`Bad promotion file delta: ${dFile}`);
    return from * NUM_MOVE_PLANES + UNDERPROMO_BASE + dirIndex * 3 + pieceIndex;
  }

  // Knight move.
  const knightIdx = KNIGHT_DIRS.findIndex(([r, f]) => r === dRank && f === dFile);
  if (knightIdx >= 0) {
    return from * NUM_MOVE_PLANES + QUEEN_PLANES + knightIdx;
  }

  // Sliding / queen move (also pawns, king, castling, queen promotions).
  const dist = Math.max(Math.abs(dRank), Math.abs(dFile));
  const dirIdx = QUEEN_DIRS.findIndex(([r, f]) => r === sign(dRank) && f === sign(dFile));
  if (dirIdx < 0 || dist < 1 || dist > 7) {
    throw new Error(`Unrepresentable move ${move.from}${move.to}`);
  }
  return from * NUM_MOVE_PLANES + dirIdx * 7 + (dist - 1);
}

/**
 * Decode a policy index back into a move. `board` is the 64-code board (from
 * {@link EncPosition.board}) and is used only to re-add queen promotions when a
 * pawn reaches the last rank. Returns null for an off-board / invalid index.
 */
export function decodeMove(index: number, board: Uint8Array): DecodedMove | null {
  const from = Math.floor(index / NUM_MOVE_PLANES);
  const plane = index % NUM_MOVE_PLANES;
  const fr = rankOf(from);
  const ff = fileOf(from);

  let tr: number;
  let tf: number;
  let promotion: DecodedMove['promotion'];

  if (plane >= UNDERPROMO_BASE) {
    const u = plane - UNDERPROMO_BASE;
    const dirIndex = Math.floor(u / 3);
    const pieceIndex = u % 3;
    tf = ff + (dirIndex - 1);
    if (fr === 6) tr = 7;
    else if (fr === 1) tr = 0;
    else return null; // underpromotion only from rank 7 (white) or rank 2 (black)
    promotion = UNDERPROMO_PIECES[pieceIndex];
  } else if (plane >= QUEEN_PLANES) {
    const [dr, df] = KNIGHT_DIRS[plane - QUEEN_PLANES]!;
    tr = fr + dr;
    tf = ff + df;
  } else {
    const dirIdx = Math.floor(plane / 7);
    const dist = (plane % 7) + 1;
    const [ur, uf] = QUEEN_DIRS[dirIdx]!;
    tr = fr + ur * dist;
    tf = ff + uf * dist;
  }

  if (tr < 0 || tr > 7 || tf < 0 || tf > 7) return null;
  const to = tr * 8 + tf;

  // Implicit queen promotion: a pawn reaching its last rank via a queen move.
  if (promotion === undefined) {
    const code = board[from]!;
    if (isPawnCode(code) && ((code === 1 && tr === 7) || (code === 7 && tr === 0))) {
      promotion = 'q';
    }
  }

  const result: DecodedMove = { from: nameFromSq(from), to: nameFromSq(to) };
  if (promotion) result.promotion = promotion;
  return result;
}
