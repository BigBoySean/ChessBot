import { useEffect } from 'react';
import { applyThemeColors, getTheme } from '@/themes';
import { useSettings } from '@/store/settingsStore';
import { useGame } from '@/store/gameStore';
import { useBoard } from '@/store/boardStore';
import { playCue, setSoundMuted } from '@/lib/sound';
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

  return (
    <>
      <Layout />
      <Toaster />
    </>
  );
}
