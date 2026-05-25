import { useState } from 'react';
import { useGame, type GameMode } from '@/store/gameStore';
import { useBoard } from '@/store/boardStore';
import { useBot } from '@/store/botStore';
import { useSettings, type ColorChoice } from '@/store/settingsStore';
import { DIFFICULTIES, DIFFICULTY_ORDER, type Difficulty } from '@/ml/bot/difficulty';
import { Modal } from './Modal';
import { Button } from './Button';

interface SegOption<T> {
  value: T;
  label: string;
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: SegOption<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`seg__btn${o.value === value ? ' seg__btn--active' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function NewGameModal({ onClose }: { onClose: () => void }) {
  const startGame = useGame((s) => s.startGame);
  const resetBoard = useBoard((s) => s.reset);
  const resetBot = useBot((s) => s.reset);
  const lastMode = useSettings((s) => s.lastMode);
  const lastDifficulty = useSettings((s) => s.lastDifficulty);
  const lastColorChoice = useSettings((s) => s.lastColorChoice);
  const remember = useSettings((s) => s.rememberGameSetup);

  const [mode, setMode] = useState<GameMode>(lastMode);
  const [difficulty, setDifficulty] = useState<Difficulty>(lastDifficulty);
  const [colorChoice, setColorChoice] = useState<ColorChoice>(lastColorChoice);

  const start = () => {
    remember({ mode, difficulty, colorChoice });
    resetBot();
    resetBoard();
    if (mode === 'human') {
      startGame({ mode: 'human' });
    } else {
      const human =
        colorChoice === 'random'
          ? Math.random() < 0.5
            ? 'w'
            : 'b'
          : colorChoice === 'white'
            ? 'w'
            : 'b';
      startGame({ mode: 'bot', botColor: human === 'w' ? 'b' : 'w', difficulty });
    }
    onClose();
  };

  return (
    <Modal title="New game" onClose={onClose}>
      <div className="field">
        <span className="field__label">Opponent</span>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'human', label: 'vs Human' },
            { value: 'bot', label: 'vs Bot' },
          ]}
        />
      </div>

      {mode === 'bot' && (
        <>
          <div className="field">
            <span className="field__label">Difficulty</span>
            <Segmented
              value={difficulty}
              onChange={setDifficulty}
              options={DIFFICULTY_ORDER.map((d) => ({ value: d, label: DIFFICULTIES[d].label }))}
            />
            <div className="hint-text">{DIFFICULTIES[difficulty].blurb}</div>
          </div>
          <div className="field">
            <span className="field__label">You play</span>
            <Segmented
              value={colorChoice}
              onChange={setColorChoice}
              options={[
                { value: 'white', label: 'White' },
                { value: 'black', label: 'Black' },
                { value: 'random', label: 'Random' },
              ]}
            />
          </div>
        </>
      )}

      <div className="modal__row">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" onClick={start}>
          Start
        </Button>
      </div>
    </Modal>
  );
}
