import { useState } from 'react';
import { useCoach } from '@/store/coachStore';
import { Button } from './Button';

/** API-key entry, validation, and clearing. Used in settings and as the inline
 *  first-run prompt when the coach is invoked without a key. */
export function CoachApiKeySetup({ compact = false }: { compact?: boolean }) {
  const apiKey = useCoach((s) => s.apiKey);
  const keyStatus = useCoach((s) => s.keyStatus);
  const validating = useCoach((s) => s.validating);
  const setKey = useCoach((s) => s.setKey);
  const clearKey = useCoach((s) => s.clearKey);
  const validate = useCoach((s) => s.validate);
  const [draft, setDraft] = useState('');

  if (apiKey) {
    return (
      <div className="coach-key">
        <div className="coach-key__status">
          API key set
          {keyStatus === 'valid' && <span className="coach-key__ok"> ✓ validated</span>}
          {keyStatus === 'invalid' && <span className="coach-key__bad"> ✗ invalid</span>}
        </div>
        <div className="btn-grid">
          <Button onClick={() => void validate()} disabled={validating}>
            {validating ? 'Validating…' : 'Validate'}
          </Button>
          <Button variant="ghost" onClick={clearKey}>
            Clear key
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="coach-key">
      {!compact && (
        <p className="hint-text">
          The AI coach needs a free Groq API key. Get one in ~60 seconds at{' '}
          <a href="https://console.groq.com" target="_blank" rel="noopener noreferrer">
            console.groq.com
          </a>{' '}
          → API Keys. The free tier is generous (~30 requests/minute).
        </p>
      )}
      <input
        className="input"
        type="password"
        placeholder="Paste your Groq API key (gsk_…)"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        autoComplete="off"
      />
      <Button
        variant="primary"
        style={{ width: '100%', marginTop: 6 }}
        disabled={!draft.trim()}
        onClick={() => {
          setKey(draft);
          setDraft('');
          void validate();
        }}
      >
        Save key
      </Button>
    </div>
  );
}
