/// <reference lib="webworker" />
import * as tf from '@tensorflow/tfjs';
import { ChessModel } from '@/ml/inference/ChessModel';
import { Mcts } from '@/ml/mcts';
import type { Evaluator } from '@/ml/mcts';
import { personalizeEvaluator } from '@/ml/mcts/personalized';
import { DIFFICULTIES, MOVE_TIME_CAP_MS, type Difficulty } from '@/ml/bot/difficulty';
import { Personalizer, type LearnResult } from '@/ml/personalization/personalizer';
import { humanSamplesFromPgn } from '@/ml/personalization/samples';
import { repositories, setDeviceId } from '@/persistence';

const ctx = self as unknown as DedicatedWorkerGlobalScope;

const model = new ChessModel();

/** Objective NN evaluator (used for analysis/learning and as the base for play). */
const base: Evaluator = { evaluate: (fen) => model.predict(fen) };
/** What the play search currently uses — swapped to a personalized wrapper per move. */
let activeEval: Evaluator = base;

let mcts: Mcts | null = null; // play tree (reused across a game's moves)
let analysisMcts: Mcts | null = null; // objective tree for hints/eval/learning
let modelUrl: string | null = null;
let stopRequested = false;

let personalizer: Personalizer | null = null;
let personalizerReady: Promise<void> | null = null;

/** Sims used when re-analyzing the human's positions to detect blunders. */
const LEARN_SIMS = 96;

const engine = (): Mcts => (mcts ??= new Mcts({ evaluate: (fen) => activeEval.evaluate(fen) }));
const analyzer = (): Mcts => (analysisMcts ??= new Mcts(base));

const FALLBACK_MODEL = '/models/model-best/model.json';

/** Resolve the base model path from the manifest (never hardcode a version). */
async function resolveModelUrl(): Promise<string> {
  if (modelUrl) return modelUrl;
  try {
    const res = await fetch('/models/manifest.json', { cache: 'no-cache' });
    if (res.ok) {
      const manifest = (await res.json()) as { current?: string };
      if (manifest.current) return `/models/${manifest.current}/model.json`;
    }
  } catch {
    // Fall back below.
  }
  return FALLBACK_MODEL;
}

async function ensureLoaded(): Promise<void> {
  if (!model.loaded) await model.load(await resolveModelUrl());
}

/** Build the personalizer once the main model is loaded (idempotent, lazy). */
function ensurePersonalizer(): Promise<void> {
  if (personalizerReady) return personalizerReady;
  const main = model.layers;
  if (!main) return Promise.resolve();
  personalizer = new Personalizer(tf, main, {
    playerModel: repositories.playerModel,
    positionMemory: repositories.positionMemory,
  });
  personalizerReady = personalizer.init().catch((e) => {
    // A bad/empty profile shouldn't break play — fall back to no personalization.
    personalizer = null;
    console.error('personalizer init failed', e);
  });
  return personalizerReady;
}

interface PersonalizeInfo {
  enabled: boolean;
  botColor: 'w' | 'b';
}

type InMessage =
  | { type: 'load'; url?: string; deviceId?: string }
  | { type: 'reset' }
  | { type: 'stop' }
  | { type: 'predict'; id: number; fen: string }
  | { type: 'go'; id: number; fen: string; difficulty: Difficulty; personalize?: PersonalizeInfo }
  | { type: 'analyze'; id: number; fen: string; simulations: number }
  | { type: 'learn'; id: number; gameId: string; pgn: string; humanColor: 'w' | 'b' };

ctx.onmessage = async (e: MessageEvent<InMessage>) => {
  const msg = e.data;
  try {
    switch (msg.type) {
      case 'load': {
        if (msg.deviceId) setDeviceId(msg.deviceId);
        if (msg.url) modelUrl = msg.url;
        await ensureLoaded();
        ctx.postMessage({ type: 'ready' });
        void ensurePersonalizer(); // warm the profile without blocking readiness
        break;
      }
      case 'reset': {
        engine().reset();
        break;
      }
      case 'stop': {
        stopRequested = true;
        break;
      }
      case 'predict': {
        await ensureLoaded();
        const p = await model.predict(msg.fen);
        ctx.postMessage({ type: 'prediction', id: msg.id, policy: p.policy, value: p.value }, [
          p.policy.buffer,
        ]);
        break;
      }
      case 'go': {
        await ensureLoaded();
        stopRequested = false;

        // Apply personalization for this move (constant within a game).
        activeEval = base;
        if (msg.personalize?.enabled) {
          await ensurePersonalizer();
          const hooks = personalizer?.hooks(msg.personalize.botColor, true);
          if (hooks) activeEval = personalizeEvaluator(base, hooks);
        }

        const { simulations, temperature } = DIFFICULTIES[msg.difficulty];
        const result = await engine().search(msg.fen, {
          simulations,
          temperature,
          maxTimeMs: MOVE_TIME_CAP_MS,
          yieldToEventLoop: true,
          signal: () => stopRequested,
          onProgress: (p) => ctx.postMessage({ type: 'progress', id: msg.id, ...p }),
        });
        ctx.postMessage({ type: 'search', id: msg.id, result });
        break;
      }
      case 'analyze': {
        await ensureLoaded();
        stopRequested = false;
        // Objective analysis (hints / eval bar): always the base evaluator.
        const result = await analyzer().search(msg.fen, {
          simulations: msg.simulations,
          temperature: 0,
          maxTimeMs: MOVE_TIME_CAP_MS,
          yieldToEventLoop: true,
          signal: () => stopRequested,
          onProgress: (p) => ctx.postMessage({ type: 'progress', id: msg.id, ...p }),
        });
        ctx.postMessage({ type: 'search', id: msg.id, result });
        break;
      }
      case 'learn': {
        await ensureLoaded();
        await ensurePersonalizer();
        let result: LearnResult | null = null;
        if (personalizer) {
          const samples = humanSamplesFromPgn(msg.pgn, msg.humanColor);
          result = await personalizer.learnFromGame(samples, msg.gameId, async (fen) => {
            const r = await analyzer().search(fen, {
              simulations: LEARN_SIMS,
              temperature: 0,
              maxTimeMs: MOVE_TIME_CAP_MS,
            });
            return r.visitCounts;
          });
        }
        ctx.postMessage({ type: 'learned', id: msg.id, result });
        break;
      }
    }
  } catch (err) {
    const id = 'id' in msg ? msg.id : undefined;
    ctx.postMessage({ type: 'error', id, error: String(err) });
  }
};
