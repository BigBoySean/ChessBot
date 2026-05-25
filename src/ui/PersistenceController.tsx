import { useEffect, useRef } from 'react';
import { useGame } from '@/store/gameStore';
import { useSettings } from '@/store/settingsStore';
import { useProfile } from '@/store/profileStore';
import { useReview } from '@/store/reviewStore';
import { getEngine } from '@/ml/bot/engineInstance';
import { repositories, newId, type GameRecord } from '@/persistence';

/**
 * Headless: when a game finishes, persist it to history (device-local) and — for
 * a personalized bot game — hand the PGN to the worker so it can train the player
 * model and record blunders in the background. Renders nothing.
 */
export function PersistenceController() {
  const over = useGame((s) => s.status.over);
  const gameId = useGame((s) => s.gameId);
  const savedFor = useRef<number | null>(null);

  useEffect(() => {
    if (!over || savedFor.current === gameId) return;
    savedFor.current = gameId;

    const g = useGame.getState();
    if (g.totalPlies === 0 || !g.status.result) return; // nothing meaningful to store

    const recordId = newId();
    const humanColor = g.botColor ? (g.botColor === 'w' ? 'b' : 'w') : null;
    const record: GameRecord = {
      id: recordId,
      updatedAt: 0,
      schemaVersion: 0,
      deviceId: '',
      pgn: g.game.toPgn(),
      result: g.status.result,
      mode: g.mode,
      botColor: g.botColor ?? undefined,
      difficulty: g.mode === 'bot' ? g.difficulty : undefined,
      humanColor,
      playedAt: Date.now(),
      plies: g.totalPlies,
    };

    void (async () => {
      await repositories.games.upsert(record);

      const personalize = useSettings.getState().personalizeBot;
      if (g.mode === 'bot' && personalize && humanColor) {
        useProfile.getState().setLearning(true);
        try {
          await getEngine().learn(recordId, record.pgn, humanColor);
        } catch (e) {
          console.error('learn failed', e);
        } finally {
          useProfile.getState().setLearning(false);
        }
      }
      void useProfile.getState().refresh();

      const settings = useSettings.getState();
      if (settings.autoReview) {
        useReview.getState().startReview(record.pgn, {
          gameId: recordId,
          includeBotView: settings.reviewBotView,
          depthMode: settings.reviewDepth,
        });
      }
    })();
  }, [over, gameId]);

  return null;
}
