import { useEffect, useRef, useState } from 'react';
import { chatMessages, GroqError } from '@/coach';
import { useCoach } from '@/store/coachStore';
import { useReview } from '@/store/reviewStore';
import { useCoachContext } from './useCoachContext';
import { CoachApiKeySetup } from './CoachApiKeySetup';
import { Markdown } from './Markdown';
import { Button } from './Button';

const SUGGESTED = [
  'Why is this position dangerous?',
  'What should I have played here?',
  'Is this a known opening line?',
  "What's the main threat?",
];

/** Position-aware free-form chat with the coach. */
export function CoachChat() {
  const ctx = useCoachContext();
  const hasKey = useCoach((s) => !!s.apiKey);
  const chat = useCoach((s) => s.chat);
  const cacheKey = useReview((s) => s.cacheKey);
  const setChatOpen = useCoach((s) => s.setChatOpen);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (cacheKey) void useCoach.getState().loadChat(cacheKey);
  }, [cacheKey]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [chat]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = (question: string) => {
    const q = question.trim();
    if (!q || sending || !ctx) return;
    const coach = useCoach.getState();
    const client = coach.client();
    if (!client) return;

    setError('');
    setInput('');
    coach.pushUser(q);
    const history = coach.chat; // includes the just-pushed user msg
    coach.pushAssistant('');
    setSending(true);
    coach.noteRequest();

    const ac = new AbortController();
    abortRef.current = ac;
    void (async () => {
      try {
        const messages = chatMessages(ctx, history.slice(0, -1), q);
        for await (const tok of client.chatStream(messages, { signal: ac.signal })) {
          if (ac.signal.aborted) return;
          coach.appendToLast(tok);
        }
        coach.saveChat();
      } catch (e) {
        const msg =
          e instanceof GroqError && e.kind === 'rate_limit'
            ? 'Rate limited — try again shortly.'
            : e instanceof GroqError && e.kind === 'auth'
              ? 'Check your API key in settings.'
              : 'Coach unavailable right now.';
        coach.appendToLast(`_${msg}_`);
        setError(msg);
        coach.saveChat();
      } finally {
        setSending(false);
      }
    })();
  };

  return (
    <div className="coach-chat">
      <div className="coach-chat__head">
        <span className="coach-chat__title">Chat with coach</span>
        <div className="coach-chat__actions">
          <button className="link-btn" onClick={() => useCoach.getState().clearChat()}>
            Clear
          </button>
          <button className="link-btn" onClick={() => setChatOpen(false)}>
            Close
          </button>
        </div>
      </div>

      {!hasKey ? (
        <CoachApiKeySetup />
      ) : (
        <>
          <div className="coach-chat__messages" ref={listRef}>
            {chat.length === 0 && (
              <div className="coach-chat__suggest">
                {SUGGESTED.map((s) => (
                  <button key={s} className="chip" onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {chat.map((m, i) => (
              <div key={i} className={`coach-msg coach-msg--${m.role}`}>
                {m.role === 'assistant' ? <Markdown text={m.content || '…'} /> : m.content}
              </div>
            ))}
          </div>
          {error && <div className="error-text">{error}</div>}
          <form
            className="coach-chat__input"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              className="input"
              placeholder="Ask about this position…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
            />
            <Button variant="primary" type="submit" disabled={sending || !input.trim()}>
              {sending ? '…' : 'Send'}
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
