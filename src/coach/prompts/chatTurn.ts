import type { ChessContext, ChatMessage, MotifResult } from '../types';
import type { GroqMessage } from '../groqClient';
import { SYSTEM_PROMPT } from './systemPrompt';
import { formatEval } from './explainBlunder';

const MAX_HISTORY = 10;

const motifList = (motifs: MotifResult[]): string =>
  motifs.length ? motifs.map((m) => m.description).join('; ') : 'none';

/** Compact, grounded position block prepended (invisibly) to the user's question. */
export function chatContextBlock(ctx: ChessContext): string {
  return [
    `[Current position context — ply ${ctx.ply} of ${ctx.totalPlies}, ${ctx.sideToMove} to move]`,
    ctx.moveSan
      ? `Last move played: ${ctx.moveSan} (by ${ctx.isHumanMove ? 'you' : 'the opponent'}).`
      : 'Starting position.',
    `Engine eval: ${formatEval(ctx.evalAfter)}.`,
    ctx.bestMove ? `Engine's preferred move here: ${ctx.bestMove.san}.` : '',
    ctx.opening
      ? `Opening: ${ctx.opening.name}${ctx.opening.variation ? `, ${ctx.opening.variation}` : ''} (${ctx.opening.eco}).`
      : '',
    `Tactical motifs now: ${motifList(ctx.motifsAfter)}.`,
    ctx.hangingAfter.length
      ? `Hanging pieces: ${ctx.hangingAfter.map((h) => `${h.square}`).join(', ')}.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Build the full message list for a free-form chat turn (system + recent history + grounded question). */
export function chatMessages(
  ctx: ChessContext,
  history: ChatMessage[],
  question: string,
): GroqMessage[] {
  const recent = history.slice(-MAX_HISTORY).map((m) => ({ role: m.role, content: m.content }));
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    ...recent,
    { role: 'user', content: `${chatContextBlock(ctx)}\n\nQuestion: ${question}` },
  ];
}
