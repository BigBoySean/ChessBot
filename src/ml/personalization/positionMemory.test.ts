// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import * as tf from '@tensorflow/tfjs';
import { createModel } from '@/ml/model/network';
import { encodeBoard } from '@/ml/encoding';
import type { MoveStat } from '@/ml/mcts/types';
import {
  BLUNDER_THRESHOLD,
  cosineSimilarity,
  createEmbeddingModel,
  EMBED_DIM,
  embedPosition,
  isBlunder,
  mostSimilar,
  moveValueLoss,
  positionHash,
} from './positionMemory';

beforeAll(async () => {
  await tf.setBackend('cpu');
  await tf.ready();
});

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const stat = (move: string, q: number, visits = 10): MoveStat => ({ move, q, visits, p: 0.1 });

describe('cosineSimilarity', () => {
  it('is 1 for identical, -1 for opposite, 0 for orthogonal', () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1, 6);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1, 6);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 6);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0); // zero vector guard
  });
});

describe('blunder detection', () => {
  it('measures value lost vs the engine best move', () => {
    const stats = [stat('e2e4', 0.4), stat('d2d4', 0.35), stat('a2a3', -0.2)];
    expect(moveValueLoss(stats, 'e2e4')).toBeCloseTo(0, 6); // the best move loses nothing
    expect(moveValueLoss(stats, 'a2a3')).toBeCloseTo(0.6, 6);
    expect(moveValueLoss(stats, 'h2h4')).toBeNull(); // not searched
    expect(moveValueLoss([stat('e2e4', 0.4, 0)], 'e2e4')).toBeNull(); // zero-visit
  });

  it('thresholds value loss into a blunder', () => {
    expect(isBlunder(BLUNDER_THRESHOLD)).toBe(true);
    expect(isBlunder(0.6)).toBe(true);
    expect(isBlunder(0.1)).toBe(false);
  });
});

describe('positionHash', () => {
  it('ignores clocks but distinguishes the move played', () => {
    const a = `${START.split(' ').slice(0, 4).join(' ')} 0 1`;
    const b = `${START.split(' ').slice(0, 4).join(' ')} 9 30`;
    expect(positionHash(a, 'e2e4')).toBe(positionHash(b, 'e2e4'));
    expect(positionHash(a, 'e2e4')).not.toBe(positionHash(a, 'd2d4'));
  });
});

describe('mostSimilar', () => {
  it('returns the closest stored memory', () => {
    const mems = [
      { id: 'far', embedding: [-1, 0, 0] },
      { id: 'near', embedding: [0.9, 0.1, 0] },
      { id: 'mid', embedding: [0.5, 0.5, 0] },
    ];
    const hit = mostSimilar([1, 0, 0], mems)!;
    expect(hit.record.id).toBe('near');
    expect(hit.similarity).toBeGreaterThan(0.9);
    expect(mostSimilar([1, 0, 0], [])).toBeNull();
  });
});

describe('embedding model', () => {
  it('extracts a deterministic 64-dim value-head embedding from the main net', () => {
    const main = createModel(tf, { channels: 32, blocks: 2 });
    const embed = createEmbeddingModel(tf, main);
    const planes = encodeBoard(START);

    const a = embedPosition(tf, embed, planes);
    const b = embedPosition(tf, embed, planes);
    expect(a.length).toBe(EMBED_DIM);
    expect(a).toEqual(b); // deterministic

    // embed shares main's layers — disposing main frees both; never dispose both.
    main.dispose();
  });
});
