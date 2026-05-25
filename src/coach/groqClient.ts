/**
 * Thin wrapper over Groq's OpenAI-compatible chat-completions endpoint. Streams
 * tokens (SSE), retries rate-limits/5xx with exponential backoff, and maps errors
 * to friendly, typed failures. The API key travels ONLY in the Authorization
 * header to api.groq.com and is never logged.
 */
export const DEFAULT_MODEL = 'llama-3.3-70b-versatile';
export const FAST_MODEL = 'llama-3.1-8b-instant';
export const GROQ_MODELS = [DEFAULT_MODEL, FAST_MODEL] as const;

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

export interface GroqMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOpts {
  model?: string;
  signal?: AbortSignal;
  temperature?: number;
  maxRetries?: number;
  retryBaseMs?: number;
}

export type GroqErrorKind = 'auth' | 'rate_limit' | 'network' | 'server' | 'unknown';

export class GroqError extends Error {
  constructor(
    message: string,
    public kind: GroqErrorKind,
  ) {
    super(message);
    this.name = 'GroqError';
  }
}

/** Rough token estimate (~4 chars/token) for budgeting context size. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/** Content delta from one SSE `data:` payload, or null (e.g. for [DONE] / role frames). */
export function parseDelta(data: string): string | null {
  if (data === '[DONE]') return null;
  try {
    const j = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
    return j.choices?.[0]?.delta?.content ?? null;
  } catch {
    return null;
  }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class GroqClient {
  constructor(
    private readonly apiKey: string,
    private readonly defaultModel: string = DEFAULT_MODEL,
  ) {}

  /** Stream assistant content token-by-token. */
  async *chatStream(messages: GroqMessage[], opts: ChatOpts = {}): AsyncGenerator<string> {
    const res = await this.request(messages, true, opts);
    const reader = res.body?.getReader();
    if (!reader) throw new GroqError('No response stream from the coach.', 'server');
    const decoder = new TextDecoder();
    let buf = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const frames = buf.split('\n\n');
      buf = frames.pop() ?? '';
      for (const frame of frames) {
        for (const line of frame.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (data === '[DONE]') return;
          const delta = parseDelta(data);
          if (delta) yield delta;
        }
      }
    }
  }

  /** Non-streaming convenience: collect the full response. */
  async chat(messages: GroqMessage[], opts: ChatOpts = {}): Promise<string> {
    let out = '';
    for await (const token of this.chatStream(messages, opts)) out += token;
    return out;
  }

  /** Lightweight key check: a tiny request, no retries. */
  async validateKey(): Promise<{ ok: boolean; error?: string }> {
    try {
      await this.chat([{ role: 'user', content: 'ping' }], { maxRetries: 0, temperature: 0 });
      return { ok: true };
    } catch (e) {
      if (e instanceof GroqError && e.kind === 'auth')
        return { ok: false, error: 'Invalid API key.' };
      return { ok: false, error: e instanceof Error ? e.message : 'Validation failed.' };
    }
  }

  private async request(
    messages: GroqMessage[],
    stream: boolean,
    opts: ChatOpts,
  ): Promise<Response> {
    const maxRetries = opts.maxRetries ?? 3;
    const base = opts.retryBaseMs ?? 800;
    const body = JSON.stringify({
      model: opts.model ?? this.defaultModel,
      messages,
      stream,
      temperature: opts.temperature ?? 0.5,
    });

    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
          body,
          signal: opts.signal,
        });
      } catch (e) {
        if (opts.signal?.aborted) throw e;
        throw new GroqError('Network error reaching the coach.', 'network');
      }

      if (res.ok) return res;
      if (res.status === 401 || res.status === 403) {
        throw new GroqError('Invalid or unauthorized API key.', 'auth');
      }
      if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
        await delay(base * 2 ** attempt);
        continue;
      }
      if (res.status === 429) {
        throw new GroqError('Coach hit the rate limit — try again in a moment.', 'rate_limit');
      }
      throw new GroqError(
        `Coach error (HTTP ${res.status}).`,
        res.status >= 500 ? 'server' : 'unknown',
      );
    }
  }
}
