import type { ChessContext, CtxEval, MotifResult } from '../types';
import type { GroqMessage } from '../groqClient';
import { SYSTEM_PROMPT } from './systemPrompt';

export function formatEval(e: Pick<CtxEval, 'cp' | 'mate'>): string {
  if (e.mate != null) {
    return e.mate === 0
      ? 'checkmate'
      : `mate in ${Math.abs(e.mate)} for ${e.mate > 0 ? 'White' : 'Black'}`;
  }
  const p = e.cp / 100;
  return `${p >= 0 ? '+' : ''}${p.toFixed(1)} (White's perspective)`;
}

const motifLines = (motifs: MotifResult[]): string =>
  motifs.length ? motifs.map((m) => `- ${m.description}`).join('\n') : '- none';

/** Turn a ChessContext into the grounded user message for an auto-explanation. */
export function explainBlunderUserMessage(ctx: ChessContext): string {
  const mover = ctx.isHumanMove ? 'You' : 'The opponent';
  const hanging = ctx.hangingAfter
    .map((h) => `${h.color === 'w' ? 'white' : 'black'} ${pieceWord(h.piece)} on ${h.square}`)
    .join(', ');

  return [
    `Position analysis at move ${Math.ceil(ctx.ply / 2)} (ply ${ctx.ply}).`,
    `${mover} (${ctx.humanColor}) played: ${ctx.moveSan}`,
    `Engine evaluation: was ${formatEval(ctx.evalBefore)} → now ${formatEval(ctx.evalAfter)}.`,
    `This is classified as: ${ctx.classification.replace('_', ' ')} (lost ${(ctx.cpLoss / 100).toFixed(1)} pawns).`,
    ctx.bestMove
      ? `Engine's better move: ${ctx.bestMove.san}. Line: ${ctx.bestMove.line.join(' ') || '(none)'}. Eval after best: ${formatEval(ctx.bestMove.eval)}.`
      : '',
    ctx.opening
      ? `Opening: ${ctx.opening.name}${ctx.opening.variation ? `, ${ctx.opening.variation}` : ''} (${ctx.opening.eco}).`
      : '',
    '',
    `Tactical motifs BEFORE the move:\n${motifLines(ctx.motifsBefore)}`,
    `Tactical motifs AFTER the move:\n${motifLines(ctx.motifsAfter)}`,
    `Hanging pieces after the move: ${hanging || 'none'}.`,
    '',
    `Explain in 2-4 sentences why ${ctx.isHumanMove ? 'this move' : "the opponent's move"} was a ${ctx.classification.replace('_', ' ')} and what would have been better. Reference relevant motifs and principles by name.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function explainBlunderMessages(ctx: ChessContext): GroqMessage[] {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: explainBlunderUserMessage(ctx) },
  ];
}

function pieceWord(p: string): string {
  return { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }[p] ?? p;
}
