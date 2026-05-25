import { describe, expect, it } from 'vitest';
import { encodeBoard } from './planes';
import { parseFen, sqFromName } from './fen';
import { INPUT_SIZE, NUM_PLANES, PLANE } from './types';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const at = (out: Float32Array, square: string, plane: number): number =>
  out[sqFromName(square) * NUM_PLANES + plane]!;

const planeSum = (out: Float32Array, plane: number): number => {
  let s = 0;
  for (let sq = 0; sq < 64; sq++) s += out[sq * NUM_PLANES + plane]!;
  return s;
};

describe('encodeBoard — starting position', () => {
  const out = encodeBoard(START);

  it('has the right buffer length', () => {
    expect(out).toHaveLength(INPUT_SIZE);
  });

  it('places white pawns and pieces on the correct planes', () => {
    for (const f of 'abcdefgh') expect(at(out, `${f}2`, PLANE.WHITE_PIECES + 0)).toBe(1); // pawns
    expect(at(out, 'a1', PLANE.WHITE_PIECES + 3)).toBe(1); // rook
    expect(at(out, 'd1', PLANE.WHITE_PIECES + 4)).toBe(1); // queen
    expect(at(out, 'e1', PLANE.WHITE_PIECES + 5)).toBe(1); // king
  });

  it('places black pieces on the black planes', () => {
    for (const f of 'abcdefgh') expect(at(out, `${f}7`, PLANE.BLACK_PIECES + 0)).toBe(1);
    expect(at(out, 'e8', PLANE.BLACK_PIECES + 5)).toBe(1);
  });

  it('has 32 piece markers total across the 12 piece planes', () => {
    let s = 0;
    for (let p = 0; p < 12; p++) s += planeSum(out, p);
    expect(s).toBe(32);
  });

  it('sets side-to-move and all castling planes, with no ep and zero halfmove', () => {
    expect(planeSum(out, PLANE.SIDE_TO_MOVE)).toBe(64);
    expect(planeSum(out, PLANE.CASTLE_K)).toBe(64);
    expect(planeSum(out, PLANE.CASTLE_Q)).toBe(64);
    expect(planeSum(out, PLANE.CASTLE_k)).toBe(64);
    expect(planeSum(out, PLANE.CASTLE_q)).toBe(64);
    expect(planeSum(out, PLANE.EN_PASSANT)).toBe(0);
    expect(planeSum(out, PLANE.HALFMOVE)).toBe(0);
  });
});

describe('encodeBoard — metadata cases', () => {
  it('encodes black-to-move, no castling, an ep target, and halfmove clock', () => {
    const out = encodeBoard('4k3/8/8/3pP3/8/8/8/4K3 w - d6 7 1');
    expect(planeSum(out, PLANE.SIDE_TO_MOVE)).toBe(64); // white to move
    expect(planeSum(out, PLANE.CASTLE_K)).toBe(0);
    expect(planeSum(out, PLANE.CASTLE_Q)).toBe(0);
    expect(at(out, 'd6', PLANE.EN_PASSANT)).toBe(1);
    expect(planeSum(out, PLANE.EN_PASSANT)).toBe(1);
    expect(at(out, 'a1', PLANE.HALFMOVE)).toBeCloseTo(0.07, 5);
    expect(at(out, 'e5', PLANE.WHITE_PIECES + 0)).toBe(1); // white pawn
    expect(at(out, 'd5', PLANE.BLACK_PIECES + 0)).toBe(1); // black pawn
  });

  it('zeroes the side-to-move plane when black is to move', () => {
    const out = encodeBoard('4k3/8/8/8/8/8/8/4K3 b - - 0 1');
    expect(planeSum(out, PLANE.SIDE_TO_MOVE)).toBe(0);
  });
});

describe('parseFen', () => {
  it('reads piece codes at the right squares', () => {
    const pos = parseFen(START);
    expect(pos.board[sqFromName('a1')]).toBe(4); // white rook
    expect(pos.board[sqFromName('e1')]).toBe(6); // white king
    expect(pos.board[sqFromName('e8')]).toBe(12); // black king
    expect(pos.board[sqFromName('e4')]).toBe(0); // empty
    expect(pos.whiteToMove).toBe(true);
    expect(pos.castling).toEqual({ K: true, Q: true, k: true, q: true });
    expect(pos.epSquare).toBe(-1);
  });
});
