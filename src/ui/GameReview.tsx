import { useEffect, useMemo } from 'react';
import type { Square } from '@/game/types';
import { toAnnotatedPgn } from '@/analysis';
import { useReview } from '@/store/reviewStore';
import { useUi } from '@/store/uiStore';
import { downloadText } from '@/lib/clipboard';
import { ReviewBoard, type ReviewArrow } from '@/board/ReviewBoard';
import { EvalGraph } from './EvalGraph';
import { MoveAnnotationList } from './MoveAnnotationList';
import { ReviewControls } from './ReviewControls';
import { CLASSIFICATION_META } from './reviewClassification';
import { Button } from './Button';
import { Icon } from './icons';

const SUMMARY_ORDER = ['blunder', 'mistake', 'inaccuracy', 'best'] as const;

/** Full-screen game review: board + eval graph + annotated move list. */
export function GameReview() {
  const open = useReview((s) => s.open);
  const status = useReview((s) => s.status);
  const positions = useReview((s) => s.positions);
  const moves = useReview((s) => s.moves);
  const evalSamples = useReview((s) => s.evalSamples);
  const ply = useReview((s) => s.ply);
  const view = useReview((s) => s.view);
  const progress = useReview((s) => s.progress);
  const error = useReview((s) => s.error);
  const stale = useReview((s) => s.stale);
  const status_done = useReview((s) => s.status === 'done');
  const gotoPly = useReview((s) => s.gotoPly);
  const step = useReview((s) => s.step);
  const cancel = useReview((s) => s.cancel);
  const reanalyze = useReview((s) => s.reanalyze);
  const closeReview = useReview((s) => s.closeReview);
  const showToast = useUi((s) => s.showToast);

  const exportPgn = () => {
    if (moves.length === 0) return;
    downloadText('review.pgn', toAnnotatedPgn(moves), 'application/x-chess-pgn');
    showToast('Annotated PGN exported');
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeReview();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closeReview, step]);

  const current = moves[ply]; // the move decided from the shown position
  const arrows = useMemo<ReviewArrow[]>(() => {
    if (!current) return [];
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
  }, [current, view]);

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

  return (
    <div className="review-overlay" role="dialog" aria-modal="true" aria-label="Game review">
      <div className="review-top">
        <div className="review-title">Game review</div>
        <SummaryBadges title="White" counts={summary.white} />
        <SummaryBadges title="Black" counts={summary.black} />
        <div className="review-top__spacer" />
        {status === 'analyzing' && (
          <div className="review-progress">
            Analyzing {progress.done}/{progress.total}…
            <div className="review-progress__bar">
              <div
                className="review-progress__fill"
                style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
              />
            </div>
            <Button variant="ghost" onClick={cancel}>
              Cancel
            </Button>
          </div>
        )}
        {status_done && moves.length > 0 && (
          <Button variant="ghost" onClick={exportPgn} aria-label="Export annotated PGN">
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
          <ReviewBoard fen={fen} orientation="white" arrows={arrows} />
        </div>
        <div className="review-side-col">
          <EvalGraph
            samples={evalSamples}
            moves={moves}
            currentPly={ply}
            view={view}
            onJump={gotoPly}
          />
          {current && (
            <div className="review-detail">
              <span
                className={`annot-badge annot-badge--${CLASSIFICATION_META[current.classification].tone}`}
              >
                {CLASSIFICATION_META[current.classification].symbol}
              </span>
              <span className="review-detail__san">{current.san}</span>
              <span className="review-detail__label">
                {CLASSIFICATION_META[current.classification].label}
              </span>
              {current.bestSan && current.bestMove !== current.uci && (
                <span className="review-detail__best">best: {current.bestSan}</span>
              )}
            </div>
          )}
          <ReviewControls />
          <MoveAnnotationList moves={moves} currentPly={ply} onSelect={gotoPly} />
        </div>
      </div>
    </div>
  );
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
