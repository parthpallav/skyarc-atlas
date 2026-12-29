import { validationError } from "../../lib/errors.js";

const MAX_PENDING = 5;
const EXPIRES_MS = 10 * 60_000;

interface Pending {
  parts: Buffer[];
  bytes: number;
  startedAt: number;
}

/**
 * Holds the pieces of files still being uploaded, in memory: the API runs as one process,
 * and an upload cut short by a restart is simply sent again.
 */
export function createPartStore(maxBytes: number) {
  const pending = new Map<string, Pending>();

  /** Returns the whole file after the last piece, otherwise null. */
  return function add(key: string, index: number, count: number, part: Buffer): Buffer | null {
    for (const [k, v] of pending) if (Date.now() - v.startedAt > EXPIRES_MS) pending.delete(k);
    if (index === 0) pending.delete(key);
    const current = pending.get(key) ?? { parts: [], bytes: 0, startedAt: Date.now() };
    if (index !== current.parts.length || index >= count) {
      pending.delete(key);
      throw validationError("The upload was interrupted. Please choose the file again.");
    }
    if (index === 0 && pending.size >= MAX_PENDING) throw validationError("Other uploads are running. Try again in a few minutes.");
    const next = { parts: [...current.parts, part], bytes: current.bytes + part.length, startedAt: current.startedAt };
    if (next.bytes > maxBytes) {
      pending.delete(key);
      throw validationError(`Use a file of ${Math.round(maxBytes / 1024 / 1024)} MB or less.`);
    }
    if (next.parts.length < count) {
      pending.set(key, next);
      return null;
    }
    pending.delete(key);
    return Buffer.concat(next.parts);
  };
}
