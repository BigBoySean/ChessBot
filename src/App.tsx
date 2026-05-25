import { useEffect } from 'react';
import { applyThemeColors, getTheme } from '@/themes';
import { useSettings } from '@/store/settingsStore';
import { useGame } from '@/store/gameStore';
import { useBoard } from '@/store/boardStore';
import { playCue, setSoundMuted } from '@/lib/sound';
import type { Difficulty, EngineClient } from '@/ml/bot';
import { Layout } from '@/ui/Layout';
import { Toaster } from '@/ui/Toaster';

export default function App() {
  const themeId = useSettings((s) => s.themeId);
  const soundEnabled = useSettings((s) => s.soundEnabled);
  const soundCue = useGame((s) => s.soundCue);

  // Apply board CSS variables whenever the active theme changes.
  useEffect(() => {
    applyThemeColors(getTheme(themeId));
  }, [themeId]);

  // Keep the synth's mute flag in sync with the setting.
  useEffect(() => {
    setSoundMuted(!soundEnabled);
  }, [soundEnabled]);

  // Play a cue whenever the game emits one.
  useEffect(() => {
    if (soundCue) playCue(soundCue.cue);
  }, [soundCue]);

  // Deep links: `#fen=...` or `#pgn=...` loads a position/game on startup.
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    const params = new URLSearchParams(hash);
    const pgn = params.get('pgn');
    const fen = params.get('fen');
    if (pgn) useGame.getState().loadPgn(pgn);
    else if (fen) useGame.getState().loadFen(fen);
  }, []);

  // Keyboard navigation: arrows browse history, "f" flips the board.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) {
        return;
      }
      // While the promotion picker is open it owns the keyboard.
      if (useBoard.getState().promotion) return;
      const { ply, goToPly, flipBoard } = useGame.getState();
      if (e.key === 'ArrowLeft') goToPly(ply - 1);
      else if (e.key === 'ArrowRight') goToPly(ply + 1);
      else if (e.key === 'f' || e.key === 'F') flipBoard();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Dev-only: expose the inference worker for manual ML sanity checks. The worker
  // is created lazily on first use. Stripped from production builds (Phase 3
  // integrates the bot into the UI properly).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let clientPromise: Promise<EngineClient> | null = null;
    const getClient = async () => {
      if (!clientPromise) {
        clientPromise = import('@/ml/bot').then(({ EngineClient }) => new EngineClient());
      }
      return clientPromise;
    };
    void import('@/ml/inference').then(({ rankMoves }) => {
      (globalThis as Record<string, unknown>).chessbotML = {
        ready: async () => (await getClient()).whenReady(),
        predict: async (fen: string) => (await getClient()).predict(fen),
        go: async (fen: string, difficulty: Difficulty = 'strong') =>
          (await getClient()).go(fen, difficulty),
        analyze: async (fen: string, sims = 200) => (await getClient()).analyze(fen, sims),
        rankMoves,
      };
    });
  }, []);

  return (
    <>
      <Layout />
      <Toaster />
    </>
  );
}
