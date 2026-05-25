# Engineering notes

Non-obvious decisions and the reasoning behind them. Updated as the project grows.

## Phase 1 — board & app shell

### Theming is runtime CSS variables, never hardcoded colors

Every themeable board color is a CSS custom property on `:root` (`--board-light`,
`--board-dark`, …). The board component reads these variables only; it never
imports a theme or a color. `applyThemeColors()` (in `src/themes/registry.ts`)
writes the active theme's colors onto the root element, so switching themes is
instant and needs no re-render of the board and no reload.

Adding a board theme or piece set is a **single-file change**: author the file in
`src/themes/boards` or `src/themes/pieces`, then add it to the arrays in
`registry.ts`. Nothing else in the app references themes by id.

Board themes and the piece set are **independent** settings. A theme declares a
default `pieceSet`, but the user's piece-set choice is a separate persisted
setting so the two controls don't fight each other.

### Pieces are inline SVG, generated from shapes + a palette

Piece sets ship as inline SVG markup (no external `.svg` files, no sprite sheet,
no third-party piece art). Each set authors six color-agnostic shape functions and
renders them through a small palette to produce the 12 glyphs. This keeps pieces
crisp at any size, makes them trivially themeable, avoids 24 network requests, and
keeps the repo free of any third-party art/attribution.

### Hybrid board rendering: SVG graphics + HTML pieces

The board background, square highlights, check glow, legal-move dots,
coordinates and arrows are one SVG with `viewBox="0 0 8 8"` (everything in square
units). Pieces are absolutely-positioned **HTML** elements layered on top, moved
with CSS `transform: translate(col*100%, row*100%)`.

Rationale: SVG is ideal for crisp board graphics and arrows; HTML transforms give
the smoothest, most predictable drag + slide animation. Pieces have
`pointer-events: none`; all interaction is handled on the board wrapper by
converting pointer coordinates to a square (`squareAtPoint`). This mirrors how
mature web boards work and keeps hit-testing orientation-aware and simple.

### Piece identity tracking for animation

To animate a move (slide, not teleport) React must keep the same DOM node for the
moving piece. `usePieceTracking` assigns each piece a stable id that follows it
across positions. It reconciles using the last move: the piece arriving on
`lastMove.to` inherits the id from `lastMove.from` (and the castling rook is moved
too); promotions keep the id while the glyph changes. Stationary pieces keep their
id by same-square match.

Trade-off: only **forward, single-ply** moves animate. Take-backs and multi-ply
jumps reassign ids by square (instant, no slide). That's an acceptable
simplification for Phase 1 — normal play animates correctly. Implemented with the
React "adjust state during render" pattern (no refs read during render).

### Game model: a cursor over the mainline

`ChessGame` wraps chess.js and keeps the internal instance in sync with a `cursor`
into the mainline move list. Undo/redo move the cursor (the mainline is retained
so redo works); making a move from a past ply truncates the future. This gives
take-backs, redo, and click-to-jump in the move list from one model. `ChessGame`,
`src/game`, and `src/lib/squares` contain **zero React** so they stay portable and
unit-testable (a requirement that extends to `ml/` and `analysis/` in later
phases).

### State: snapshot pattern

The `ChessGame` instance lives in the game store but is not itself reactive.
Each action mutates it, then writes a fresh derived **snapshot** (fen, turn,
placements, history, status, captured material, …) into the store. Components
subscribe to the primitive snapshot fields, so renders are cheap and predictable.

### Sound is synthesized, not sampled

Move/capture/check/castle/promote/end/start cues are generated with the Web Audio
API (`src/lib/sound.ts`). No audio files to bundle, license, or attribute. The
`AudioContext` is created lazily on the first cue to satisfy autoplay policies.
The game store emits a `soundCue` with an incrementing id; an effect in `App`
plays it, so stores stay decoupled from audio.

### Material balance vs captured icons

Captured-piece icons are derived from the move history (exact, promotion-safe).
The numeric advantage (`+N`) is computed from the **current board** material so it
stays correct after promotions (e.g. a promoted queen shows `+8`/`+9`, not a
phantom captured pawn).

### Pre-moves

Selecting/dragging a piece of the side **not** to move queues a pre-move. After
the opponent's move completes, the store attempts it; if legal it plays
immediately, otherwise it's discarded (lichess behavior). Most useful versus the
bot in Phase 3, but wired now.

### Deep links

`#fen=<FEN>` or `#pgn=<PGN>` in the URL loads a position/game on startup
(shareable links; also handy for testing dynamic states). Applied on mount only.

## Environment

Node is installed per-user under `~/.local` (no root on this machine) and exposed
via `~/.local/bin` symlinks. Any current LTS Node (20+) works.
