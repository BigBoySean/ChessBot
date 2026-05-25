import { useState } from 'react';
import { GROQ_MODELS } from '@/coach';
import { useCoach } from '@/store/coachStore';
import { CoachApiKeySetup } from './CoachApiKeySetup';
import { Toggle } from './Toggle';
import { Button } from './Button';

/** Coach configuration: key, auto-explain behavior, model, and a connection test. */
export function CoachSettings() {
  const autoExplain = useCoach((s) => s.autoExplain);
  const autoInacc = useCoach((s) => s.autoExplainInaccuracies);
  const stream = useCoach((s) => s.stream);
  const model = useCoach((s) => s.model);
  const hasKey = useCoach((s) => !!s.apiKey);
  const setAutoExplain = useCoach((s) => s.setAutoExplain);
  const setAutoInacc = useCoach((s) => s.setAutoExplainInaccuracies);
  const setStream = useCoach((s) => s.setStream);
  const setModel = useCoach((s) => s.setModel);
  const requestsThisMinute = useCoach((s) => s.requestsThisMinute());

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState('');

  const testConnection = async () => {
    const client = useCoach.getState().client();
    if (!client) return;
    setTesting(true);
    setTestResult('');
    useCoach.getState().noteRequest();
    const t = performance.now();
    try {
      const out = await client.chat([{ role: 'user', content: 'Say "ok".' }], { maxRetries: 1 });
      setTestResult(`✓ ${Math.round(performance.now() - t)}ms — "${out.trim().slice(0, 40)}"`);
    } catch (e) {
      setTestResult(`✗ ${e instanceof Error ? e.message : 'failed'}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="panel">
      <div className="panel__title">AI Coach</div>
      <CoachApiKeySetup />

      {hasKey && (
        <>
          <Toggle
            label="Auto-explain blunders & mistakes"
            checked={autoExplain}
            onChange={() => setAutoExplain(!autoExplain)}
          />
          <Toggle
            label="Auto-explain inaccuracies too"
            checked={autoInacc}
            onChange={() => setAutoInacc(!autoInacc)}
          />
          <Toggle label="Stream responses" checked={stream} onChange={() => setStream(!stream)} />
          <div className="field">
            <label className="field__label" htmlFor="coach-model">
              Model
            </label>
            <select
              id="coach-model"
              className="input"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              {GROQ_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div className="btn-grid" style={{ marginTop: 6 }}>
            <Button onClick={() => void testConnection()} disabled={testing}>
              {testing ? 'Testing…' : 'Test connection'}
            </Button>
            <Button variant="ghost" onClick={() => useCoach.getState().clearChat()}>
              Reset chat
            </Button>
          </div>
          {testResult && <div className="hint-text">{testResult}</div>}
          <div className="hint-text">~{requestsThisMinute}/30 requests this minute</div>
        </>
      )}
    </div>
  );
}
