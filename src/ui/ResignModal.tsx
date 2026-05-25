import { useGame } from '@/store/gameStore';
import { useBot } from '@/store/botStore';
import { Modal } from './Modal';
import { Button } from './Button';

export function ResignModal() {
  const suggested = useBot((s) => s.resignSuggested);
  const setResign = useBot((s) => s.setResign);
  const botColor = useGame((s) => s.botColor);
  const resign = useGame((s) => s.resign);
  const over = useGame((s) => s.status.over);

  if (!suggested || over || !botColor) return null;
  const human = botColor === 'w' ? 'b' : 'w';

  return (
    <Modal title="Resign?" onClose={() => setResign(false)}>
      <p className="modal-text">
        The engine evaluates the position as lost for you. Would you like to resign, or play on?
      </p>
      <div className="modal__row">
        <Button variant="ghost" onClick={() => setResign(false)}>
          Play on
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            resign(human);
            setResign(false);
          }}
        >
          Resign
        </Button>
      </div>
    </Modal>
  );
}
