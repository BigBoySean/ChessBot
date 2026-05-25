import type * as tfTypes from '@tensorflow/tfjs';
import type { MoveStat } from '../mcts/types';
import { NUM_PLANES } from '../encoding';

/**
 * Position memory: the second half of personalization. After each game the
 * worker re-analyzes the human's own moves; wherever a move was materially worse
 * than the engine's pick (a *blunder*), it stores the position, the embedding,
 * and the better move. During later searches the bot biases toward positions
 * that resemble these recorded weaknesses (cosine similarity in embedding space),
 * steering the human back into territory they've struggled with.
 *
 * The embedding is the 64-unit penultimate value-head layer of the *main* net:
 * a learned, position-aware summary that's far cheaper to compare than re-running
 * search. This module is pure (tf injected, no React, no IndexedDB) — the worker
 * owns the orchestration and the {@link PositionMemoryRepository} owns storage.
 */

/** The penultimate value-head layer of the main net (64 ReLU units). */
export const VALUE_EMBED_LAYER = 'value_dense';
export const EMBED_DIM = 64;

/** Value-scale loss (q in [-1,1]) at or above which a move counts as a blunder. */
export const BLUNDER_THRESHOLD = 0.3;

/** Cosine similarity at or above which a position "resembles" a stored weakness. */
export const SIMILARITY_THRESHOLD = 0.85;

type Tf = typeof tfTypes;

/**
 * A sub-model of the main net that outputs the 64-dim value-head embedding. It
 * *shares* the main net's layers (no extra weights), so it must live as long as
 * the main model and must never be disposed independently — disposing it would
 * free the main net's layers too.
 */
export function createEmbeddingModel(
  tf: Tf,
  mainModel: tfTypes.LayersModel,
  layerName: string = VALUE_EMBED_LAYER,
): tfTypes.LayersModel {
  const layer = mainModel.getLayer(layerName);
  return tf.model({ inputs: mainModel.inputs, outputs: layer.output as tfTypes.SymbolicTensor });
}

/** Embed a single position (its input planes) into the 64-dim space. */
export function embedPosition(
  tf: Tf,
  embedModel: tfTypes.LayersModel,
  planes: Float32Array,
): number[] {
  return tf.tidy(() => {
    const xs = tf.tensor4d(planes, [1, 8, 8, NUM_PLANES]);
    const out = embedModel.predict(xs) as tfTypes.Tensor;
    return Array.from(out.dataSync());
  });
}

export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

/**
 * How much value the player gave up versus the engine's best root move, on the
 * [-1,1] value scale (q is from the mover's perspective — and the human *is* the
 * mover at their own positions). Returns null if the played move wasn't searched.
 */
export function moveValueLoss(stats: MoveStat[], playedMove: string): number | null {
  if (stats.length === 0) return null;
  const played = stats.find((s) => s.move === playedMove);
  if (!played || played.visits === 0) return null;
  let best = -Infinity;
  for (const s of stats) if (s.q > best) best = s.q;
  return best - played.q;
}

export function isBlunder(valueLoss: number, threshold: number = BLUNDER_THRESHOLD): boolean {
  return valueLoss >= threshold;
}

/** Dedup key: board + side-to-move + the move played (clocks ignored). */
export function positionHash(fen: string, uciMove: string): string {
  const parts = fen.split(' ');
  return `${parts[0]} ${parts[1]} ${uciMove}`;
}

export interface SimilarHit<T> {
  record: T;
  similarity: number;
}

/** The stored memory most similar to `query`, or null if there are none. */
export function mostSimilar<T extends { embedding: number[] }>(
  query: ArrayLike<number>,
  memories: readonly T[],
): SimilarHit<T> | null {
  let best: SimilarHit<T> | null = null;
  for (const record of memories) {
    const similarity = cosineSimilarity(query, record.embedding);
    if (!best || similarity > best.similarity) best = { record, similarity };
  }
  return best;
}
