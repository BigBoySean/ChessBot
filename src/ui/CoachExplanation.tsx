import { useEffect, useRef, useState } from 'react';
import { explainBlunderMessages, GroqError } from '@/coach';
import type { ChessContext } from '@/coach/types';
import { useCoach } from '@/store/coachStore';
import { useReview } from '@/store/reviewStore';
import { useCoachContext } from './useCoachContext';
import { Markdown } from './Markdown';
import { Button } from './Button';

type Phase = 'idle' | 'loading' | 'streaming' | 'done' | 'error';

const FLAGGED = new Set(['mistake', 'blunder', 'missed_mate']);

function friendly(e: unknown): string {
  if (e instanceof GroqError) {
    if (e.kind === 'auth') return 'Coach unavailable — check your API key in settings.';
    if (e.kind === 'rate_limit') return 'Coach hit the rate limit — try again in a moment.';
    return 'Coach unavailable right now.';
  }
  return 'Coach unavailable right now.';
}

/** Streaming coach explanation shown below the walkthrough card. Auto-runs on
 *  flagged moves; offers a manual trigger otherwise. Renders nothing without a key. */
export function CoachExplanation() {
  const ctx = useCoachContext();
  const ply = useReview((s) => s.ply);
  const moves = useReview((s) => s.moves);
  const hasKey = useCoach((s) => !!s.apiKey);
  const autoExplain = useCoach((s) => s.autoExplain);
  const autoInacc = useCoach((s) => s.autoExplainInaccuracies);
  const useStream = useCoach((s) => s.stream);
  const setChatOpen = useCoach((s) => s.setChatOpen);

  const current = ply >= 1 ? moves[ply - 1] : undefined;
  const cls = current?.classification;
  const eligible = !!cls && (FLAGGED.has(cls) || (cls === 'inaccuracy' && autoInacc));

  const [phase, setPhase] = useState<Phase>('idle');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const ctxRef = useRef<ChessContext | null>(ctx);
  useEffect(() => {
    ctxRef.current = ctx;
  }, [ctx]);

  const explain = (c: ChessContext) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const client = useCoach.getState().client();
    if (!client) return;
    useCoach.getState().noteRequest();
    setPhase('loading');
    setText('');
    setError('');
    void (async () => {
      try {
        const messages = explainBlunderMessages(c);
        if (useStream) {
          setPhase('streaming');
          for await (const tok of client.chatStream(messages, { signal: ac.signal })) {
            if (ac.signal.aborted) return;
            setText((t) => t + tok);
          }
        } else {
          const full = await client.chat(messages, { signal: ac.signal });
          if (ac.signal.aborted) return;
          setText(full);
        }
        setPhase('done');
      } catch (e) {
        if (ac.signal.aborted) return;
        setError(friendly(e));
        setPhase('error');
      }
    })();
  };

  // Auto-explain when landing on a flagged move (re-runs as the eligible ply changes).
  const autoTarget = eligible && autoExplain && hasKey ? ply : -1;
  useEffect(() => {
    if (autoTarget >= 0 && ctxRef.current) {
      explain(ctxRef.current);
    } else {
      abortRef.current?.abort();
      setPhase('idle');
      setText('');
      setError('');
    }
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoTarget]);

  if (!hasKey || !current) return null;

  return (
    <div className="coach-card">
      <div className="coach-card__head">
        <span className="coach-card__title">Coach</span>
        {useCoach.getState().requestsThisMinute() > 0 && (
          <span className="coach-card__usage">
            {useCoach.getState().requestsThisMinute()}/30 this min
          </span>
        )}
      </div>

      {phase === 'idle' && (
        <Button onClick={() => ctx && explain(ctx)} disabled={!ctx}>
          Ask coach about this move
        </Button>
      )}
      {phase === 'loading' && <div className="coach-card__status">Asking the coach…</div>}
      {(phase === 'streaming' || phase === 'done') && (
        <>
          <Markdown text={text || '…'} />
          {phase === 'done' && (
            <Button variant="ghost" onClick={() => setChatOpen(true)}>
              Ask a follow-up
            </Button>
          )}
        </>
      )}
      {phase === 'error' && <div className="error-text">{error}</div>}
    </div>
  );
}
