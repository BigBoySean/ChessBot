import { Fragment, useEffect, useRef } from 'react';
import { useGame } from '@/store/gameStore';
import { useSettings } from '@/store/settingsStore';
import { useReview } from '@/store/reviewStore';
import { Button } from './Button';
import { Icon } from './icons';

export function MoveHistory() {
  const history = useGame((s) => s.history);
  const ply = useGame((s) => s.ply);
  const goToPly = useGame((s) => s.goToPly);
  const game = useGame((s) => s.game);
  const startReview = useReview((s) => s.startReview);
  const listRef = useRef<HTMLDivElement>(null);

  const review = () =>
    startReview(game.toPgn(), {
      includeBotView: useSettings.getState().reviewBotView,
      depthMode: useSettings.getState().reviewDepth,
    });

  useEffect(() => {
    const active = listRef.current?.querySelector('.move-cell--active');
    active?.scrollIntoView({ block: 'nearest' });
  }, [ply]);

  return (
    <div className="panel">
      <div className="panel__title">Moves</div>
      {history.length === 0 ? (
        <div className="move-list--empty">No moves yet.</div>
      ) : (
        <Button onClick={review} style={{ width: '100%', marginBottom: 8 }}>
          <Icon name="first" /> Review this game
        </Button>
      )}
      {history.length > 0 && (
        <div className="move-list" ref={listRef}>
          {Array.from({ length: Math.ceil(history.length / 2) }, (_, r) => {
            const i = r * 2;
            const white = history[i]!;
            const black = history[i + 1];
            return (
              <Fragment key={i}>
                <div className="move-list__num">{r + 1}.</div>
                <div
                  className={`move-cell${ply === i + 1 ? ' move-cell--active' : ''}`}
                  onClick={() => goToPly(i + 1)}
                >
                  {white.san}
                </div>
                {black ? (
                  <div
                    className={`move-cell${ply === i + 2 ? ' move-cell--active' : ''}`}
                    onClick={() => goToPly(i + 2)}
                  >
                    {black.san}
                  </div>
                ) : (
                  <div />
                )}
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}
