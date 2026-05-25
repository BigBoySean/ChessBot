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

## Phase 2 — encoding, network, supervised pretraining

### Hardware (this machine) and wall-clock

- CPU-only: Intel i5-8265U (4C/8T, throttled ~1.6 GHz), **no CUDA GPU** (only Intel
  UHD 620, which tfjs can't use), ~7.4 GB RAM (~2 GB free during training).
- Training backend: `@tensorflow/tfjs-node` (CPU). `tfjs-node-gpu` is not usable here.
- Measured: the 1.58M-param model trains at **~3.1 s/batch (256)** on this CPU, i.e.
  ~44 min/epoch over ~220k positions. A full 500k-game × multi-epoch run is days here,
  so the committed model is a **reduced run** (the pipeline supports the full cap via
  flags for better hardware). Browser inference is far cheaper than training.

### Dataset

- Source: Lichess CC0 monthly dump **2026-04** (most recent complete month at build
  time; `lichess_db_standard_rated_2026-04.pgn.zst`, 29.3 GB compressed).
- Filter: rated **rapid + classical** only, **both players ≥ 2000**, decisive/draw
  result; draws included with value 0. Cap 500k games (configurable).
- Streamed and decoded on the fly via the system **`zstd` CLI** (`zstd -dc --long=31`),
  never fully decompressed to disk. Node's built-in zstd was unusable here: it rejects
  the dump's leading **skippable frame** and stops after the first 32 MiB **frame**
  (the dumps are multi-frame). The `zstd` CLI handles both; it's a system tool, not an
  npm dependency.
- Qualifying rate ≈ 0.8% of all games (mostly blitz/bullet/lower-rated are excluded).

### Storage: compact records, not tensors

Per position we store a **70-byte record** (64 board codes + metadata + move index +
value), not the expanded one-hot tensors. ~70 bytes vs ~23 KB/position keeps the full
500k-game set ~3 GB (well under 20 GB) and is gentle on RAM; the data loader expands
records to 8×8×19 planes on the fly (`recordToPlanes`, allocation-free). Train/val is
split **by game** (95/5, deterministic md5-of-movetext) so correlated positions don't
leak across the split.

### Encoding decisions (the ambiguous bits)

- Absolute board orientation (white pieces always on the same planes) + a side-to-move
  plane — per the spec, not POV-flipped.
- Square index `sq = rank*8 + file` (a1=0). Input planes are laid `[sq][plane]`, fed as
  `[8,8,19]`; the policy reshape `[8,8,73]` flattens to `from*73 + plane` — the **same
  index** `encodeMove` produces, so policy targets line up with the network output.
- Castling = the king's 2-square move (a normal "queen" move). **Queen promotions** are
  encoded as ordinary queen moves; `decodeMove` re-adds `promotion='q'` when a pawn
  reaches the last rank that way (needs the board, hence its `board` arg).
  Underpromotions (N/B/R) use the 9 dedicated planes (3 file-deltas × 3 pieces).
- Round-trip tested over every legal move from 50 random positions + explicit
  promotion/castling/en-passant positions.

### Network

The spec's policy head ("conv 32,1×1 → **dense** → softmax 4672") and its "~1.5M params"
target are mutually exclusive: that dense layer alone is ~9.6M params (→ ~10M total). We
chose (confirmed) a **convolutional** policy head (conv 32,1×1 → conv 73,1×1 → reshape →
softmax) and **128 channels × 5 blocks** to hit ~1.5M. Actual: **1,576,490** params
(~6 MB f32). Value head is as specified. The model definition is injected with `tf` so
the identical graph runs under tfjs-node (train) and browser tfjs (infer).

### Training

CE(policy) + MSE(value), equal weight; Adam lr 1e-3 with cosine decay to 1e-5; batch
256; early stopping patience 3 on val loss; checkpoint per epoch to
`public/models/model-v{N}/` and best to `model-best/`; metrics appended to
`data/training-metrics.jsonl`. Every script has a `--smoke` mode (~100 games, 1 epoch,
seconds). Validation computes CE/MSE/top-1 from a single forward pass.

### Node 24 / tooling shims

- `tfjs` 4.x calls `util.isNullOrUndefined`/`isNull`/`isArray`, which Node 24 removed —
  re-added on the real `util` singleton before any TF op (`scripts/tfnode.ts`,
  `src/test/setupTf.ts`). Not a dependency, just a compat shim.
- Training scripts are TypeScript that import bundler-style (extensionless) `src/`
  modules. They're compiled to **CommonJS** via `tsconfig.scripts.json` into
  `dist-scripts/` (with a `{"type":"commonjs"}` marker, since the package is ESM) and
  run with plain Node — no extra TS-runner dependency.

## Phase 3 — PUCT MCTS + playable bot

### Search

AlphaZero-style PUCT MCTS in `src/ml/mcts` (pure, no React). Selection
`argmax(Q + c_puct·P·sqrt(N_parent)/(1+N_child))`, c_puct 1.5. **Batched** leaf
collection with **virtual loss** so up to `batchSize` (16) distinct leaves are
gathered per round and evaluated in one NN call (the `ChessModel` queue coalesces
the per-leaf `evaluate()` promises). Negamax backup (each node stores Q from the
mover's perspective; selection uses it directly). Terminal nodes use game-rule
values (mate = −1, draw = 0). **Tree reuse**: `search()` reroots onto a matching
descendant (≤2 plies) so the subtree's visits carry over between moves.

The evaluator is injected, so the mocked-NN unit tests (`mcts.test.ts`) verify
search correctness independently of model quality: 5 mate-in-1 @100 sims, 5
mate-in-2 @400 sims, plus tree reuse / stalemate / checkmate / stop-signal. These
are the **gating** mate tests. `scripts/mate-test.ts` runs the **real** model and
_documents strength_ (see below).

### Worker + difficulty

MCTS runs inside the inference Web Worker alongside the NN (`go`/`analyze`/`stop`/
`reset` messages, progress events). Difficulties (`src/ml/bot/difficulty.ts`):
Beginner 50/τ1.0, Casual 200/τ0.5, Strong 600/τ0, Maximum 1500/τ0. Dirichlet noise
is **not** added in user play (Phase 4 self-play only). `ChessModel.predict` uses
async `tensor.data()` and the search yields to the event loop each batch, so `stop`
is processed promptly.

### Per-move time cap (hardware reality)

On this CPU-only machine each NN eval is ~27 ms, so 600 sims ≈ 16 s and 1500 ≈ 40 s
— the spec's 5 s target assumes a mid-range laptop / GPU. With the user's approval we
added `MOVE_TIME_CAP_MS` (6 s): search stops at the sim count **or** the time cap,
whichever comes first. On GPU/fast hardware it stays sim-bound (full strength); here
Strong returns in ~6 s (≈250 sims). WebGL is unavailable in the Firefox worker, so it
runs on the CPU backend.

### Bundle / lazy load

tfjs and the worker are a separate chunk (`inference.worker`, ~1.6 MB) fetched only
when the first bot game starts (`new Worker()` in `EngineClient`, created lazily via
`getEngine()`). The **initial bundle stays ~88 KB gzip** — the main thread imports
only types from the ML modules.

### Measured real-model strength (reduced 3000-game model)

mate-in-1 5/5; mate-in-2 ~32% even on real tactical positions at 400 sims; weak on
bare K+Q endgames (never seen in human games → overconfident wrong priors). This is
expected for a 1.5M-param net from a reduced supervised run; a longer training run
(the pipeline supports the full 500k cap) would raise this. Search correctness is
proven separately by the mocked-NN suite.

### UI

New-game modal (vs Human / vs Bot, difficulty, color, persisted). `BotController`
(headless) drives bot moves and a value-head eval bar. Thinking indicator (sims +
current best), hint button (analyze 200 sims → top 3), MCTS arrows (thickness ∝
visits, toggleable), and a resignation _offer_ (never auto-resign) when the engine
value stays ≥ 0.95 for the user's opponent over 3 moves.

## Phase 4 — self-play RL + personalization (local-first, sync-ready)

### Persistence layer (`src/persistence/`)

Local-first, designed so adding cloud sync later is "write a backend", not a rewrite.

- Every record is plain JSON with `id`, `updatedAt`, `schemaVersion`, `deviceId`.
- `Repository<T>` (get/list/upsert/delete/watch) → `BaseRepository` stamps meta on
  write, migrates on read, returns **immutable snapshots** (clones), emits change events.
- `StorageBackend` abstraction: `indexed-db.ts` is the _only_ file touching IndexedDB
  (via `idb`); `memory.ts` is the test/SSR backend. A cloud backend implements the same
  interface.
- Device boundary (full table in `sync-contract.md`): game history + UI settings are
  **device-local** (UI settings stay in the reactive zustand/localStorage store —
  routing them through async IndexedDB would lose instant updates); player model,
  position memory, and bot-brain settings are the **bot brain** that would sync.
- Schema-migration plumbing exists from v1 (per-store `SCHEMA_VERSION` vs IndexedDB
  `DB_VERSION` for store structure). The worker can't read localStorage, so the main
  thread injects `deviceId` via `setDeviceId()`.

### Self-play infrastructure (`scripts/`)

- `self-play.ts`: MCTS self-play with **Dirichlet noise** at root (α=0.3, ε=0.25) and the
  τ=1→0 temperature schedule; records the MCTS **visit distribution** (not just the played
  move) as the policy target.
- Self-play record reuses the Phase 2 board encoding (bytes 0..66, so `recordToPlanes`
  works) then stores value + a top-24 visit distribution; fixed 141 bytes for random
  access in the replay buffer.
- `replay-buffer.ts`: sliding window over the newest self-play positions.
- `rl-train.ts`: trains the current model on the buffer (lr 1e-4, soft policy target);
  saves `model-candidate`.
- `evaluate.ts`: candidate vs best (alternating colors, no noise); promotes only at ≥55%
  of **decisive** games (`shouldPromote`, unit-tested), else archives the candidate.
  Updates `public/models/manifest.json` on promotion.
- `train-loop.ts`: self-play → train → evaluate, logs to `data/training-log.jsonl`,
  handles SIGINT. Every script has `--smoke`.

### Model manifest & distribution

`public/models/manifest.json` declares `current` (the dir the app loads) + a `generation`
counter. The worker fetches the manifest and never hardcodes a version. Only `model-best/`

- `manifest.json` are committed; `model-v*` / `model-candidate` / `model-rejected-*` are
  gitignored (regenerable). The full smoke pipeline runs end-to-end in ~2 min.

### Hardware reality

A _full_ real cycle (50 self-play @200 sims → 1000 steps → 40 eval @200 sims) is ~6h on
this CPU (the spec's <2h assumes faster hardware). Real training is deferred to an
overnight run after Phase 4 is built and committed (a stable rollback point first).

### Personalization layer (`src/ml/personalization/`)

Three pure pieces (tf injected, no React/IndexedDB) plus an orchestrator and the worker glue:

- **Player model** (`playerModel.ts`): a tiny policy-only net (2 res blocks, 32 ch, ~50k
  params — an order of magnitude under the main net) that imitates _how this human plays_.
  Trained incrementally with `fit()` after each game on the human's own moves. Serializes
  to JSON-safe artifacts (`tf.io.withSaveHandler` + chunked base64) for the persistence
  layer; the ~150k spec estimate assumed a dense policy head — the conv head (same as the
  main net) is smaller, which is fine.
- **Position memory** (`positionMemory.ts`): after each game the worker re-analyzes the
  human's moves; where a move lost ≥0.3 value vs the engine best (`MoveStat.q` from the
  mover's POV), it stores the position + the **64-dim penultimate value-head embedding**.
  The embedding sub-model _shares_ the main net's layers (no extra weights) → never dispose
  it independently. Dedup by board+move hash; LRU-capped at 1000 by the repo.
- **Personalized search** (`mcts/personalized.ts`): a thin **evaluator decorator** (no
  change to the search itself). On the human's move it blends the base policy toward the
  player model (opponent modeling); it nudges a position's value toward the bot when the
  position resembles a recorded weakness (cosine ≥0.85), steering the human into trouble.
- **Orchestrator** (`personalizer.ts`): owns the models + memory cache, trains + records
  on `learnFromGame`, and emits search `hooks()` — but only once **active** (≥10 games)
  and enabled in settings.

Worker wiring keeps two trees: the **play** tree uses a dispatching evaluator (swapped to
the personalized wrapper per move; personalization is constant within a game so tree reuse
stays valid), while **analysis/learning** always uses a separate base-evaluator tree so
hints, the eval bar, and blunder detection stay objective. The worker can't read
localStorage, so the main thread injects `deviceId` in the `load` message; the worker's
profile writes (player model, position memory) go through the same repositories.

### Dashboard, lifecycle & portability (4.3)

- **Game lifecycle** (`PersistenceController`, headless): on game over it saves a
  `GameRecord` to history (device-local) and, for a personalized bot game, hands the PGN +
  human color to the worker's `learn`. The worker rebuilds the human's samples from the PGN
  (`humanSamplesFromPgn` — chess.js `before`/`lan`), so the main thread stays light.
- **Dashboard** (`ProfilePanel` + `profileStore`): games learned, weaknesses tracked, last
  loss, base-model generation (from the manifest), games in history; plus the personalize
  status (Off / warming up _n_/10 / adapting). Reads the repositories on the main thread
  (separate connection from the worker; refreshes after `learn` resolves).
- **Portability** (`profileExport.ts`): export/import the syncable bot brain (player model
  - position memory) as one JSON file — the same shape a cloud backend would move. Import
    re-stamps `deviceId`/`updatedAt` so records adopt the importing device.
- The **personalize toggle** lives in settings (zustand/localStorage, the device-local UI
  layer); it's passed to the worker per move and also gates `learn`. Default on, so the bot
  starts adapting automatically once it has seen 10 games.

A headless Firefox/Marionette boot check confirms the app still mounts with the new panel
and controllers (the persistence singleton now also runs on the main thread at import).

## Phase 5 — game review with Stockfish-WASM

The review engine is **Stockfish**, used purely as an objective oracle — entirely separate
from the playing bot (the NN). Two workers, two engines, no shared code path.

### Engine package & builds

- `stockfish` (nmrugg) **pinned at 18.0.7** — actively maintained NNUE builds, works in both
  Node and the browser. We ship the **lite** builds (~7 MB) not the full ones (~108 MB):
  far stronger than any human and a sane download. `stockfish.wasm` (2022) and
  `lila-stockfish-web` (lichess-specific glue) were the rejected alternatives.
- The engine files are copied from `node_modules/stockfish/bin` into `public/stockfish/` by a
  Vite plugin (`stockfishAssets` in `vite.config.ts`) at dev/build start. They're large
  regenerable binaries → **gitignored**, pinned via package.json (mirrors how only
  `model-best/` ships for the NN).

### Cross-origin isolation (required for multi-threaded SAB)

The multi-threaded engine needs `SharedArrayBuffer`, which needs the document to be
**cross-origin isolated**. Vite dev + preview send:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

**Production deployments MUST send these two headers** on the app's HTML (and the Phase 6
service worker must preserve them) or Stockfish silently falls back to single-threaded.
Verified in headless Firefox: with the headers, `crossOriginIsolated === true`, the
multi-threaded lite build loads, depth-18 analysis is ~0.7 s, mate-in-2 → `mate: 2`.

### Worker architecture

- `src/workers/stockfish.worker.ts` is the bridge: it spawns the raw engine file as a
  **nested** Web Worker (the nmrugg build behaves as a UCI worker on its own) and translates
  UCI text ↔ the typed protocol (`init`/`analyze`/`stop`/`multipv` → `ready`/`analysis`/`info`).
  All UCI parsing lives in the pure, unit-tested `src/analysis/uci.ts`.
- It prefers the multi-threaded lite build, **falling back to single-threaded** if init fails
  (e.g. not cross-origin isolated). Selection is by `crossOriginIsolated && SharedArrayBuffer`.
- Engine URLs are computed from `BASE_URL` on the main thread and passed in, so the nested
  worker resolves correctly under our relative `base: './'`.
- `src/analysis/stockfishClient.ts` mirrors `EngineClient` (lazy worker, promise-per-id);
  feature code never messages the worker directly.
- Centipawns are kept **side-to-move POV** (UCI native). Mates normalize to `±(10000 − plies)`
  with the `mate` distance preserved separately.

### Review engine & classification (5.2)

- `classifyMove.ts` and `cpToWinrate.ts` are pure and fully unit-tested. Classification
  works in **White-POV** centipawns; the mover's loss is `before − after` for White and
  `after − before` for Black (sign flip is the whole subtlety). Overrides, in order:
  `only_move` (forced, never a blunder) → `book` → `missed_mate` (had a forced mate, has
  none after) → cp-loss tiers.
- `reviewEngine.ts` takes its engine through injected `analyze`/`botAnalyze` callbacks, so
  it's decoupled from the worker and testable with a mock (orchestration) **and** with real
  node-loaded Stockfish (the integration test reviews scholar's mate and confirms the
  blunder). It evaluates every position once, converts each to White POV, and derives each
  move's loss from consecutive positions.
- **Terminal positions** are scored without the engine (checkmate = mated side at `−MATE`,
  stalemate/draw = 0); a move that **delivers** mate is short-circuited to `best` (avoids the
  "mate 0" eval making the mating move look like a giant loss).
- Book detection is a **heuristic** pending Phase 6's opening tree: first _N_ plies while the
  eval stays balanced (|cp| < 100, no mate) — so it never mislabels an early blunder as book.
- The compare-engines view stores the NN's value-head (White POV) + MCTS visit counts per
  position alongside Stockfish, so the UI toggle is instant.

### Review UI (5.3)

- A `useReview` store owns the session (status, positions per ply, partial moves/samples,
  current ply, engine view, depth mode) and drives `reviewGame` with `getStockfish().analyze`
  (+ optional `getEngine()` bot analysis). Partial results stream in via `onPartial`, so the
  user can scrub while later moves are still analyzing; depth toggle re-runs.
- `ReviewBoard` is a **read-only** board reusing the same SVG/`Piece` primitives + CSS as the
  interactive board but with zero game-store coupling, so review never disturbs live play.
  Navigation is by **decision point**: at ply _p_ it shows the position before move _p_ with the
  played move and the engine's best as arrows.
- `EvalGraph` is a normalized-viewBox SVG (White POV, clamped ±5 pawns) — mistakes/blunders
  show as colored dots; click anywhere (or a dot) jumps. Mobile falls to a single column.
- Entry points: "Review this game" in the moves panel and a past-games picker in the profile
  panel (over `GameRepository`). Verified end-to-end in headless Firefox: reviewing scholar's
  mate flags `Nf6` as a blunder and the mate as best, with the eval graph rendered.

### Caching, export & settings (5.4)

- `ReviewRepository` (a new `reviews` object store; IndexedDB `DB_VERSION` bumped 1→2) caches
  the full `ReviewResult` keyed by game id (or a PGN hash for unsaved games). On open the
  store loads instantly from cache; results computed by an older `engine`/`reviewSchemaVersion`
  load **flagged stale** with a "Re-analyze" banner. Reviews are device-local and recomputable,
  so deliberately outside the sync contract. The stored record keeps `engine` +
  `reviewSchemaVersion` at the top level so freshness checks don't deserialize the result.
- `toAnnotatedPgn` (pure, tested) exports NAG-annotated PGN ($4/$2/$6 for blunder/mistake/
  inaccuracy) with a `{ best: … [%cal …] }` comment+arrow; round-trips through any PGN reader.
- Review settings (default depth, include-bot-view, auto-review) live in the settings store;
  auto-review (opt-in, default off) fires from `PersistenceController` after a finished game is
  saved. Verified in headless Firefox: the review persists to the `reviews` store (v2 upgrade
  works) and the export button appears on completion.

## Phase 5.5 — guided game review

A Chess.com-inspired (not copied) narrated walkthrough, layered over the same Stockfish
review engine (no changes to `reviewEngine`/`classifyMove`/`cpToWinrate`).

- **Numeric score** (`moveScore.ts`, pure + tested): `10·(1 − cpLoss/1000)²`, capped at
  1000 cp; book/only*move/best → 10, missed_mate → 0. The spec's literal `pow(loss, 0.5)`
  one-liner was a typo — √ drops \_fastest* near 0 (50 cp → 7.8), contradicting its own
  "almost best" comment + example table; the (1−x)² curve matches the table (50→9, 100→8,
  200→6.4, 500→2.5, 1000→0). Shown _alongside_ the classification label, not instead of it.
- **State machine** in `reviewStore` (`walk`: idle→playing→paused→done + a loading
  `previewActive`). During analysis the board auto-plays the game once (preview,
  `LOADING_MOVE_MS`); the walkthrough auto-begins when analysis + preview are both done.
  Playing auto-advances at `SPEED_MS[1..4]` and **auto-pauses on mistake/blunder/missed_mate**
  (toggle). Cache hits skip the preview. Timers live in `GameReview` effects (read fresh
  state via `getState()`); the store actions are pure and unit-tested.
- `ReviewBoard` now **animates** (opt-in `lastMove` prop → `usePieceTracking` + a 350 ms
  slide), reusing the main board's animation path. Keyboard: space, ←/→, Home/End, Esc.
- `WalkthroughCard` is the focus (score, label, cp loss, better move + line; red blunder
  variant with Continue); the eval graph is demoted into a `<details>` and the move list
  stays compact + click-to-jump.

### Arrow sizing — one file: `src/board/arrowStyle.ts`

All three arrow types (review best/played, MCTS visit-weighted, right-click) read sizing
from the `ARROW` constant — **edit it to retune arrows app-wide**. Colors stay theme-driven
in CSS; only width/opacity/head geometry live in `arrowStyle.ts`. Final slim values: line
width `0.05`, arrowhead `0.18` long × `0.20` wide (`headHalf 0.10`), opacity `0.72`; MCTS
keeps its thickness _ratio_ (`base + weight·scale`, thickest ≈ 1.5× the fixed width).
`geometry.ts` reads the head size; `Board.tsx`/`ReviewBoard.tsx` apply width+opacity inline.

**Gotcha that made arrowheads balloon to ~1.5 squares:** an arrowhead `<polygon>` must be
**fill only**. The review CSS combined `.ov-review-best line, … polygon { stroke; fill }`,
which put a `stroke` on the polygon — and with no `stroke-width`, SVG defaults to `1` user
unit (= a whole square), so the tiny triangle got a one-square-wide outline. Fixed by giving
the polygon `fill` only (the MCTS/right-click polygons were always fill-only, so they were
fine). Verified by rendered screenshots (desktop + 380px mobile), not just attribute checks —
attribute assertions missed it because the `stroke-width` _attribute_ was never the problem.

## Phase 5.6 — LLM chess coach (Groq, grounded)

**Grounded generation, not hallucination.** The LLM never analyzes chess; it narrates a
deterministic, structured `ChessContext` we build from Stockfish + chess.js + our motif
detectors. Every prompt carries the facts; the system prompt forbids inventing any. The
grounding layer is built and unit-tested _before_ any LLM call (the order that matters).

- **Tactical detectors** (`src/coach/tactics/`, pure): hanging/fork/pin/skewer/discovered/
  scholar's-mate/back-rank. chess.js `attackers(square,color)` gives attackers+defenders and
  "piece P attacks enemy E iff P ∈ attackers(E)"; pins/skewers/discovered need manual
  ray-casting from sliders (attackers can't see past the front piece). 30 tests over known FENs.
- **Openings**: lichess `chess-openings` (CC0) built into `public/data/eco.json` (~3700 lines,
  via `scripts/build-eco.mjs`; **committed** so builds are offline/self-contained). Longest
  SAN-prefix match; lazy-loaded only when the coach is used.
- **Context builder** replays the cached `ReviewResult`'s SAN list to exact FENs (the result
  has no FENs), then attaches evals, classification, best move, motifs before/after, hanging
  pieces, and opening. <50ms.
- **Groq client** (`groqClient.ts`): OpenAI-compatible streaming (SSE), 429/5xx exponential
  backoff (×3), typed friendly errors. The key travels ONLY in the `Authorization` header to
  api.groq.com and is **never logged**. It lives in its own `localStorage` item
  (`chessbot-groq-key`) — never in the IndexedDB sync layer, never in the persisted settings.
- **Coach UI**: auto-explains on a flagged-move auto-pause (streams into a card under the
  walkthrough); position-aware free-form chat persisted per game (`ChatRepository`, IDB
  `DB_VERSION` 3, device-local, last-10-turn cap); a tiny dependency-free markdown renderer.
  The app stays fully usable with no key / coach disabled / API failure (graceful inline errors).
- **Verification**: grounding is unit-tested (the prompt provably contains the scholar's-mate
  motif, f7, the better move). The full UI pipeline (key entry → streaming client → card +
  chat render) is verified headless by **stubbing the api.groq.com fetch**. The one thing that
  needs a real key is LLM _output quality_ (5.6.5) — a manual check the user runs with their key.

## Environment

Node is installed per-user under `~/.local` (no root on this machine) and exposed
via `~/.local/bin` symlinks. Any current LTS Node (20+) works. Streaming the dataset
also requires the system `zstd` CLI (present on Arch by default).
