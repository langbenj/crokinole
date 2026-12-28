/** Time source. Rooms and the lobby never touch Date or setTimeout directly, so tests can run on fake time. */
export interface Clock {
  now(): number;
  /** Runs fn once after ms. Returns a cancel function that is safe to call at any time. */
  after(ms: number, fn: () => void): () => void;
}

export const realClock: Clock = {
  now: () => Date.now(),
  after(ms, fn) {
    const h = setTimeout(fn, Math.max(0, ms));
    return () => clearTimeout(h);
  },
};
