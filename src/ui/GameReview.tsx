import { useEffect, useMemo } from 'react';
import type { Square } from '@/game/types';
import { toAnnotatedPgn } from '@/analysis';
import { LOADING_MOVE_MS, SPEED_MS, useReview } from '@/store/reviewStore';
import { useSettings } from '@/store/settingsStore';
import { useUi } from '@/store/uiStore';
import { downloadText } from '@/lib/clipboard';
import { ReviewBoard, type ReviewArrow } from '@/board/ReviewBoard';
import { EvalGraph } from './EvalGraph';
import { MoveAnnotationList } from './MoveAnnotationList';
import { ReviewControls } from './ReviewControls';
import { WalkthroughCard } from './WalkthroughCard';
import { CoachExplanation } from './CoachExplanation';
import { CoachChat } from './CoachChat';
import { CLASSIFICATION_META } from './reviewClassification';
import { useCoach } from '@/store/coachStore';
import { Button } from './Button';
import { Icon } from './icons';

const SUMMARY_ORDER = ['blunder', 'mistake', 'inaccuracy', 'best'] as const;

/** Guided, narrated game review: a loading preview while Stockfish analyzes, then
 *  an auto-playing walkthrough with per-move scores. */
export function GameReview() {
  const open = useReview((s) => s.open);
  const status = useReview((s) => s.status);
  const positions = useReview((s) => s.positions);
  const lastMoves = useReview((s) => s.lastMoves);
  const moves = useReview((s) => s.moves);
  const evalSamples = useReview((s) => s.evalSamples);
  const ply = useReview((s) => s.ply);
  const view = useReview((s) => s.view);
  const walk = useReview((s) => s.walk);
  const previewActive = useReview((s) => s.previewActive);
  const progress = useReview((s) => s.progress);
  const error = useReview((s) => s.error);
  const stale = useReview((s) => s.stale);
  const reanalyze = useReview((s) => s.reanalyze);
  const jumpToMove = useReview((s) => s.jumpToMove);
  const closeReview = useReview((s) => s.closeReview);
  const showToast = useUi((s) => s.showToast);

  const reviewSpeed = useSettings((s) => s.reviewSpeed);
  const pauseOnMistakes = useSettings((s) => s.reviewPauseOnMistakes);
  const chatOpen = useCoach((s) => s.chatOpen);
  const setChatOpen = useCoach((s) => s.setChatOpen);

  // --- loading preview auto-play (one move every LOADING_MOVE_MS) ---
  useEffect(() => {
    if (!previewActive) return;
    const id = setInterval(() => useReview.getState().previewStep(), LOADING_MOVE_MS);
    return () => clearInterval(id);
  }, [previewActive]);

  // --- begin the walkthrough once analysis is done and the preview has finished ---
  useEffect(() => {
    if (status === 'done' && !previewActive && walk === 'idle') {
      useReview.getState().beginWalkthrough();
    }
  }, [status, previewActive, walk]);

  // --- walkthrough playback timer ---
  useEffect(() => {
    if (walk !== 'playing') return;
    const id = setInterval(
      () => useReview.getState().advance(pauseOnMistakes),
      SPEED_MS[reviewSpeed],
    );
    return () => clearInterval(id);
  }, [walk, reviewSpeed, pauseOnMistakes]);

  // Close the chat panel whenever the review itself closes.
  useEffect(() => {
    if (!open) setChatOpen(false);
  }, [open, setChatOpen]);

  // --- keyboard shortcuts ---
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const r = useReview.getState();
      switch (e.key) {
        case ' ':
          e.preventDefault();
          r.togglePlay();
          break;
        case 'ArrowRight':
          r.stepForward();
          break;
        case 'ArrowLeft':
          r.stepBack();
          break;
        case 'Home':
          r.restart();
          break;
        case 'End':
          r.toEnd();
          break;
        case 'Escape':
          r.closeReview();
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const current = ply >= 1 ? moves[ply - 1] : undefined;
  const loading = walk === 'idle' && status !== 'error';

  const arrows = useMemo<ReviewArrow[]>(() => {
    if (loading || !current) return [];
    const out: ReviewArrow[] = [];
    const bestUci = view === 'bot' ? current.botView?.bestMove : current.bestMove;
    if (bestUci && bestUci !== current.uci) {
      out.push({
        from: bestUci.slice(0, 2) as Square,
        to: bestUci.slice(2, 4) as Square,
        kind: 'best',
      });
    }
    out.push({
      from: current.uci.slice(0, 2) as Square,
      to: current.uci.slice(2, 4) as Square,
      kind: 'played',
    });
    return out;
  }, [loading, current, view]);

  const summary = useMemo(() => {
    const tally = (color: 'w' | 'b') => {
      const c: Record<string, number> = {};
      for (const m of moves)
        if (m.color === color) c[m.classification] = (c[m.classification] ?? 0) + 1;
      return c;
    };
    return { white: tally('w'), black: tally('b') };
  }, [moves]);

  if (!open) return null;

  const fen = positions[ply] ?? positions[0] ?? '';
  const lastMove = ply >= 1 ? (lastMoves[ply - 1] ?? null) : null;
  const total = positions.length - 1;
  const walkPct = total > 0 ? (ply / total) * 100 : 0;

  return (
    <div className="review-overlay" role="dialog" aria-modal="true" aria-label="Game review">
      <div className="review-top">
        <div className="review-title">Game review</div>
        <SummaryBadges title="White" counts={summary.white} />
        <SummaryBadges title="Black" counts={summary.black} />
        <div className="review-top__spacer" />
        {status === 'done' && moves.length > 0 && (
          <Button
            variant="ghost"
            onClick={() => exportPgn(moves, showToast)}
            aria-label="Export annotated PGN"
          >
            <Icon name="download" /> PGN
          </Button>
        )}
        <Button variant="ghost" onClick={closeReview} aria-label="Close review">
          ✕
        </Button>
      </div>

      {error && <div className="error-text review-error">Review failed: {error}</div>}
      {stale && (
        <div className="review-stale">
          This review was computed by an older engine version.
          <Button variant="ghost" onClick={reanalyze}>
            Re-analyze
          </Button>
        </div>
      )}

      <div className="review-body">
        <div className="review-board-col">
          <ReviewBoard fen={fen} orientation="white" arrows={arrows} lastMove={lastMove} />
        </div>

        <div className="review-side-col">
          {loading ? (
            <div className="review-loading">
              <div className="review-loading__title">Analyzing your game…</div>
              <div className="review-loading__sub">
                {status === 'done' ? 'Almost ready' : `Move ${progress.done} of ${progress.total}`}
              </div>
              <div className="review-progress__bar">
                <div
                  className="review-progress__fill"
                  style={{
                    width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`,
                  }}
                />
              </div>
              <div className="review-loading__hint">Click a move to start scrubbing.</div>
            </div>
          ) : chatOpen ? (
            <CoachChat />
          ) : (
            <>
              <WalkthroughCard />
              <div className="walk-progress">
                <div className="walk-progress__bar">
                  <div className="walk-progress__fill" style={{ width: `${walkPct}%` }} />
                </div>
                <span className="walk-progress__label">
                  {ply}/{total}
                </span>
              </div>
              <CoachExplanation />
              <ReviewControls />
              <Button variant="ghost" onClick={() => setChatOpen(true)} style={{ width: '100%' }}>
                💬 Chat with coach
              </Button>
              <details className="review-graph-wrap">
                <summary>Evaluation graph</summary>
                <EvalGraph
                  samples={evalSamples}
                  moves={moves}
                  currentPly={ply}
                  view={view}
                  onJump={jumpToMove}
                />
              </details>
              <MoveAnnotationList moves={moves} currentPly={ply} onSelect={jumpToMove} />
            </>
          )}
          {loading && <MoveAnnotationList moves={moves} currentPly={ply} onSelect={jumpToMove} />}
        </div>
      </div>
    </div>
  );
}

function exportPgn(
  moves: Parameters<typeof toAnnotatedPgn>[0],
  showToast: (m: string) => void,
): void {
  if (moves.length === 0) return;
  downloadText('review.pgn', toAnnotatedPgn(moves), 'application/x-chess-pgn');
  showToast('Annotated PGN exported');
}

function SummaryBadges({ title, counts }: { title: string; counts: Record<string, number> }) {
  return (
    <div className="review-summary">
      <span className="review-summary__side">{title}</span>
      {SUMMARY_ORDER.map((cls) => {
        const meta = CLASSIFICATION_META[cls];
        const n = counts[cls] ?? 0;
        if (n === 0) return null;
        return (
          <span
            key={cls}
            className={`review-summary__item annot-badge--${meta.tone}`}
            title={meta.label}
          >
            {n} {meta.symbol}
          </span>
        );
      })}
    </div>
  );
}
