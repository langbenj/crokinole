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
  /**
   * Actors and props it moves. Two gags run side by side only when both name theirs and no name is shared.
   * A gag without this always plays alone.
   */
  uses?: string[];
  /** A surprise: plays about once in ten minutes, never on a cue. */
  rare?: true;
  /** Only as an answer to something at the board, never by itself, and as often as there is cause: applause, a wince. */
  answer?: true;
  /** Something is broken or lies on the floor at its end: it stays so. The last picture is kept, and what it used is left to it. */
  stay?: true;
  /** How often it is chosen beside the others, 1 = like any other. */
  weight?: number;
  /** May it start now? For gags that need somebody to be in his place. */
  ready?(): boolean;
  /** Called every frame with 0 <= t <= duration. Must be a pure function of t (poses, not increments). */
  play(t: number): void;
  /** Puts everything back. Called once after the last frame. */
  reset(): void;
}

/** Who is taken right now, by a gag or by the room's own life. Shared by everything in a room. */
export class Busy {
  private held = new Map<string, string>();
  /** Takes all the names for `who`, or none. */
  claim(who: string, names: readonly string[]): boolean {
    if (!this.free(names, who)) return false;
    for (const n of names) this.held.set(n, who);
    return true;
  }
  release(who: string): void { for (const [n, w] of this.held) if (w === who) this.held.delete(n); }
  free(names: readonly string[], except?: string): boolean { return names.every((n) => !this.held.has(n) || this.held.get(n) === except); }
  /** Names a gag is waiting for. Ambient life finishes what it does with them and starts nothing new. */
  readonly wanted = new Set<string>();
  by(name: string): string | undefined { return this.held.get(name); }
}

type Level = Exclude<GagLevel, 'off'>;
/** Seconds from the start of one gag to the next. In 'less' the clock only runs while nothing plays. */
const GAP: Record<Level, [number, number]> = { full: [8, 16], less: [35, 60] };
const RARE: Record<Level, [number, number]> = { full: [420, 780], less: [900, 1500] };
const SIDE_BY_SIDE: Record<Level, number> = { full: 2, less: 1 };
const CUE_COOLDOWN: Record<Level, number> = { full: 4, less: 8 };
/** Quiet after a gag before the next one, unless they overlap. */
const BREATH = 2;
/** Not one of the last three; rooms with many gags remember longer. */
const MEMORY = 3, LONG = 6;
/** The next gag is chosen a little early, so that the people it needs can put down what they hold. */
const EARLY = 7, PATIENCE = 22;

export class GagScheduler {
  /** 1 = viewer sits at +z (looks at the -z half), -1 = viewer sits at -z. Set from the camera. */
  viewerSide: 1 | -1 = 1;
  readonly running: { gag: Gag; time: number }[] = [];
  readonly gags: Gag[];
  readonly busy: Busy;
  /** Everything happens once while a room is open; nothing starts over. */
  once = false; private readonly told = new Set<string>();
  private wait: number;
  private rareWait: number;
  private recent: string[] = [];
  private sinceEnd = 99;
  private sinceStart = 99;
  private pending: Cue | null = null;
  private pendingAge = 0; private lately: Cue | null = null; private answered = ''; /** A second one joins in, a moment later. */ private also: { cue: Cue; in: number } | null = null;
  private rnd: () => number;
  private next: Gag | null = null;
  private nextAge = 0;
  private level: Level = 'full';

  constructor(gags: Gag[], rnd: () => number = Math.random, busy = new Busy()) {
    this.gags = gags;
    this.rnd = rnd;
    this.busy = busy;
    this.wait = this.between(GAP.full) * 0.6;
    this.rareWait = this.between(RARE.full) * 0.7;
  }

  /** The gag that has been running longest. */
  get active(): Gag | null { return this.running[0]?.gag ?? null; }
  get time(): number { return this.running[0]?.time ?? 0; }
  set time(t: number) { if (this.running[0]) this.running[0].time = t; }

  /** More jokes for a room that is already open. */
  add(...gags: Gag[]): void { this.gags.push(...gags); }

  private between([a, b]: [number, number]): number { return a + (b - a) * this.rnd(); }
  private visible(g: Gag): boolean { return g.side === 0 || g.side === -this.viewerSide; }

  /** May run beside what is running now. */
  private goes(g: Gag): boolean {
    if (g.answer) return this.running.filter((r) => r.gag.answer).length < 2 && !this.running.some((r) => r.gag.uses?.some((u) => g.uses?.includes(u))) && (g.ready?.() ?? true); // whoever is not in the joke may look up from it
    if (this.told.has(g.id) || this.running.length >= SIDE_BY_SIDE[this.level]) return false;
    if (this.running.length && (!g.uses || this.running.some((r) => !r.gag.uses || r.gag.uses.some((u) => g.uses!.includes(u))))) return false;
    return g.ready?.() ?? true;
  }
  private fits(g: Gag): boolean { return this.goes(g) && this.busy.free(g.uses ?? []); }

  private pick(cue: Cue | null, rare = false, now = true): Gag | null {
    const seen = this.gags.filter((g) => this.visible(g) && !g.rare && !g.answer && !this.told.has(g.id)), memory = Math.max(MEMORY, Math.min(LONG, Math.floor(seen.length * 0.6)));
    let pool = this.gags.filter((g) => this.visible(g) && !!g.rare === rare && !this.told.has(g.id) && (now ? this.fits(g) : g.ready?.() ?? true));
    pool = cue ? pool.filter((g) => g.cues?.includes(cue)) : pool.filter((g) => !g.answer);
    if (cue && pool.some((g) => g.answer)) { // an answer comes at once or not at all; not the one that came last, if there is another
      const now = pool.filter((g) => g.answer), other = now.filter((g) => g.id !== this.answered), from = other.length ? other : now; if (this.rnd() < 0.8) return from[Math.floor(this.rnd() * from.length)] ?? null;
    }
    const last = this.recent[this.recent.length - 1], old = this.recent.slice(-memory);
    const fresh = pool.filter((g) => !old.includes(g.id));
    if (fresh.length) pool = fresh;
    else {
      if (seen.length > memory + 1) return null; // better a pause than the same joke again
      const others = pool.filter((g) => g.id !== last);
      if (others.length) { const age = (g: Gag) => this.recent.lastIndexOf(g.id); pool = [others.reduce((a, b) => (age(b) < age(a) ? b : a))]; }
      else if (cue || this.running.length) return null; // never the same one twice in a row
    }
    let r = this.rnd() * pool.reduce((a, g) => a + (g.weight ?? 1), 0);
    return pool.find((g) => (r -= g.weight ?? 1) < 0) ?? null;
  }

  private plan(g: Gag | null, patience = PATIENCE): void { this.next = g; this.nextAge = patience; this.busy.wanted.clear(); for (const u of g?.uses ?? []) this.busy.wanted.add(u); }

  private begin(g: Gag): void {
    this.plan(null);
    this.busy.claim(`gag:${g.id}`, g.uses ?? []);
    this.running.push({ gag: g, time: 0 });
    if (g.answer) { const cue = this.lately; this.answered = g.id; if (cue && !this.also) this.also = { cue, in: 0.35 + 0.5 * this.rnd() }; else this.also = null; g.play(0); return; } // jokes keep their own time
    this.recent.push(g.id);
    if (this.recent.length > LONG) this.recent.shift();
    this.sinceStart = 0;
    this.wait = this.between(GAP[this.level]);
    g.play(0);
  }

  private end(r: { gag: Gag; time: number }): void {
    this.running.splice(this.running.indexOf(r), 1); const through = r.time >= r.gag.duration; if (this.once && through && !r.gag.answer) this.told.add(r.gag.id);
    if (!(this.once && through && r.gag.stay)) { r.gag.reset(); this.busy.release(`gag:${r.gag.id}`); }
    this.sinceEnd = 0;
  }

  /** Plays one now, alone, whatever the timer says. Used by the dev page. */
  start(id: string): boolean {
    const g = this.gags.find((x) => x.id === id);
    if (!g) return false;
    this.stop(); this.told.delete(id); this.busy.release(`gag:${id}`);
    this.begin(g);
    return true;
  }

  cue(kind: Cue): void { this.pending = this.lately = kind; this.pendingAge = 0; this.also = null; }

  stop(): void { for (const r of [...this.running]) this.end(r); }

  update(dt: number, ctx: { calm: boolean; gags: GagLevel }): void {
    if (ctx.gags === 'off') { this.stop(); this.plan(null); this.pending = null; return; }
    if (ctx.gags !== this.level) { this.level = ctx.gags; this.wait = Math.min(this.wait, this.between(GAP[this.level])); this.rareWait = Math.min(this.rareWait, this.between(RARE[this.level])); }
    // A gag that has begun is allowed to finish: stopping halfway draws more attention.
    for (const r of [...this.running]) {
      r.time += dt;
      if (r.time >= r.gag.duration) { r.gag.play(r.gag.duration); this.end(r); }
      else r.gag.play(r.time);
    }
    this.sinceStart += dt;
    if (this.running.length) this.sinceEnd = 0; else this.sinceEnd += dt;
    if (!this.running.length || this.level === 'full') this.wait -= dt;
    this.rareWait -= dt;
    if (this.pending) {
      this.pendingAge += dt;
      if (this.pendingAge > 6) this.pending = null;
    }
    if (ctx.calm) return;
    let g: Gag | null = null;
    if (this.also && (this.also.in -= dt) <= 0) { const cue = this.also.cue, two = this.gags.filter((x) => x.answer && x.id !== this.answered && x.cues?.includes(cue) && this.visible(x) && this.fits(x)); if (two.length) this.begin(two[Math.floor(this.rnd() * two.length)]!); this.also = null; }
    if (this.pending && this.pendingAge < 1.5) { const now = this.pick(this.pending); if (now?.answer) { this.pending = null; this.begin(now); return; } }
    if (this.pending) {
      const rest = CUE_COOLDOWN[this.level], ok = this.running.length ? this.sinceStart > rest : this.sinceEnd > rest;
      if (this.level === 'less' && ok && this.rnd() >= 0.3) this.pending = null;
      else if (ok && (g = this.pick(this.pending))) this.pending = null;
      else if (ok && !this.running.length) { const w = this.pick(this.pending, false, false); if (w) { this.plan(w, 8); this.wait = Math.min(this.wait, 0); this.pending = null; } }
    }
    const quiet = this.running.length > 0 || this.sinceEnd >= BREATH;
    if (!g && this.next && (this.nextAge -= dt) < 0) { this.plan(null); this.wait = Math.max(this.wait, 1); }
    if (!g && !this.next && this.wait <= EARLY) this.plan((this.rareWait <= 0 ? this.pick(null, true, false) : null) ?? this.pick(null, false, false));
    if (!g && this.next && this.wait <= 0 && quiet && this.fits(this.next)) { g = this.next; if (g.rare) this.rareWait = this.between(RARE[this.level]); }
    if (!g && this.wait < -4 && quiet) g = this.pick(null); // whoever it was is still busy: something else, then
    if (g) this.begin(g);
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
