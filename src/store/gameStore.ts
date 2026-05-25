import { create } from 'zustand';
import { ChessGame, type MoveInput } from '@/game/chessGame';
import type {
  CapturedMaterial,
  Color,
  GameStatus,
  MoveInfo,
  PlacedPiece,
  Square,
} from '@/game/types';
import type { Orientation } from '@/lib/squares';
import type { SoundCue } from '@/lib/sound';

export interface Premove {
  from: Square;
  to: Square;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

interface GameDerived {
  fen: string;
  turn: Color;
  placements: PlacedPiece[];
  history: MoveInfo[];
  ply: number;
  totalPlies: number;
  atStart: boolean;
  atEnd: boolean;
  lastMove: MoveInfo | null;
  checkSquare: Square | null;
  status: GameStatus;
  captured: CapturedMaterial;
}

interface GameStore extends GameDerived {
  game: ChessGame;
  orientation: Orientation;
  premove: Premove | null;
  /** Latest sound to play; `id` increments so effects can react to repeats. */
  soundCue: { cue: SoundCue; id: number } | null;

  playMove: (input: MoveInput) => boolean;
  undo: () => void;
  redo: () => void;
  goToPly: (n: number) => void;
  goToStart: () => void;
  goToEnd: () => void;
  newGame: (fen?: string) => void;
  resign: (color: Color) => void;
  agreeDraw: () => void;
  flipBoard: () => void;
  setOrientation: (o: Orientation) => void;
  setPremove: (p: Premove) => void;
  clearPremove: () => void;
  loadPgn: (pgn: string) => boolean;
  loadFen: (fen: string) => boolean;
}

let soundId = 0;
const nextSound = (cue: SoundCue) => ({ cue, id: ++soundId });

function derive(game: ChessGame): GameDerived {
  return {
    fen: game.fen,
    turn: game.turn,
    placements: game.placements(),
    history: game.history(),
    ply: game.ply,
    totalPlies: game.totalPlies,
    atStart: game.atStart,
    atEnd: game.atEnd,
    lastMove: game.lastMove(),
    checkSquare: game.checkSquare(),
    status: game.status(),
    captured: game.capturedMaterial(),
  };
}

function cueForMove(game: ChessGame, move: MoveInfo): SoundCue {
  if (game.status().over) return 'game-end';
  if (game.inCheck()) return 'check';
  if (move.flags.includes('p')) return 'promote';
  if (move.flags.includes('k') || move.flags.includes('q')) return 'castle';
  if (move.captured || move.flags.includes('e')) return 'capture';
  return 'move';
}

export const useGame = create<GameStore>()((set, get) => {
  const initial = new ChessGame();
  return {
    game: initial,
    orientation: 'white',
    premove: null,
    soundCue: null,
    ...derive(initial),

    playMove: (input) => {
      const { game, premove } = get();
      const move = game.move(input);
      if (!move) return false;

      let cue = cueForMove(game, move);

      // Execute a queued pre-move if it is now legal for the side to move.
      if (premove) {
        const pm = game.move({ ...premove });
        if (pm) cue = cueForMove(game, pm);
      }

      set({ ...derive(game), premove: null, soundCue: nextSound(cue) });
      return true;
    },

    undo: () => {
      const { game } = get();
      if (game.undo()) set({ ...derive(game), premove: null });
    },

    redo: () => {
      const { game } = get();
      if (game.redo()) set({ ...derive(game) });
    },

    goToPly: (n) => {
      const { game } = get();
      game.goToPly(n);
      set({ ...derive(game) });
    },

    goToStart: () => {
      const { game } = get();
      game.goToStart();
      set({ ...derive(game) });
    },

    goToEnd: () => {
      const { game } = get();
      game.goToEnd();
      set({ ...derive(game) });
    },

    newGame: (fen) => {
      const game = fen ? ChessGame.fromFen(fen) : new ChessGame();
      set({ game, premove: null, ...derive(game), soundCue: nextSound('start') });
    },

    resign: (color) => {
      const { game } = get();
      game.resign(color);
      set({ ...derive(game), premove: null, soundCue: nextSound('game-end') });
    },

    agreeDraw: () => {
      const { game } = get();
      game.drawAgreed();
      set({ ...derive(game), premove: null, soundCue: nextSound('game-end') });
    },

    flipBoard: () => set((s) => ({ orientation: s.orientation === 'white' ? 'black' : 'white' })),
    setOrientation: (o) => set({ orientation: o }),

    setPremove: (p) => set({ premove: p }),
    clearPremove: () => set({ premove: null }),

    loadPgn: (pgn) => {
      try {
        const game = ChessGame.fromPgn(pgn);
        set({ game, premove: null, ...derive(game) });
        return true;
      } catch {
        return false;
      }
    },

    loadFen: (fen) => {
      try {
        const game = ChessGame.fromFen(fen);
        set({ game, premove: null, ...derive(game), soundCue: nextSound('start') });
        return true;
      } catch {
        return false;
      }
    },
  };
});
