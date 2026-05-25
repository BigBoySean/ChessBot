/// <reference types="node" />
// TF.js 4.x (tfjs-core) still calls util.isNullOrUndefined / isNull / isArray,
// which Node 24 removed. Re-add them on the real util singleton (via require so
// the module object is mutable) before any TF op runs. Node/test-only shim.
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const util = req('node:util') as Record<string, unknown>;

if (typeof util.isNullOrUndefined !== 'function') {
  util.isNullOrUndefined = (v: unknown) => v === null || v === undefined;
}
if (typeof util.isNull !== 'function') {
  util.isNull = (v: unknown) => v === null;
}
if (typeof util.isArray !== 'function') {
  util.isArray = Array.isArray;
}
