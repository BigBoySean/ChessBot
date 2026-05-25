/**
 * Static chess principles the coach may reference *by name* when they apply to the
 * grounded context. This is not analysis — it's vocabulary, so the LLM names
 * concepts consistently rather than inventing them.
 */
export const PRINCIPLES: string[] = [
  'Control the center (e4, d4, e5, d5).',
  'Develop knights before bishops; get minor pieces out early.',
  "Castle early for king safety; don't move the same piece twice in the opening without reason.",
  "Don't bring the queen out too early — it can be chased and lose tempo.",
  'A knight on the rim is dim; centralize knights.',
  'Rooks belong on open and half-open files; double rooks for pressure.',
  'Trade when ahead in material; avoid trades when behind, seek complications.',
  'Passed pawns must be pushed; create and support them in the endgame.',
  'King safety first — a weakened pawn shield (especially f2/f7) invites attacks.',
  'Look for loose (undefended) pieces — they are tactical targets.',
  'Before moving, ask what your opponent threatens.',
];

export const PRINCIPLES_BLOCK = PRINCIPLES.map((p) => `- ${p}`).join('\n');
