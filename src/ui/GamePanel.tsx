import { useGame } from '@/store/gameStore';
import { useBoard } from '@/store/boardStore';
import { Button } from './Button';
import { Icon } from './icons';

export function GamePanel() {
  const newGame = useGame((s) => s.newGame);
  const resign = useGame((s) => s.resign);
  const agreeDraw = useGame((s) => s.agreeDraw);
  const undo = useGame((s) => s.undo);
  const redo = useGame((s) => s.redo);
  const turn = useGame((s) => s.turn);
  const over = useGame((s) => s.status.over);
  const atStart = useGame((s) => s.atStart);
  const atEnd = useGame((s) => s.atEnd);
  const resetBoard = useBoard((s) => s.reset);

  const start = () => {
    newGame();
    resetBoard();
  };

  return (
    <div className="panel">
      <div className="panel__title">Game</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Button variant="primary" onClick={start}>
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
