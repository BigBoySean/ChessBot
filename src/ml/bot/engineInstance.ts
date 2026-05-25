import { EngineClient } from './engineClient';

let instance: EngineClient | null = null;

/** Lazily create the shared engine client (spawns the worker + loads tfjs on
 *  first use, so nothing ML-related touches the initial page load). */
export function getEngine(): EngineClient {
  return (instance ??= new EngineClient());
}

export function hasEngine(): boolean {
  return instance !== null;
}
