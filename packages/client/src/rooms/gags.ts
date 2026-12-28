/** Background comedy: small timelines and the scheduler that picks when they play. */

export type GagLevel = 'full' | 'less' | 'off';
export type Cue = 'twenty' | 'miss' | 'win';

export interface Gag {
  id: string;
  /** Length in seconds. */
  duration: number;
  /**
   * Which half of the room it plays in: -1 = the -z half (seen by the player at +z),
   * 1 = the +z half (seen by the player at -z), 0 = both can see it.
   */
  side: -1 | 0 | 1;
  /** Moments this gag suits. cue() prefers these. */
  cues?: Cue[];
  /** Called every frame with 0 <= t <= duration. Must be a pure function of t (poses, not increments). */
  play(t: number): void;
  /** Puts everything back. Called once after the last frame. */
  reset(): void;
}

const GAP: Record<Exclude<GagLevel, 'off'>, [number, number]> = { full: [25, 45], less: [70, 120] };
const CUE_COOLDOWN = 8;

export class GagScheduler {
  /** 1 = viewer sits at +z (looks at the -z half), -1 = viewer sits at -z. Set from the camera. */
  viewerSide: 1 | -1 = 1;
  active: Gag | null = null;
  time = 0;
  readonly gags: Gag[];
  private wait: number;
  private lastId = '';
  private sinceEnd = 99;
  private pending: Cue | null = null;
  private pendingAge = 0;
  private rnd: () => number;
  private level: Exclude<GagLevel, 'off'> = 'full';

  constructor(gags: Gag[], rnd: () => number = Math.random) {
    this.gags = gags;
    this.rnd = rnd;
    this.wait = this.gap() * 0.6;
  }

  private gap(): number {
    const [a, b] = GAP[this.level];
    return a + (b - a) * this.rnd();
  }

  private visible(g: Gag): boolean { return g.side === 0 || g.side === -this.viewerSide; }

  private pick(cue: Cue | null): Gag | null {
    let pool = this.gags.filter((g) => this.visible(g));
    if (cue) {
      const fit = pool.filter((g) => g.cues?.includes(cue));
      if (fit.length) pool = fit; else return null;
    }
    const fresh = pool.filter((g) => g.id !== this.lastId);
    if (fresh.length) pool = fresh;
    else if (cue) return null; // never the same one twice in a row
    return pool[Math.floor(this.rnd() * pool.length)] ?? null;
  }

  /** Plays one now, whatever the timer says. Used by the dev page. */
  start(id: string): boolean {
    const g = this.gags.find((x) => x.id === id);
    if (!g) return false;
    this.stop();
    this.active = g;
    this.lastId = g.id;
    this.time = 0;
    g.play(0);
    return true;
  }

  cue(kind: Cue): void { this.pending = kind; this.pendingAge = 0; }

  stop(): void {
    if (!this.active) return;
    this.active.reset();
    this.active = null;
    this.sinceEnd = 0;
    this.wait = this.gap();
  }

  update(dt: number, ctx: { calm: boolean; gags: GagLevel }): void {
    if (ctx.gags === 'off') { this.stop(); this.pending = null; return; }
    if (ctx.gags !== this.level) { this.level = ctx.gags; this.wait = Math.min(this.wait, this.gap()); }
    if (this.active) {
      // A gag that has begun is allowed to finish: stopping halfway draws more attention.
      this.time += dt;
      if (this.time >= this.active.duration) { this.active.play(this.active.duration); this.stop(); }
      else this.active.play(this.time);
      return;
    }
    this.sinceEnd += dt;
    this.wait -= dt;
    if (this.pending) {
      this.pendingAge += dt;
      if (this.pendingAge > 6) this.pending = null;
    }
    if (ctx.calm) return;
    let g: Gag | null = null;
    if (this.pending && this.sinceEnd > CUE_COOLDOWN && (this.level === 'full' || this.rnd() < 0.3)) {
      g = this.pick(this.pending);
      this.pending = null;
    } else if (this.pending && this.sinceEnd > CUE_COOLDOWN) this.pending = null;
    if (!g && this.wait <= 0) g = this.pick(null);
    if (g) this.start(g.id);
  }
}

// ---------------------------------------------------------------- timing helpers

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
/** Slow in, snap out. */
export const easeIn = (x: number) => { const t = clamp01(x); return t * t * t; };
export const easeOut = (x: number) => 1 - easeIn(1 - clamp01(x));
/** Overshoots a little then settles: good for a body catching itself. */
export const easeBack = (x: number, s = 1.70158) => { const t = clamp01(x) - 1; return t * t * ((s + 1) * t + s) + 1; };
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Keyframed value: track(t, [[0, 0], [1.2, 0.3], [1.5, 0.3], [1.7, 1, easeOut]]).
 * The easing on a key shapes the move that arrives at it. Default is smooth.
 */
export type Key = [time: number, value: number, ease?: (x: number) => number];
export function track(t: number, keys: Key[]): number {
  const first = keys[0]!;
  if (t <= first[0]) return first[1];
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i]!;
    if (t < k[0]) {
      const p = keys[i - 1]!;
      return mix(p[1], k[1], (k[2] ?? smooth)((t - p[0]) / (k[0] - p[0])));
    }
  }
  return keys[keys.length - 1]![1];
}
/** Height of a thrown object: leaves at t=0 with speed v, metres and seconds. */
export const ballistic = (t: number, v: number, g = 9.81) => v * t - 0.5 * g * t * t;
