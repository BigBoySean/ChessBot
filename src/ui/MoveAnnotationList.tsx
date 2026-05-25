import { useEffect, useRef } from 'react';
import type { MoveAnnotation } from '@/analysis';
import { CLASSIFICATION_META } from './reviewClassification';

interface Props {
  moves: MoveAnnotation[];
  /** Current view ply (positions index); the move whose decision is shown is ply-1. */
  currentPly: number;
  onSelect: (ply: number) => void;
}

/** Move-by-move list with classification badges and the engine's better move. */
export function MoveAnnotationList({ moves, currentPly, onSelect }: Props) {
  const activeRef = useRef<HTMLLIElement>(null);
  // The move that led to the current position is at index currentPly - 1.
  const activeIndex = currentPly - 1;

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  return (
    <ol className="annot-list">
      {moves.map((m) => {
        const meta = CLASSIFICATION_META[m.classification];
        const moveNo = Math.floor(m.ply / 2) + 1;
        const active = m.ply === activeIndex;
        const showBetter =
          m.bestSan &&
          (m.classification === 'mistake' ||
            m.classification === 'blunder' ||
            m.classification === 'inaccuracy' ||
            m.classification === 'missed_mate');
        return (
          <li
            key={m.ply}
            ref={active ? activeRef : undefined}
            className={`annot-row${active ? ' annot-row--active' : ''}`}
            onClick={() => onSelect(m.ply + 1)}
          >
            <span className="annot-no">{m.color === 'w' ? `${moveNo}.` : `${moveNo}…`}</span>
            <span className="annot-san">{m.san}</span>
            <span className={`annot-badge annot-badge--${meta.tone}`} title={meta.label}>
              {meta.symbol}
            </span>
            {showBetter && <span className="annot-better">best: {m.bestSan}</span>}
            {m.cpLoss > 0 && m.classification !== 'book' && m.classification !== 'only_move' && (
              <span className="annot-loss">−{(m.cpLoss / 100).toFixed(1)}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
