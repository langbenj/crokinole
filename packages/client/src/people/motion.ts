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
/** The same, but the way there also begins softly: the target itself is followed first. Arrives about as soon as a plain spring of the same speed. */
export class Glide extends Spring {
  private goal: number;
  constructor(x = 0, omega = 8) { super(x, omega); this.goal = x; }
  override step(target: number, dt: number, omega = this.omega): number { this.goal += (target - this.goal) * (1 - Math.exp(-2.6 * omega * dt)); return super.step(this.goal, dt, omega * 1.3); }
  override snap(x: number): void { super.snap(x); this.goal = x; }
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

/** Height map of table, rail and the hand that lies underneath, with sloped flanks so that whatever slides over it rises early and smoothly. */
export class HandGround {
  private static N = 72; private static C = 0.0075; private h = new Float32Array(HandGround.N ** 2).fill(-9); private ox = 0; private oz = 0; private any_ = false;
  clear(): void { this.h.fill(-9); this.any_ = false; }
  cover(rig: { at(n: string): { x: number; z: number } }, side: 'l' | 'r', arm: { each(f: (x: number, y: number, z: number) => void): void }, /** 0: something slides about over it and must begin to rise well before; 1: it lies still and may lie close */ still = 1): void {
    const { N, C } = HandGround, h = this.h, w = rig.at(`middle1_${side}`); this.ox = w.x - (N * C) / 2; this.oz = w.z - (N * C) / 2; this.any_ = true;
    arm.each((x, y, z) => { const i = Math.floor((x - this.ox) / C), j = Math.floor((z - this.oz) / C); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const p = i + a, q = j + b; // each point covers its neighbours too: the skin's own mesh is no finer than that
      if (p >= 0 && q >= 0 && p < N && q < N) { const k = q * N + p, v = y - (a && b ? 0.002 : a || b ? 0.001 : 0); if (v > h[k]!) h[k] = v; } } });
    const s = C * lerp(1.3, 2, still), d = s * 1.414; // flanks fall at about sixty degrees, or forty for a hand on its way
    for (let j = 1; j < N; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; h[k] = Math.max(h[k]!, h[k - 1]! - s, h[k - N]! - s, h[k - N - 1]! - d, h[k - N + 1]! - d); }
    for (let j = N - 2; j >= 0; j--) for (let i = N - 2; i > 0; i--) { const k = j * N + i; h[k] = Math.max(h[k]!, h[k + 1]! - s, h[k + N]! - s, h[k + N + 1]! - d, h[k + N - 1]! - d); }
  }
  /** How much of the hand underneath does not count yet, metres: it comes in slowly, so that nothing is thrown up by it. */
  sunk = 0;
  /** 0..1: how fast the hand goes that is asking. One on its way begins to rise well before the rail; one that lies there may lie right beside it. */
  hurry = 0;
  /** Rail with a flank toward the table. */
  readonly table = (x: number, z: number): number => { const r = Math.hypot(x, z), y = Math.max(TABLE_TOP, solidAt(x, z, 0.004)); /* past the edge the table goes on, so a hand that overhangs stays level */ const inner = BOARD.surfaceR + BOARD.ditchWidth; if (r > inner - 0.016 && r <= inner) return Math.max(y, BOARD.railHeight * clamp((r - inner + 0.016) / 0.007)); /* a ramp up to the rail from inside too, since hands are felt at sample points only */ return r > OUT ? Math.max(y, BOARD.railHeight - (r - OUT) * lerp(3, 0.9, this.hurry)) : y; };
  readonly any = (x: number, z: number): number => {
    const y = this.table(x, z); if (!this.any_) return y; const { N, C } = HandGround, a = (x - this.ox) / C - 0.5, b = (z - this.oz) / C - 0.5, i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i > N - 2 || j > N - 2) return y;
    const u = a - i, w = b - j, h = this.h, k = j * N + i; return Math.max(y, (h[k]! * (1 - u) + h[k + 1]! * u) * (1 - w) + (h[k + N]! * (1 - u) + h[k + N + 1]! * u) * w - this.sunk);
  };
}
