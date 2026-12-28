/** Small motion helpers: springs, easing, seeded randomness and the shapes that arms must stay out of. */
import { BOARD } from '@crok/shared';
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
/** 0 -> 1 -> 0 over [0, len] with soft shoulders. */
export const bump = (t: number, len: number, rise = 0.2, fall = 0.3) => smooth(t / rise) * smooth((len - t) / fall);

/** Critically damped spring, exact for any dt, so it can never overshoot or blow up at low frame rates. */
export class Spring {
  v = 0;
  constructor(public x = 0, public omega = 8) {}
  step(target: number, dt: number, omega = this.omega): number {
    const e = Math.exp(-omega * dt), d = this.x - target, c = this.v + omega * d;
    this.x = target + (d + c * dt) * e; this.v = (this.v - omega * c * dt) * e;
    return this.x;
  }
  snap(x: number): void { this.x = x; this.v = 0; }
}
export function rng(seed: number): () => number {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Slow wandering in -1..1 from a few unrelated sines. */
export const drift = (t: number, k: number) => (Math.sin(t * 0.61 + k * 1.7) + Math.sin(t * 0.37 + k * 4.1) * 0.8 + Math.sin(t * 1.13 + k * 2.3) * 0.35) / 2.15;

export const TABLE_TOP = -0.052;
export const TABLE_HALF = 0.55;
export const SEAT_TOP = TABLE_TOP - 0.74 + 0.45;
export const FLOOR = TABLE_TOP - 0.74;
export const CHAIR_Z = 0.85;
const OUT = BOARD.surfaceR + BOARD.ditchWidth + BOARD.railWidth;
/** Height of the solid thing under a point: board, ditch, rail, table, or nothing past the table edge. Edges are ramped by `soft` for smooth solving. */
export function solidAt(x: number, z: number, soft = 0.012): number {
  const r = Math.hypot(x, z);
  if (r < OUT + soft) {
    const wall = BOARD.surfaceR + BOARD.ditchWidth;
    if (r > OUT) return lerp(BOARD.railHeight, TABLE_TOP, (r - OUT) / soft);
    if (r > wall) return BOARD.railHeight;
    if (r > wall - soft) return lerp(0, BOARD.railHeight, (r - wall + soft) / soft);
    return 0; // the ditch counts as board: nothing should dip into it
  }
  const e = Math.max(Math.abs(x), Math.abs(z)) - TABLE_HALF;
  if (e < 0) return TABLE_TOP;
  return e < soft ? TABLE_TOP - (e / soft) * 0.2 : -9;
}
