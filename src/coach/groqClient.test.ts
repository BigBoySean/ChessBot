// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GroqClient, GroqError, estimateTokens, parseDelta } from './groqClient';

function sseResponse(chunks: string[], status = 200): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (const ch of chunks) c.enqueue(new TextEncoder().encode(ch));
      c.close();
    },
  });
  return new Response(stream, { status });
}

const frame = (content: string) =>
  `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;

afterEach(() => vi.unstubAllGlobals());

describe('parseDelta / estimateTokens', () => {
  it('extracts content deltas and ignores [DONE]/garbage', () => {
    expect(parseDelta(JSON.stringify({ choices: [{ delta: { content: 'hi' } }] }))).toBe('hi');
    expect(parseDelta('[DONE]')).toBeNull();
    expect(parseDelta('not json')).toBeNull();
    expect(parseDelta(JSON.stringify({ choices: [{ delta: {} }] }))).toBeNull();
  });
  it('estimates tokens at ~4 chars each', () => {
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('a'.repeat(400))).toBe(100);
  });
});

describe('GroqClient.chatStream', () => {
  it('yields deltas across chunk boundaries and stops at [DONE]', async () => {
    // Split an SSE frame across two network chunks to exercise buffering.
    const full = frame('Hello') + frame(', coach') + 'data: [DONE]\n\n';
    const mid = Math.floor(full.length / 2);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(sseResponse([full.slice(0, mid), full.slice(mid)])),
    );
    const client = new GroqClient('key');
    const tokens: string[] = [];
    for await (const t of client.chatStream([{ role: 'user', content: 'hi' }])) tokens.push(t);
    expect(tokens.join('')).toBe('Hello, coach');
  });

  it('sends the key only in the Authorization header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([frame('ok'), 'data: [DONE]\n\n']));
    vi.stubGlobal('fetch', fetchMock);
    await new GroqClient('secret-key').chat([{ role: 'user', content: 'hi' }]);
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers.Authorization).toBe('Bearer secret-key');
    expect(init.body).not.toContain('secret-key'); // key not in the payload
  });
});

describe('GroqClient error handling', () => {
  it('maps 401 to an auth error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })));
    const v = await new GroqClient('bad').validateKey();
    expect(v.ok).toBe(false);
    expect(v.error).toMatch(/invalid/i);
  });

  it('retries on 429 then succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 429 }))
      .mockResolvedValueOnce(sseResponse([frame('ok'), 'data: [DONE]\n\n']));
    vi.stubGlobal('fetch', fetchMock);
    const out = await new GroqClient('key').chat([{ role: 'user', content: 'hi' }], {
      retryBaseMs: 1,
    });
    expect(out).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives up on 429 after maxRetries with a rate_limit error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 429 })));
    await expect(
      new GroqClient('key').chat([{ role: 'user', content: 'hi' }], {
        maxRetries: 1,
        retryBaseMs: 1,
      }),
    ).rejects.toMatchObject({ kind: 'rate_limit' });
  });

  it('wraps network failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('boom')));
    await expect(
      new GroqClient('key').chat([{ role: 'user', content: 'hi' }], { maxRetries: 0 }),
    ).rejects.toBeInstanceOf(GroqError);
  });
});
