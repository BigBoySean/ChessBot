import { describe, expect, it } from 'vitest';
import { ChessGame } from './chessGame';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('ChessGame — basics', () => {
  it('starts from the initial position', () => {
    const g = new ChessGame();
    expect(g.fen).toBe(START);
    expect(g.turn).toBe('w');
    expect(g.ply).toBe(0);
    expect(g.atStart).toBe(true);
    expect(g.atEnd).toBe(true);
    expect(g.history()).toHaveLength(0);
  });

  it('applies a legal move and updates derived state', () => {
    const g = new ChessGame();
    const move = g.move({ from: 'e2', to: 'e4' });
    expect(move?.san).toBe('e4');
    expect(g.turn).toBe('b');
    expect(g.ply).toBe(1);
    expect(g.lastMove()).toMatchObject({ from: 'e2', to: 'e4' });
    expect(g.history().map((m) => m.san)).toEqual(['e4']);
  });

  it('rejects an illegal move without mutating state', () => {
    const g = new ChessGame();
    expect(g.move({ from: 'e2', to: 'e5' })).toBeNull();
    expect(g.fen).toBe(START);
    expect(g.ply).toBe(0);
  });

  it('accepts SAN input', () => {
    const g = new ChessGame();
    expect(g.move('Nf3')?.san).toBe('Nf3');
  });
});

describe('ChessGame — navigation', () => {
  it('undoes and redoes while preserving the mainline', () => {
    const g = new ChessGame();
    g.move({ from: 'e2', to: 'e4' });
    g.move({ from: 'e7', to: 'e5' });
    expect(g.ply).toBe(2);

    expect(g.undo()).toBe(true);
    expect(g.ply).toBe(1);
    expect(g.turn).toBe('b');
    expect(g.totalPlies).toBe(2); // mainline retained for redo

    expect(g.redo()).toBe(true);
    expect(g.ply).toBe(2);
    expect(g.turn).toBe('w');
  });

  it('truncates the future when a new move is made from a past ply', () => {
    const g = new ChessGame();
    g.move({ from: 'e2', to: 'e4' });
    g.move({ from: 'e7', to: 'e5' });
    g.goToPly(1);
    g.move({ from: 'c7', to: 'c5' }); // diverge
    expect(g.totalPlies).toBe(2);
    expect(g.history().map((m) => m.san)).toEqual(['e4', 'c5']);
  });

  it('jumps to arbitrary plies', () => {
    const g = new ChessGame();
    ['e4', 'e5', 'Nf3', 'Nc6'].forEach((m) => g.move(m));
    g.goToStart();
    expect(g.fen).toBe(START);
    g.goToEnd();
    expect(g.ply).toBe(4);
  });
});

describe('ChessGame — status detection', () => {
  it('detects checkmate (fool’s mate)', () => {
    const g = new ChessGame();
    ['f3', 'e5', 'g4', 'Qh4#'].forEach((m) => g.move(m));
    const s = g.status();
    expect(s.over).toBe(true);
    expect(s.termination).toBe('checkmate');
    expect(s.winner).toBe('b');
    expect(s.result).toBe('0-1');
  });

  it('detects stalemate', () => {
    const g = ChessGame.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(g.status()).toMatchObject({ over: true, termination: 'stalemate', result: '1/2-1/2' });
  });

  it('records resignation', () => {
    const g = new ChessGame();
    g.move('e4');
    g.resign('b');
    expect(g.status()).toMatchObject({
      over: true,
      termination: 'resign',
      winner: 'w',
      result: '1-0',
    });
    // No further moves accepted once resigned.
    expect(g.move('e5')).toBeNull();
  });
});

describe('ChessGame — captured material', () => {
  it('tracks captures and balance', () => {
    const g = new ChessGame();
    ['e4', 'd5', 'exd5'].forEach((m) => g.move(m));
    let cap = g.capturedMaterial();
    expect(cap.byWhite).toEqual(['p']);
    expect(cap.byBlack).toEqual([]);
    expect(cap.balance).toBe(1);

    g.move('Qxd5');
    cap = g.capturedMaterial();
    expect(cap.byBlack).toEqual(['p']);
    expect(cap.balance).toBe(0);
  });

  it('reflects promotions in the balance', () => {
    const g = ChessGame.fromFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    g.move({ from: 'a7', to: 'a8', promotion: 'q' });
    expect(g.capturedMaterial().balance).toBe(9);
  });
});

describe('ChessGame — serialization', () => {
  it('round-trips PGN', () => {
    const g = new ChessGame();
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'].forEach((m) => g.move(m));
    const pgn = g.toPgn();

    const restored = ChessGame.fromPgn(pgn);
    expect(restored.history().map((m) => m.san)).toEqual(g.history().map((m) => m.san));
    expect(restored.fen).toBe(g.fen);
  });

  it('round-trips PGN with a custom starting FEN', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const g = ChessGame.fromFen(fen);
    g.move('Bb5');
    const pgn = g.toPgn();
    const restored = ChessGame.fromPgn(pgn);
    expect(restored.fen).toBe(g.fen);
    expect(restored.history().map((m) => m.san)).toEqual(['Bb5']);
  });

  it('encodes a decisive result without a natural terminal position', () => {
    const g = new ChessGame();
    g.move('e4');
    g.resign('b');
    const restored = ChessGame.fromPgn(g.toPgn());
    expect(restored.status()).toMatchObject({ over: true, result: '1-0' });
  });

  it('validates FENs', () => {
    expect(ChessGame.isValidFen(START)).toBe(true);
    expect(ChessGame.isValidFen('not a fen')).toBe(false);
    expect(() => ChessGame.fromFen('garbage')).toThrow();
  });
});
