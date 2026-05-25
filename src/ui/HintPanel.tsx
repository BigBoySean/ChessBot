import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import type { Square } from '@/game/types';
import { useGame } from '@/store/gameStore';
import { useBot } from '@/store/botStore';
import { useBoard } from '@/store/boardStore';
import { getEngine } from '@/ml/bot/engineInstance';
import { uciToMove } from '@/ml/mcts';
import { Button } from './Button';

const HINT_SIMS = 200;

export function HintPanel() {
  const fen = useGame((s) => s.fen);
  const over = useGame((s) => s.status.over);
  const hint = useBot((s) => s.hint);
  const setHint = useBot((s) => s.setHint);
  const [busy, setBusy] = useState(false);

  // Hints are position-specific; clear the list when the position changes.
  // (Analysis arrows are cleared by the board on the next user interaction.)
  useEffect(() => {
    setHint(null);
  }, [fen, setHint]);

  const sanOf = (uci: string): string => {
    try {
      return new Chess(fen).move(uciToMove(uci))?.san ?? uci;
    } catch {
      return uci;
    }
  };

  const getHint = async () => {
    setBusy(true);
    try {
      const r = await getEngine().analyze(fen, HINT_SIMS);
      const top = r.visitCounts.slice(0, 3);
      setHint(top);
      const max = top[0]?.visits || 1;
      useBoard.getState().setAnalysisArrows(
        top.map((m) => ({
          from: m.move.slice(0, 2) as Square,
          to: m.move.slice(2, 4) as Square,
          weight: m.visits / max,
        })),
      );
    } catch {
      // ignore — model may not be available
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel">
      <div className="panel__title">Analysis</div>
      <Button onClick={getHint} disabled={busy || over} style={{ width: '100%' }}>
        {busy ? 'Analyzing…' : `Hint — top 3 moves (${HINT_SIMS} sims)`}
      </Button>
      {hint && hint.length > 0 && (
        <div className="hint-list">
          {hint.map((m, i) => (
            <div key={m.move} className="hint-row">
              <span className="hint-rank">{i + 1}</span>
              <span className="hint-san">{sanOf(m.move)}</span>
              <span className="hint-stat">{m.visits} visits</span>
              <span className="hint-stat">{(m.q > 0 ? '+' : '') + m.q.toFixed(2)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
