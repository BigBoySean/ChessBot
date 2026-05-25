import type { MoveClassification } from '@/analysis';

/** Presentation for each move classification: badge symbol, label, and tone
 *  (which maps to a CSS color). Shared by the move list, eval graph dots, and
 *  summary so they never drift. */
export interface ClsMeta {
  symbol: string;
  label: string;
  tone: 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'info';
}

export const CLASSIFICATION_META: Record<MoveClassification, ClsMeta> = {
  best: { symbol: '★', label: 'Best', tone: 'best' },
  excellent: { symbol: '✓', label: 'Excellent', tone: 'good' },
  good: { symbol: '✓', label: 'Good', tone: 'good' },
  inaccuracy: { symbol: '?!', label: 'Inaccuracy', tone: 'inaccuracy' },
  mistake: { symbol: '?', label: 'Mistake', tone: 'mistake' },
  blunder: { symbol: '??', label: 'Blunder', tone: 'blunder' },
  missed_mate: { symbol: '⚑', label: 'Missed mate', tone: 'blunder' },
  only_move: { symbol: '◻', label: 'Only move', tone: 'info' },
  book: { symbol: '📖', label: 'Book', tone: 'info' },
};

/** Classifications worth flagging on the eval graph, with their dot color tone. */
export const FLAGGED: ReadonlySet<MoveClassification> = new Set([
  'inaccuracy',
  'mistake',
  'blunder',
  'missed_mate',
]);
