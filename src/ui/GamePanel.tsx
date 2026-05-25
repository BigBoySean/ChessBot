import { useGame } from '@/store/gameStore';
import { useUi } from '@/store/uiStore';
import { DIFFICULTIES } from '@/ml/bot/difficulty';
import { Button } from './Button';
import { Icon } from './icons';

export function GamePanel() {
  const resign = useGame((s) => s.resign);
  const agreeDraw = useGame((s) => s.agreeDraw);
  const undo = useGame((s) => s.undo);
  const redo = useGame((s) => s.redo);
  const turn = useGame((s) => s.turn);
  const over = useGame((s) => s.status.over);
  const atStart = useGame((s) => s.atStart);
  const atEnd = useGame((s) => s.atEnd);
  const mode = useGame((s) => s.mode);
  const botColor = useGame((s) => s.botColor);
  const difficulty = useGame((s) => s.difficulty);
  const openNewGame = useUi((s) => s.openNewGame);

  const subtitle =
    mode === 'bot'
      ? `vs Bot · ${DIFFICULTIES[difficulty].label} · you play ${botColor === 'w' ? 'Black' : 'White'}`
      : 'Two players, same device';

  return (
    <div className="panel">
      <div className="panel__title">Game</div>
      <div className="game-subtitle">{subtitle}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Button variant="primary" onClick={openNewGame}>
          <Icon name="plus" /> New game
        </Button>
        <div className="btn-grid">
          <Button onClick={undo} disabled={atStart}>
            <Icon name="undo" /> Undo
          </Button>
          <Button onClick={redo} disabled={atEnd}>
            <Icon name="redo" /> Redo
          </Button>
        </div>
        <div className="btn-grid">
          <Button variant="danger" disabled={over} onClick={() => resign(turn)}>
            <Icon name="flag" /> Resign
          </Button>
          <Button disabled={over} onClick={agreeDraw}>
            <Icon name="draw" /> Draw
          </Button>
        </div>
      </div>
    </div>
  );
}
