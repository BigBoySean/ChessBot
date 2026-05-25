import { useMemo } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { botValueToCp, type EvalSample, type MoveAnnotation } from '@/analysis';
import type { EngineView } from '@/store/reviewStore';
import { CLASSIFICATION_META, FLAGGED } from './reviewClassification';

const MAX_CP = 500; // clamp at ±5 pawns
const W = 100;
const H = 100;

/** White-POV centipawns for a sample under the selected engine view. */
function sampleCp(sample: EvalSample | undefined, view: EngineView): number {
  if (!sample) return 0;
  const cp = view === 'bot' ? botValueToCp(sample.botValueWhite ?? 0) : sample.eval.cp;
  return Math.max(-MAX_CP, Math.min(MAX_CP, cp));
}

const cx = (ply: number, n: number) => (n <= 0 ? 0 : (ply / n) * W);
const cy = (cp: number) => H / 2 - (cp / MAX_CP) * (H / 2);

interface EvalGraphProps {
  samples: EvalSample[];
  moves: MoveAnnotation[];
  currentPly: number;
  view: EngineView;
  onJump: (ply: number) => void;
}

/** Eval curve from White's perspective (positive = White better), clamped at
 *  ±5 pawns. Mistakes/blunders show as colored dots; click anywhere to jump. */
export function EvalGraph({ samples, moves, currentPly, view, onJump }: EvalGraphProps) {
  const n = Math.max(1, samples.length - 1);

  const area = useMemo(() => {
    if (samples.length === 0) return '';
    const pts = samples.map((s) => `${cx(s.ply, n)},${cy(sampleCp(s, view))}`);
    return `0,${H / 2} ${pts.join(' ')} ${cx(samples.length - 1, n)},${H / 2}`;
  }, [samples, view, n]);

  const line = useMemo(
    () => samples.map((s) => `${cx(s.ply, n)},${cy(sampleCp(s, view))}`).join(' '),
    [samples, view, n],
  );

  const dots = useMemo(
    () =>
      moves
        .filter((m) => FLAGGED.has(m.classification))
        .map((m) => ({
          ply: m.ply,
          x: cx(m.ply + 1, n),
          y: cy(sampleCp(samples[m.ply + 1], view)),
          tone: CLASSIFICATION_META[m.classification].tone,
        })),
    [moves, samples, view, n],
  );

  const jumpFromEvent = (e: ReactPointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = (e.clientX - rect.left) / rect.width;
    onJump(Math.round(Math.max(0, Math.min(1, frac)) * n));
  };

  return (
    <svg
      className="eval-graph"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      onPointerDown={jumpFromEvent}
      role="img"
      aria-label="Evaluation graph; click to jump to a move"
    >
      <rect x={0} y={0} width={W} height={H / 2} className="eval-graph__white" />
      <rect x={0} y={H / 2} width={W} height={H / 2} className="eval-graph__black" />
      {area && <polygon className="eval-graph__area" points={area} />}
      <line x1={0} y1={H / 2} x2={W} y2={H / 2} className="eval-graph__axis" />
      {samples.length > 1 && <polyline className="eval-graph__line" points={line} />}
      <line
        className="eval-graph__cursor"
        x1={cx(currentPly, n)}
        y1={0}
        x2={cx(currentPly, n)}
        y2={H}
      />
      {dots.map((d) => (
        <circle
          key={d.ply}
          cx={d.x}
          cy={d.y}
          r={2.2}
          className={`eval-graph__dot eval-graph__dot--${d.tone}`}
          onPointerDown={(e) => {
            e.stopPropagation();
            onJump(d.ply);
          }}
        />
      ))}
    </svg>
  );
}
