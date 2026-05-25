import { useEffect, useRef } from 'react';
import type { Square } from '@/game/types';
import { useGame } from '@/store/gameStore';
import { useBot } from '@/store/botStore';
import { useBoard } from '@/store/boardStore';
import { useSettings } from '@/store/settingsStore';
import { getEngine } from '@/ml/bot/engineInstance';
import { uciToMove } from '@/ml/mcts';

const RESIGN_VALUE = 0.95; // bot value this good (for itself) = user is lost
const RESIGN_STREAK = 3;

/**
 * Headless controller: when it's the bot's turn it searches in the worker and
 * plays the result; on the human's turn it refreshes the eval bar cheaply via
 * the value head. Renders nothing.
 */
export function BotController() {
  const mode = useGame((s) => s.mode);
  const botColor = useGame((s) => s.botColor);
  const difficulty = useGame((s) => s.difficulty);
  const turn = useGame((s) => s.turn);
  const fen = useGame((s) => s.fen);
  const over = useGame((s) => s.status.over);
  const atEnd = useGame((s) => s.atEnd);
  const gameId = useGame((s) => s.gameId);

  const showEvalBar = useSettings((s) => s.showEvalBar);
  const showBotArrows = useSettings((s) => s.showBotArrows);
  const personalizeBot = useSettings((s) => s.personalizeBot);

  const busy = useRef(false);
  const resignStreak = useRef(0);

  // Reset engine tree + bot UI state on every new/loaded game.
  useEffect(() => {
    useBot.getState().reset();
    useBoard.getState().setAnalysisArrows([]);
    resignStreak.current = 0;
    if (mode === 'bot') getEngine().reset();
  }, [gameId, mode]);

  useEffect(() => {
    if (mode !== 'bot' || over || !atEnd || busy.current) return;
    const engine = getEngine();

    if (turn === botColor) {
      busy.current = true;
      useBot.getState().setThinking(true);
      const searchFen = fen;
      engine
        .go(
          searchFen,
          difficulty,
          { onProgress: (p) => useBot.getState().setProgress(p.simsRun, p.bestMove) },
          { enabled: personalizeBot, botColor: botColor! },
        )
        .then((result) => {
          const g = useGame.getState();
          if (g.fen !== searchFen || g.mode !== 'bot') return; // game moved on
          if (result.bestMove) g.playMove(uciToMove(result.bestMove));

          useBot.getState().setEval(botColor === 'w' ? result.value : -result.value);

          if (showBotArrows && result.visitCounts.length > 0) {
            const top = result.visitCounts.slice(0, 3);
            const max = top[0]!.visits || 1;
            useBoard.getState().setAnalysisArrows(
              top.map((m) => ({
                from: m.move.slice(0, 2) as Square,
                to: m.move.slice(2, 4) as Square,
                weight: m.visits / max,
              })),
            );
          }

          if (result.value >= RESIGN_VALUE) {
            resignStreak.current += 1;
            if (resignStreak.current >= RESIGN_STREAK) useBot.getState().setResign(true);
          } else {
            resignStreak.current = 0;
          }
        })
        .catch((e) => console.error('Bot search failed:', e))
        .finally(() => {
          busy.current = false;
          useBot.getState().setThinking(false);
        });
    } else if (showEvalBar) {
      // Human to move: refresh the eval bar with a single value-head eval.
      const evalFen = fen;
      engine
        .predict(evalFen)
        .then((pred) => {
          if (useGame.getState().fen === evalFen) {
            useBot.getState().setEval(turn === 'w' ? pred.value : -pred.value);
          }
        })
        .catch(() => {});
    }
  }, [
    mode,
    botColor,
    difficulty,
    turn,
    fen,
    over,
    atEnd,
    gameId,
    showEvalBar,
    showBotArrows,
    personalizeBot,
  ]);

  return null;
}
