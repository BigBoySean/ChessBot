import { useReview } from '@/store/reviewStore';
import { Button } from './Button';
import { Icon } from './icons';

/** Depth toggle, engine toggle (Stockfish ↔ your bot), and ply navigation. */
export function ReviewControls() {
  const ply = useReview((s) => s.ply);
  const positions = useReview((s) => s.positions);
  const depthMode = useReview((s) => s.depthMode);
  const view = useReview((s) => s.view);
  const includeBotView = useReview((s) => s.includeBotView);
  const step = useReview((s) => s.step);
  const toStart = useReview((s) => s.toStart);
  const toEnd = useReview((s) => s.toEnd);
  const setDepthMode = useReview((s) => s.setDepthMode);
  const setView = useReview((s) => s.setView);

  const last = positions.length - 1;

  return (
    <div className="review-controls">
      <div className="seg" role="group" aria-label="Analysis depth">
        <button
          className="seg__btn"
          data-on={depthMode === 'fast'}
          onClick={() => setDepthMode('fast')}
        >
          Fast
        </button>
        <button
          className="seg__btn"
          data-on={depthMode === 'deep'}
          onClick={() => setDepthMode('deep')}
        >
          Deep
        </button>
      </div>

      <div className="seg" role="group" aria-label="Engine view">
        <button
          className="seg__btn"
          data-on={view === 'stockfish'}
          onClick={() => setView('stockfish')}
        >
          Stockfish
        </button>
        <button
          className="seg__btn"
          data-on={view === 'bot'}
          disabled={!includeBotView}
          title={includeBotView ? 'Your bot’s view' : 'Enable bot view before reviewing'}
          onClick={() => setView('bot')}
        >
          Your bot
        </button>
      </div>

      <div className="review-nav">
        <Button onClick={toStart} disabled={ply <= 0} aria-label="Start">
          <Icon name="first" />
        </Button>
        <Button onClick={() => step(-1)} disabled={ply <= 0} aria-label="Previous">
          <Icon name="prev" />
        </Button>
        <Button onClick={() => step(1)} disabled={ply >= last} aria-label="Next">
          <Icon name="next" />
        </Button>
        <Button onClick={toEnd} disabled={ply >= last} aria-label="End">
          <Icon name="last" />
        </Button>
      </div>
    </div>
  );
}
