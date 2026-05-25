import { useReview } from '@/store/reviewStore';
import { useSettings } from '@/store/settingsStore';
import { Button } from './Button';
import { Icon } from './icons';

const SPEEDS = [1, 2, 3, 4] as const;

/** Playback transport for the guided walkthrough: play/pause, step, speed,
 *  pause-on-mistakes, plus the secondary depth + engine-view toggles. */
export function ReviewControls() {
  const walk = useReview((s) => s.walk);
  const ply = useReview((s) => s.ply);
  const positions = useReview((s) => s.positions);
  const togglePlay = useReview((s) => s.togglePlay);
  const stepForward = useReview((s) => s.stepForward);
  const stepBack = useReview((s) => s.stepBack);
  const restart = useReview((s) => s.restart);
  const toEnd = useReview((s) => s.toEnd);
  const depthMode = useReview((s) => s.depthMode);
  const view = useReview((s) => s.view);
  const includeBotView = useReview((s) => s.includeBotView);
  const setDepthMode = useReview((s) => s.setDepthMode);
  const setView = useReview((s) => s.setView);

  const reviewSpeed = useSettings((s) => s.reviewSpeed);
  const setReviewSpeed = useSettings((s) => s.setReviewSpeed);
  const pauseOnMistakes = useSettings((s) => s.reviewPauseOnMistakes);
  const togglePause = useSettings((s) => s.toggleReviewPauseOnMistakes);

  const last = positions.length - 1;

  return (
    <div className="review-controls">
      <div className="review-transport">
        <Button onClick={restart} aria-label="Restart from beginning">
          <Icon name="first" />
        </Button>
        <Button onClick={stepBack} disabled={ply <= 0} aria-label="Previous move">
          <Icon name="prev" />
        </Button>
        <Button
          variant="primary"
          className="transport-play"
          onClick={togglePlay}
          aria-label={walk === 'playing' ? 'Pause' : 'Play'}
        >
          <Icon name={walk === 'playing' ? 'pause' : 'play'} size={22} />
        </Button>
        <Button onClick={stepForward} disabled={ply >= last} aria-label="Next move">
          <Icon name="next" />
        </Button>
        <Button onClick={toEnd} disabled={ply >= last} aria-label="Skip to end">
          <Icon name="last" />
        </Button>
      </div>

      <div className="review-options">
        <div className="seg" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              className="seg__btn"
              data-on={reviewSpeed === s}
              onClick={() => setReviewSpeed(s)}
            >
              {s}×
            </button>
          ))}
        </div>
        <button
          className="chip"
          data-on={pauseOnMistakes}
          onClick={togglePause}
          title="Auto-pause on mistakes and blunders"
        >
          Pause on mistakes
        </button>
      </div>

      <div className="review-options review-options--secondary">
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
      </div>
    </div>
  );
}
