import { useBot } from '@/store/botStore';

export function ThinkingIndicator() {
  const thinking = useBot((s) => s.thinking);
  const simsRun = useBot((s) => s.simsRun);
  const best = useBot((s) => s.thinkingBest);
  if (!thinking) return null;
  return (
    <div className="thinking" role="status" aria-live="polite">
      <span className="thinking__spinner" />
      Thinking… {simsRun} sims
      {best ? ` · best ${best}` : ''}
    </div>
  );
}
