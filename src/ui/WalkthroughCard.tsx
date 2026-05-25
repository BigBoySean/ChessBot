import { useState } from 'react';
import { Chess } from 'chess.js';
import { scoreMove, type EngineEval } from '@/analysis';
import { useReview } from '@/store/reviewStore';
import { CLASSIFICATION_META } from './reviewClassification';
import { Button } from './Button';

const PAUSE_WORTHY = new Set(['mistake', 'blunder', 'missed_mate']);

function formatEval(e: EngineEval): string {
  if (e.mate != null) return e.mate > 0 ? `M${e.mate}` : `-M${Math.abs(e.mate)}`;
  const p = e.cp / 100;
  return `${p >= 0 ? '+' : ''}${p.toFixed(1)}`;
}

function lineToSan(fen: string, uciLine: string[], max = 6): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of uciLine.slice(0, max)) {
    try {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      if (!m) break;
      out.push(m.san);
    } catch {
      break;
    }
  }
  return out;
}

/** The focus of the walkthrough: the current move's score, classification, and
 *  the engine's better move. Adapts to a blunder layout when paused on a mistake. */
export function WalkthroughCard() {
  const ply = useReview((s) => s.ply);
  const moves = useReview((s) => s.moves);
  const positions = useReview((s) => s.positions);
  const walk = useReview((s) => s.walk);
  const play = useReview((s) => s.play);
  const [showLine, setShowLine] = useState(false);

  const total = positions.length - 1;
  const current = ply >= 1 ? moves[ply - 1] : undefined;

  if (ply === 0) {
    return (
      <div className="walk-card">
        <div className="walk-card__header">Starting position</div>
        <div className="walk-card__hint">Playing through your game…</div>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="walk-card">
        <div className="walk-card__header">
          Move {ply} of {total}
        </div>
        <div className="walk-card__score score--info">…</div>
        <div className="walk-card__hint">Still analyzing this move.</div>
      </div>
    );
  }

  const meta = CLASSIFICATION_META[current.classification];
  const score = scoreMove(current.cpLoss, current.classification);
  const isBad = PAUSE_WORTHY.has(current.classification);
  const showBetter = current.bestSan && current.bestMove !== current.uci;
  const lineFen = positions[ply - 1]!;
  const lineSans = showBetter ? lineToSan(lineFen, current.bestLine) : [];
  const pawnsLost = (current.cpLoss / 100).toFixed(1);

  return (
    <div className={`walk-card${isBad ? ' walk-card--bad' : ''}`}>
      <div className="walk-card__header">
        Move {ply} of {total} · {current.color === 'w' ? 'White' : 'Black'}: {current.san}
      </div>

      <div className={`walk-card__score score--${meta.tone}`}>{score.toFixed(1)} / 10</div>
      <div className={`walk-card__label label--${meta.tone}`}>{meta.label}</div>

      {isBad ? (
        <div className="walk-card__detail">You gave up {pawnsLost} pawns of evaluation.</div>
      ) : (
        <div className="walk-card__detail">
          Centipawn loss: {current.cpLoss}
          {current.classification === 'book' || current.classification === 'only_move'
            ? ` · ${meta.label.toLowerCase()}`
            : ''}
        </div>
      )}

      {showBetter && (
        <div className="walk-card__best">
          Better was <strong>{current.bestSan}</strong> ({formatEval(current.evalBefore)})
          {lineSans.length > 0 && (
            <button className="link-btn" onClick={() => setShowLine((v) => !v)}>
              {showLine ? 'Hide line' : 'Show line'}
            </button>
          )}
          {showLine && lineSans.length > 0 && (
            <div className="walk-card__line">{lineSans.join(' ')}</div>
          )}
        </div>
      )}

      {isBad && walk === 'paused' && (
        <Button variant="primary" onClick={play} style={{ marginTop: 8 }}>
          Continue ▶ <span className="walk-card__kbd">Space</span>
        </Button>
      )}
    </div>
  );
}
