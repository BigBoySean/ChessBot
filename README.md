# ChessBot

A polished, customizable chess app whose opponent is a neural network trained with
supervised pretraining and self-play reinforcement learning. The ML system is the
centerpiece; the app around it is built to be a pleasure to use.

The project is built in phases, each shippable on its own.

| Phase | Scope                                                 | Status      |
| ----- | ----------------------------------------------------- | ----------- |
| 1     | Interactive, beautiful board (human vs human)         | ✅ complete |
| 2     | Neural network: architecture + supervised pretraining | planned     |
| 3     | MCTS + NN: playable bot                               | planned     |
| 4     | Self-play reinforcement learning                      | planned     |
| 5     | Game review (Stockfish-WASM)                          | planned     |
| 6     | ML-powered extras                                     | planned     |

## Phase 1 features

- Custom SVG board and pieces — fully responsive, scales from phone to desktop.
- Drag-and-drop **and** click-to-move (pointer events; identical on touch/mouse).
- Smooth move animation, last-move highlight, check glow, legal-move dots.
- Promotion picker, pre-moves, board flip, right-click arrows & square highlights.
- Move history (PGN) with click-to-jump, undo/redo, navigation, keyboard arrows.
- Captured pieces with material advantage; new game / resign / draw.
- Import/export PGN, copy/paste FEN, download PGN, shareable `#fen`/`#pgn` links.
- Live, no-reload theming: 3 board themes, 2 piece sets, all via CSS variables.
- Synthesized sound effects, full settings (coordinates, hints, animations, sound).
- Auto-detected draws (50-move, threefold, insufficient material), stalemate, mate.

## Getting started

Requires a current LTS Node (20+).

```bash
npm install
npm run dev        # start the dev server
```

### Scripts

| Command              | Description                   |
| -------------------- | ----------------------------- |
| `npm run dev`        | Vite dev server               |
| `npm run build`      | Type-check + production build |
| `npm run preview`    | Preview the production build  |
| `npm test`           | Run the unit tests (Vitest)   |
| `npm run test:watch` | Watch-mode tests              |
| `npm run typecheck`  | TypeScript, no emit           |
| `npm run lint`       | ESLint                        |
| `npm run format`     | Prettier (write)              |

## Project structure

```
src/
  board/      SVG board, pieces, animation, pointer interaction
  themes/     Board themes + piece sets (swappable, registry-driven)
  game/       Pure game logic (chess.js wrapper) — no React
  ml/         Encoding, model, MCTS, inference, bot (Phase 2+)
  analysis/   Stockfish-WASM wrapper, review only (Phase 5)
  ui/         Panels, controls, modals
  store/      Zustand stores
  lib/        Framework-agnostic helpers (squares, sound, clipboard)
scripts/      Node training pipeline (Phase 2+)
public/       Static assets, versioned model weights
```

See [`NOTES.md`](./NOTES.md) for architectural decisions and reasoning.
