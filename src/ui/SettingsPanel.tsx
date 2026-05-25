import { PIECE_SETS, THEMES } from '@/themes';
import { useSettings } from '@/store/settingsStore';
import { Toggle } from './Toggle';

export function SettingsPanel() {
  const themeId = useSettings((s) => s.themeId);
  const pieceSetId = useSettings((s) => s.pieceSetId);
  const setTheme = useSettings((s) => s.setTheme);
  const setPieceSet = useSettings((s) => s.setPieceSet);
  const showCoordinates = useSettings((s) => s.showCoordinates);
  const showLegalMoves = useSettings((s) => s.showLegalMoves);
  const animations = useSettings((s) => s.animations);
  const soundEnabled = useSettings((s) => s.soundEnabled);
  const showEvalBar = useSettings((s) => s.showEvalBar);
  const showBotArrows = useSettings((s) => s.showBotArrows);
  const personalizeBot = useSettings((s) => s.personalizeBot);
  const toggleCoordinates = useSettings((s) => s.toggleCoordinates);
  const toggleLegalMoves = useSettings((s) => s.toggleLegalMoves);
  const toggleAnimations = useSettings((s) => s.toggleAnimations);
  const toggleSound = useSettings((s) => s.toggleSound);
  const toggleEvalBar = useSettings((s) => s.toggleEvalBar);
  const toggleBotArrows = useSettings((s) => s.toggleBotArrows);
  const togglePersonalize = useSettings((s) => s.togglePersonalize);

  return (
    <div className="panel">
      <div className="panel__title">Appearance</div>
      <div className="field">
        <label className="field__label" htmlFor="theme-select">
          Board theme
        </label>
        <select
          id="theme-select"
          className="input"
          value={themeId}
          onChange={(e) => setTheme(e.target.value)}
        >
          {THEMES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label className="field__label" htmlFor="piece-select">
          Piece set
        </label>
        <select
          id="piece-select"
          className="input"
          value={pieceSetId}
          onChange={(e) => setPieceSet(e.target.value)}
        >
          {PIECE_SETS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <Toggle label="Coordinates" checked={showCoordinates} onChange={toggleCoordinates} />
      <Toggle label="Legal move hints" checked={showLegalMoves} onChange={toggleLegalMoves} />
      <Toggle label="Animations" checked={animations} onChange={toggleAnimations} />
      <Toggle label="Sound" checked={soundEnabled} onChange={toggleSound} />
      <Toggle label="Eval bar (vs bot)" checked={showEvalBar} onChange={toggleEvalBar} />
      <Toggle label="Bot move arrows" checked={showBotArrows} onChange={toggleBotArrows} />
      <Toggle label="Personalize bot to me" checked={personalizeBot} onChange={togglePersonalize} />
    </div>
  );
}
