import { Board } from '@/board/Board';
import { useGame } from '@/store/gameStore';
import { useUi } from '@/store/uiStore';
import { Header } from './Header';
import { PlayerBar } from './PlayerBar';
import { BoardControls } from './BoardControls';
import { StatusBanner } from './StatusBanner';
import { GamePanel } from './GamePanel';
import { MoveHistory } from './MoveHistory';
import { ImportExportPanel } from './ImportExportPanel';
import { SettingsPanel } from './SettingsPanel';
import { EvalBar } from './EvalBar';
import { ThinkingIndicator } from './ThinkingIndicator';
import { HintPanel } from './HintPanel';
import { BotController } from './BotController';
import { PersistenceController } from './PersistenceController';
import { ProfilePanel } from './ProfilePanel';
import { CoachSettings } from './CoachSettings';
import { NewGameModal } from './NewGameModal';
import { ResignModal } from './ResignModal';
import { GameReview } from './GameReview';

export function Layout() {
  const orientation = useGame((s) => s.orientation);
  const newGameOpen = useUi((s) => s.newGameOpen);
  const closeNewGame = useUi((s) => s.closeNewGame);
  const top = orientation === 'white' ? 'b' : 'w';
  const bottom = orientation === 'white' ? 'w' : 'b';

  return (
    <div className="app-shell">
      <Header />
      <BotController />
      <PersistenceController />
      <main className="app-main">
        <div className="board-col">
          <div className="board-shell">
            <PlayerBar color={top} />
            <div className="board-row">
              <EvalBar />
              <div className="board-grow">
                <Board />
              </div>
            </div>
            <PlayerBar color={bottom} />
            <ThinkingIndicator />
            <BoardControls />
          </div>
        </div>
        <aside className="side-col">
          <StatusBanner />
          <GamePanel />
          <HintPanel />
          <MoveHistory />
          <ProfilePanel />
          <CoachSettings />
          <ImportExportPanel />
          <SettingsPanel />
        </aside>
      </main>
      {newGameOpen && <NewGameModal onClose={closeNewGame} />}
      <ResignModal />
      <GameReview />
    </div>
  );
}
