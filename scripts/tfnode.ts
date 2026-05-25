// Loads tfjs-node with the Node 24 compatibility shim. Node 24 removed the long-
// deprecated util.isNullOrUndefined / isNull / isArray that tfjs-core 4.x still
// calls; re-add them on the real util singleton before any TF op runs.
import util from 'node:util';
import * as tfNode from '@tensorflow/tfjs-node';

const u = util as unknown as Record<string, unknown>;
if (typeof u.isNullOrUndefined !== 'function') {
  u.isNullOrUndefined = (v: unknown) => v === null || v === undefined;
}
if (typeof u.isNull !== 'function') u.isNull = (v: unknown) => v === null;
if (typeof u.isArray !== 'function') u.isArray = Array.isArray;

export const tf = tfNode;
export type TF = typeof tfNode;
