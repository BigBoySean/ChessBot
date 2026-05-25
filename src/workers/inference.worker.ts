/// <reference lib="webworker" />
import { ChessModel } from '@/ml/inference/ChessModel';

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const model = new ChessModel();

type InMessage = { type: 'load'; url: string } | { type: 'predict'; id: number; fen: string };

ctx.onmessage = async (e: MessageEvent<InMessage>) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      await model.load(msg.url);
      ctx.postMessage({ type: 'ready' });
    } else if (msg.type === 'predict') {
      const p = await model.predict(msg.fen);
      ctx.postMessage({ type: 'result', id: msg.id, policy: p.policy, value: p.value }, [
        p.policy.buffer,
      ]);
    }
  } catch (err) {
    const id = msg.type === 'predict' ? msg.id : undefined;
    ctx.postMessage({ type: 'error', id, error: String(err) });
  }
};
