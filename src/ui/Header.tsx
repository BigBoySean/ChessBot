import { useGame } from '@/store/gameStore';
import { useSettings } from '@/store/settingsStore';
import { IconButton } from './Button';

export function Header() {
  const soundEnabled = useSettings((s) => s.soundEnabled);
  const toggleSound = useSettings((s) => s.toggleSound);
  const showCoordinates = useSettings((s) => s.showCoordinates);
  const toggleCoordinates = useSettings((s) => s.toggleCoordinates);
  const flip = useGame((s) => s.flipBoard);

  return (
    <header className="app-header">
      <div className="app-title">
        <img className="logo" src="/favicon.svg" alt="" />
        ChessBot
      </div>
      <div className="header-actions">
        <IconButton
          icon="hash"
          label="Toggle coordinates"
          onClick={toggleCoordinates}
          variant={showCoordinates ? 'default' : 'ghost'}
        />
        <IconButton
          icon={soundEnabled ? 'sound-on' : 'sound-off'}
          label="Toggle sound"
          onClick={toggleSound}
          variant={soundEnabled ? 'default' : 'ghost'}
        />
        <IconButton icon="flip" label="Flip board" onClick={flip} variant="ghost" />
      </div>
    </header>
  );
}
