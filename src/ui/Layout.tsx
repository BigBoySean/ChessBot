import { Board } from '@/board/Board';
import { useGame } from '@/store/gameStore';
import { Header } from './Header';
import { PlayerBar } from './PlayerBar';
import { BoardControls } from './BoardControls';
import { StatusBanner } from './StatusBanner';
import { GamePanel } from './GamePanel';
import { MoveHistory } from './MoveHistory';
import { ImportExportPanel } from './ImportExportPanel';
import { SettingsPanel } from './SettingsPanel';

export function Layout() {
  const orientation = useGame((s) => s.orientation);
  const top = orientation === 'white' ? 'b' : 'w';
  const bottom = orientation === 'white' ? 'w' : 'b';

  return (
    <div className="app-shell">
      <Header />
      <main className="app-main">
        <div className="board-col">
          <div className="board-shell">
            <PlayerBar color={top} />
            <Board />
            <PlayerBar color={bottom} />
            <BoardControls />
          </div>
        </div>
        <aside className="side-col">
          <StatusBanner />
          <GamePanel />
          <MoveHistory />
          <ImportExportPanel />
          <SettingsPanel />
        </aside>
      </main>
    </div>
  );
}
