import type { GameTermination } from '@/game/types';
import { useGame } from '@/store/gameStore';

const TERMINATION_TEXT: Record<GameTermination, string> = {
  checkmate: 'by checkmate',
  resign: 'by resignation',
  stalemate: 'stalemate',
  threefold: 'threefold repetition',
  'fifty-move': 'fifty-move rule',
  insufficient: 'insufficient material',
  'draw-agreed': 'by agreement',
};

export function StatusBanner() {
  const status = useGame((s) => s.status);
  const turn = useGame((s) => s.turn);
  const inCheck = useGame((s) => s.checkSquare !== null);

  if (!status.over) {
    return (
      <div className="status-banner">
        {turn === 'w' ? 'White' : 'Black'} to move
        {inCheck && <small>Check</small>}
      </div>
    );
  }

  const term = status.termination ? TERMINATION_TEXT[status.termination] : '';
  const title =
    status.result === '1/2-1/2' ? 'Draw' : status.winner === 'w' ? 'White wins' : 'Black wins';

  return (
    <div className="status-banner status-banner--win">
      {title}
      <small>
        {term} · {status.result}
      </small>
    </div>
  );
}
