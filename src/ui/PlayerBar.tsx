import type { Color } from '@/game/types';
import { useGame } from '@/store/gameStore';
import { CapturedPieces } from './CapturedPieces';

export function PlayerBar({ color }: { color: Color }) {
  const captured = useGame((s) => s.captured);
  const turn = useGame((s) => s.turn);
  const over = useGame((s) => s.status.over);

  const pieces = color === 'w' ? captured.byWhite : captured.byBlack;
  const advantage = color === 'w' ? Math.max(0, captured.balance) : Math.max(0, -captured.balance);
  const active = !over && turn === color;

  return (
    <div className={`player-bar${active ? ' player-bar--active' : ''}`}>
      <span className="player-bar__name">
        <span
          className="player-bar__dot"
          style={{ background: color === 'w' ? '#f1f1f1' : '#2a2a2a' }}
        />
        {color === 'w' ? 'White' : 'Black'}
      </span>
      <CapturedPieces pieces={pieces} color={color === 'w' ? 'b' : 'w'} advantage={advantage} />
    </div>
  );
}
