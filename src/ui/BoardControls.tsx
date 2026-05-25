import { useGame } from '@/store/gameStore';
import { IconButton } from './Button';

export function BoardControls() {
  const atStart = useGame((s) => s.atStart);
  const atEnd = useGame((s) => s.atEnd);
  const ply = useGame((s) => s.ply);
  const goToPly = useGame((s) => s.goToPly);
  const goToStart = useGame((s) => s.goToStart);
  const goToEnd = useGame((s) => s.goToEnd);
  const flip = useGame((s) => s.flipBoard);

  return (
    <div className="nav-row">
      <IconButton icon="flip" label="Flip board" variant="default" onClick={flip} />
      <IconButton
        icon="first"
        label="First move"
        variant="default"
        disabled={atStart}
        onClick={goToStart}
      />
      <IconButton
        icon="prev"
        label="Previous move"
        variant="default"
        disabled={atStart}
        onClick={() => goToPly(ply - 1)}
      />
      <IconButton
        icon="next"
        label="Next move"
        variant="default"
        disabled={atEnd}
        onClick={() => goToPly(ply + 1)}
      />
      <IconButton
        icon="last"
        label="Last move"
        variant="default"
        disabled={atEnd}
        onClick={goToEnd}
      />
    </div>
  );
}
