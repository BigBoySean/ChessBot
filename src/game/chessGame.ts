import { Chess, DEFAULT_POSITION, validateFen } from 'chess.js';
import type { Color, Move, Square } from 'chess.js';
import {
  PIECE_VALUES,
  type CapturedMaterial,
  type GameStatus,
  type MoveInfo,
  type PlacedPiece,
} from './types';

export interface MoveInput {
  from: Square;
  to: Square;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

const ONGOING: GameStatus = { over: false, result: null, termination: null, winner: null };

function toMoveInfo(m: Move): MoveInfo {
  const info: MoveInfo = {
    from: m.from,
    to: m.to,
    san: m.san,
    color: m.color,
    piece: m.piece,
    flags: m.flags,
  };
  if (m.captured) info.captured = m.captured;
  if (m.promotion) info.promotion = m.promotion;
  return info;
}

/**
 * A mutable chess game with full move-list navigation (undo / redo / jump), PGN
 * and FEN round-tripping, and derived status. Pure logic — no React, no DOM.
 *
 * The internal chess.js instance always reflects the position at `cursor`. The
 * mainline is preserved when navigating back so redo works; making a new move
 * from a past position truncates the future.
 */
export class ChessGame {
  private chess: Chess;
  private mainline: Move[] = [];
  private cursor = 0;
  private startFen: string;
  private manualResult: GameStatus | null = null;

  constructor(fen: string = DEFAULT_POSITION) {
    this.startFen = fen;
    this.chess = new Chess(fen);
  }

  // ---- Position accessors --------------------------------------------------

  get fen(): string {
    return this.chess.fen();
  }

  get turn(): Color {
    return this.chess.turn();
  }

  get ply(): number {
    return this.cursor;
  }

  get totalPlies(): number {
    return this.mainline.length;
  }

  get atStart(): boolean {
    return this.cursor === 0;
  }

  get atEnd(): boolean {
    return this.cursor === this.mainline.length;
  }

  /** The full mainline as MoveInfo, independent of the current cursor. */
  history(): MoveInfo[] {
    return this.mainline.map(toMoveInfo);
  }

  /** The move that produced the current position, or null at the start. */
  lastMove(): MoveInfo | null {
    return this.cursor > 0 ? toMoveInfo(this.mainline[this.cursor - 1]!) : null;
  }

  placements(): PlacedPiece[] {
    const out: PlacedPiece[] = [];
    for (const row of this.chess.board()) {
      for (const cell of row) {
        if (cell) out.push({ square: cell.square, type: cell.type, color: cell.color });
      }
    }
    return out;
  }

  pieceAt(square: Square): PlacedPiece | null {
    const p = this.chess.get(square);
    return p ? { square, type: p.type, color: p.color } : null;
  }

  inCheck(): boolean {
    return this.chess.isCheck();
  }

  /** The square of the king currently in check, or null. */
  checkSquare(): Square | null {
    if (!this.chess.isCheck()) return null;
    const side = this.chess.turn();
    for (const row of this.chess.board()) {
      for (const cell of row) {
        if (cell && cell.type === 'k' && cell.color === side) return cell.square;
      }
    }
    return null;
  }

  /** Legal destination squares (verbose moves) from a given square. */
  legalMoves(square: Square): Move[] {
    return this.chess.moves({ square, verbose: true });
  }

  /** All legal moves in the current position. */
  allLegalMoves(): Move[] {
    return this.chess.moves({ verbose: true });
  }

  // ---- Mutation ------------------------------------------------------------

  /** Apply a move at the current cursor. Truncates any future. Returns null if illegal. */
  move(input: MoveInput | string): MoveInfo | null {
    if (this.manualResult) return null;
    let m: Move;
    try {
      m = this.chess.move(input);
    } catch {
      return null;
    }
    if (this.cursor < this.mainline.length) {
      this.mainline.length = this.cursor;
    }
    this.mainline.push(m);
    this.cursor += 1;
    return toMoveInfo(m);
  }

  /** Step back one ply (take-back). Keeps the move for redo. */
  undo(): boolean {
    if (this.cursor === 0) return false;
    this.chess.undo();
    this.cursor -= 1;
    return true;
  }

  /** Re-apply the next mainline ply. */
  redo(): boolean {
    if (this.cursor >= this.mainline.length) return false;
    this.chess.move(this.mainline[this.cursor]!);
    this.cursor += 1;
    return true;
  }

  goToPly(n: number): void {
    const target = Math.max(0, Math.min(n, this.mainline.length));
    this.chess = new Chess(this.startFen);
    for (let i = 0; i < target; i++) {
      this.chess.move(this.mainline[i]!);
    }
    this.cursor = target;
  }

  goToStart(): void {
    this.goToPly(0);
  }

  goToEnd(): void {
    this.goToPly(this.mainline.length);
  }

  resign(color: Color): void {
    const winner: Color = color === 'w' ? 'b' : 'w';
    this.manualResult = {
      over: true,
      result: winner === 'w' ? '1-0' : '0-1',
      termination: 'resign',
      winner,
    };
  }

  drawAgreed(): void {
    this.manualResult = {
      over: true,
      result: '1/2-1/2',
      termination: 'draw-agreed',
      winner: null,
    };
  }

  // ---- Status --------------------------------------------------------------

  status(): GameStatus {
    if (this.manualResult) return this.manualResult;
    const c = this.chess;
    if (c.isCheckmate()) {
      const winner: Color = c.turn() === 'w' ? 'b' : 'w';
      return {
        over: true,
        result: winner === 'w' ? '1-0' : '0-1',
        termination: 'checkmate',
        winner,
      };
    }
    if (c.isStalemate()) {
      return { over: true, result: '1/2-1/2', termination: 'stalemate', winner: null };
    }
    if (c.isInsufficientMaterial()) {
      return { over: true, result: '1/2-1/2', termination: 'insufficient', winner: null };
    }
    if (c.isThreefoldRepetition()) {
      return { over: true, result: '1/2-1/2', termination: 'threefold', winner: null };
    }
    // chess.js isDraw() also covers the 50-move rule.
    if (c.isDraw()) {
      return { over: true, result: '1/2-1/2', termination: 'fifty-move', winner: null };
    }
    return ONGOING;
  }

  capturedMaterial(): CapturedMaterial {
    const byWhite: MoveInfo['captured'][] = [];
    const byBlack: MoveInfo['captured'][] = [];
    for (let i = 0; i < this.cursor; i++) {
      const m = this.mainline[i]!;
      if (!m.captured) continue;
      if (m.color === 'w') byWhite.push(m.captured);
      else byBlack.push(m.captured);
    }
    const byValue = (a: string, b: string) =>
      PIECE_VALUES[a as keyof typeof PIECE_VALUES] - PIECE_VALUES[b as keyof typeof PIECE_VALUES];

    // Material balance from the actual board (promotion-accurate).
    let white = 0;
    let black = 0;
    for (const p of this.placements()) {
      const v = PIECE_VALUES[p.type];
      if (p.color === 'w') white += v;
      else black += v;
    }

    return {
      byWhite: byWhite.filter((x): x is NonNullable<typeof x> => Boolean(x)).sort(byValue),
      byBlack: byBlack.filter((x): x is NonNullable<typeof x> => Boolean(x)).sort(byValue),
      balance: white - black,
    };
  }

  // ---- Serialization -------------------------------------------------------

  toPgn(headers?: Record<string, string>): string {
    const tmp = new Chess(this.startFen);
    if (headers) {
      for (const [k, v] of Object.entries(headers)) tmp.setHeader(k, v);
    }
    if (this.startFen !== DEFAULT_POSITION) {
      tmp.setHeader('SetUp', '1');
      tmp.setHeader('FEN', this.startFen);
    }
    for (const m of this.mainline) {
      tmp.move({ from: m.from, to: m.to, promotion: m.promotion });
    }
    const status = this.status();
    if (status.result) tmp.setHeader('Result', status.result);
    return tmp.pgn();
  }

  static fromPgn(pgn: string): ChessGame {
    const tmp = new Chess();
    tmp.loadPgn(pgn); // throws on invalid
    const headers = tmp.getHeaders();
    const setupFen = headers.SetUp === '1' && headers.FEN ? headers.FEN : DEFAULT_POSITION;
    const moves = tmp.history({ verbose: true });

    const game = new ChessGame(setupFen);
    game.mainline = moves;
    game.cursor = moves.length;
    game.chess = new Chess(setupFen);
    for (const m of moves) game.chess.move({ from: m.from, to: m.to, promotion: m.promotion });

    // A decisive/draw result without a natural terminal position implies resignation
    // or an agreed draw; reflect it so status() reports correctly.
    const result: string | undefined = headers.Result;
    const natural = game.status().over;
    if (!natural && result && result !== '*') {
      if (result === '1/2-1/2') game.drawAgreed();
      else game.resign(result === '1-0' ? 'b' : 'w');
    }
    return game;
  }

  static fromFen(fen: string): ChessGame {
    const v = validateFen(fen);
    if (!v.ok) throw new Error(v.error ?? 'Invalid FEN');
    return new ChessGame(fen);
  }

  static isValidFen(fen: string): boolean {
    return validateFen(fen).ok;
  }
}
