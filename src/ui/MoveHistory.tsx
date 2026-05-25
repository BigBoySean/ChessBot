import { Fragment, useEffect, useRef } from 'react';
import { useGame } from '@/store/gameStore';

export function MoveHistory() {
  const history = useGame((s) => s.history);
  const ply = useGame((s) => s.ply);
  const goToPly = useGame((s) => s.goToPly);
  const listRef = useRef<HTMLDivElement>(null);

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
