import { useState } from 'react';
import { repositories, type GameRecord } from '@/persistence';
import { useReview } from '@/store/reviewStore';
import { useSettings } from '@/store/settingsStore';
import { Button } from './Button';
import { Icon } from './icons';
import { Modal } from './Modal';

const RESULT_LABEL: Record<string, string> = {
  '1-0': '1–0',
  '0-1': '0–1',
  '1/2-1/2': '½–½',
  '*': '·',
};

/** Opens a picker over saved games to review any past game. */
export function ReviewGamesButton() {
  const [open, setOpen] = useState(false);
  const [games, setGames] = useState<GameRecord[]>([]);
  const startReview = useReview((s) => s.startReview);

  const openPicker = async () => {
    setGames(await repositories.games.recent(50));
    setOpen(true);
  };

  const pick = (g: GameRecord) => {
    setOpen(false);
    startReview(g.pgn, {
      gameId: g.id,
      includeBotView: useSettings.getState().reviewBotView,
      depthMode: useSettings.getState().reviewDepth,
    });
  };

  return (
    <>
      <Button onClick={openPicker} style={{ width: '100%' }}>
        <Icon name="first" /> Review a past game
      </Button>
      {open && (
        <Modal title="Review a past game" onClose={() => setOpen(false)}>
          {games.length === 0 ? (
            <div className="move-list--empty">No saved games yet.</div>
          ) : (
            <ul className="game-picker">
              {games.map((g) => (
                <li key={g.id} className="game-picker__row" onClick={() => pick(g)}>
                  <span className="game-picker__date">
                    {new Date(g.playedAt).toLocaleDateString()}
                  </span>
                  <span className="game-picker__mode">{g.mode === 'bot' ? 'vs Bot' : 'Local'}</span>
                  <span className="game-picker__result">{RESULT_LABEL[g.result] ?? g.result}</span>
                  <span className="game-picker__plies">{g.plies} plies</span>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
}
