import { Chess } from 'chess.js';
import { encodeMove } from '@/ml/encoding';

export interface RankedMove {
  from: string;
  to: string;
  promotion?: string;
  san: string;
  /** Policy index 0..4671. */
  index: number;
  /** Probability renormalized over the legal moves in this position. */
  prob: number;
}

/**
 * Rank the legal moves of a position by the network's policy. Probabilities are
 * renormalized over legal moves (the raw 4672-way softmax includes illegal
 * indices). Used by the hint UI and for inference sanity checks.
 */
export function rankMoves(policy: Float32Array, fen: string, topK = Infinity): RankedMove[] {
  const chess = new Chess(fen);
  const scored: RankedMove[] = chess.moves({ verbose: true }).map((m) => {
    const index = encodeMove(m);
    const entry: RankedMove = {
      from: m.from,
      to: m.to,
      san: m.san,
      index,
      prob: policy[index] ?? 0,
    };
    if (m.promotion) entry.promotion = m.promotion;
    return entry;
  });

  const sum = scored.reduce((acc, s) => acc + s.prob, 0) || 1;
  for (const s of scored) s.prob /= sum;
  scored.sort((a, b) => b.prob - a.prob);
  return Number.isFinite(topK) ? scored.slice(0, topK) : scored;
}
