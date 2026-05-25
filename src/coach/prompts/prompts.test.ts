// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import type { ReviewResult } from '@/analysis';
import { buildChessContext } from '../contextBuilder';
import { explainBlunderUserMessage, explainBlunderMessages } from './explainBlunder';
import { chatMessages } from './chatTurn';

function mockReview(pgn: string, blunderPly?: number): ReviewResult {
  const g = new Chess();
  g.loadPgn(pgn);
  const moves = g.history({ verbose: true }).map((m, i) => ({
    ply: i,
    color: m.color,
    san: m.san,
    uci: m.lan,
    classification: i === (blunderPly ?? -1) - 1 ? 'blunder' : 'good',
    cpLoss: i === (blunderPly ?? -1) - 1 ? 900 : 0,
    evalBefore: { cp: 20, mate: null },
    evalAfter: { cp: i === (blunderPly ?? -1) - 1 ? -900 : 20, mate: null },
    bestMove: 'g7g6',
    bestSan: 'g6',
    bestLine: ['g7g6'],
  }));
  return {
    schemaVersion: 1,
    engine: 'test',
    depth: 18,
    moves,
    evalSamples: [],
    summary: { white: {}, black: {} },
    includeBotView: false,
  } as unknown as ReviewResult;
}

// ply 6 = Black's Nf6, the scholar's-mate blunder.
const review = mockReview('1. e4 e5 2. Bc4 Bc5 3. Qh5 Nf6 4. Qxf7#', 6);
const ctx = buildChessContext(review, 6, { humanColor: 'black' });

describe('explainBlunderUserMessage grounding', () => {
  const msg = explainBlunderUserMessage(ctx);

  it('includes the move played, classification and eval swing', () => {
    expect(msg).toContain('Nf6');
    expect(msg).toContain('blunder');
    expect(msg).toMatch(/was .* → now/);
  });

  it('includes the grounded scholar’s-mate motif and the f7 square', () => {
    expect(msg).toMatch(/Scholar's mate/i);
    expect(msg).toContain('f7');
  });

  it('includes the engine better move', () => {
    expect(msg).toContain('g6');
  });

  it('wraps into system + user messages', () => {
    const messages = explainBlunderMessages(ctx);
    expect(messages[0]!.role).toBe('system');
    expect(messages[0]!.content).toMatch(/GROUND every claim/);
    expect(messages[1]!.role).toBe('user');
  });
});

describe('chatMessages', () => {
  it('prepends the system prompt, history, and a grounded question', () => {
    const messages = chatMessages(
      ctx,
      [
        { role: 'user', content: 'earlier q' },
        { role: 'assistant', content: 'earlier a' },
      ],
      'what is the threat?',
    );
    expect(messages[0]!.role).toBe('system');
    expect(messages.at(-1)!.content).toContain('what is the threat?');
    expect(messages.at(-1)!.content).toMatch(/position context/i);
  });

  it('caps history to the last 10 turns', () => {
    const long = Array.from({ length: 30 }, (_, i) => ({
      role: (i % 2 ? 'assistant' : 'user') as 'assistant' | 'user',
      content: `m${i}`,
    }));
    const messages = chatMessages(ctx, long, 'q');
    // system + 10 history + 1 user question
    expect(messages.length).toBe(12);
  });
});
