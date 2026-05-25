/// <reference lib="webworker" />
import { ChessModel } from '@/ml/inference/ChessModel';
import { Mcts } from '@/ml/mcts';
import { DIFFICULTIES, MOVE_TIME_CAP_MS, type Difficulty } from '@/ml/bot/difficulty';

const ctx = self as unknown as DedicatedWorkerGlobalScope;

const model = new ChessModel();
let mcts: Mcts | null = null;
let modelUrl: string | null = null;
let stopRequested = false;

const engine = (): Mcts => (mcts ??= new Mcts({ evaluate: (fen) => model.predict(fen) }));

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

type InMessage =
  | { type: 'load'; url?: string }
  | { type: 'reset' }
  | { type: 'stop' }
  | { type: 'predict'; id: number; fen: string }
  | { type: 'go'; id: number; fen: string; difficulty: Difficulty }
  | { type: 'analyze'; id: number; fen: string; simulations: number };

ctx.onmessage = async (e: MessageEvent<InMessage>) => {
  const msg = e.data;
  try {
    switch (msg.type) {
      case 'load': {
        if (msg.url) modelUrl = msg.url;
        await ensureLoaded();
        ctx.postMessage({ type: 'ready' });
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
      case 'go':
      case 'analyze': {
        await ensureLoaded();
        stopRequested = false;
        const sims = msg.type === 'go' ? DIFFICULTIES[msg.difficulty].simulations : msg.simulations;
        const temperature = msg.type === 'go' ? DIFFICULTIES[msg.difficulty].temperature : 0;
        const result = await engine().search(msg.fen, {
          simulations: sims,
          temperature,
          maxTimeMs: MOVE_TIME_CAP_MS,
          yieldToEventLoop: true,
          signal: () => stopRequested,
          onProgress: (p) => ctx.postMessage({ type: 'progress', id: msg.id, ...p }),
        });
        ctx.postMessage({ type: 'search', id: msg.id, result });
        break;
      }
    }
  } catch (err) {
    const id = 'id' in msg ? msg.id : undefined;
    ctx.postMessage({ type: 'error', id, error: String(err) });
  }
};
