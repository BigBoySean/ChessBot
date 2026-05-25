import { useGame } from '@/store/gameStore';
import { useBot } from '@/store/botStore';
import { useSettings } from '@/store/settingsStore';

/** Vertical eval bar (White advantage fills from the bottom). */
export function EvalBar() {
  const show = useSettings((s) => s.showEvalBar);
  const mode = useGame((s) => s.mode);
  const evalWhite = useBot((s) => s.evalWhite);

  if (!show || mode !== 'bot') return null;

  const v = Math.max(-1, Math.min(1, evalWhite ?? 0));
  const whitePct = ((v + 1) / 2) * 100;
  const label = `${v > 0 ? '+' : ''}${v.toFixed(1)}`;

  return (
    <div className="eval-bar" title={`Engine eval (White): ${v.toFixed(2)}`}>
      <div className="eval-bar__white" style={{ height: `${whitePct}%` }} />
      <span className={`eval-bar__num${v >= 0 ? ' eval-bar__num--white' : ''}`}>{label}</span>
    </div>
  );
}
