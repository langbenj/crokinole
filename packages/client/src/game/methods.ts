/**
 * Ways to aim and shoot, as pure logic: no DOM, no Three.js, no clock of their own, so a simulated hand can be let loose on them.
 *
 * Every method points first: the cursor lies ON the thing to be hit, and the arrow runs from the disc to it. What differs is how power is given.
 *   hold   press and keep it down, let go to shoot
 *   lock   a click fixes the line; pull the mouse back for power, forward again for less; a click shoots
 *   meter  a click fixes the line and starts a needle; a click stops it and shoots
 * (`pull` in aim.ts is the fourth: direction and power in one move.)
 *
 * Points are on the board, metres from the disc: u to the shooter's right, v back toward the shooter. Travel is in CSS pixels, down the screen. Times in ms.
 */
import type { Shot } from './core.ts';
import { FEEL, type Vec2 } from './aim.ts';

export type MethodId = 'lock' | 'point' | 'meter' | 'pull';
export const METHOD = {
  /** Closer to the disc than this (m) the cursor points at nothing and the last line stands. */
  near: 0.024,
  /** Pressing a button moves the hand. The line is taken from this long before the press, unless the cursor was on its way somewhere: then it had moved more than `jerk`. */
  before: 45, jerk: (1.1 * Math.PI) / 180,
  /** hold: the rise to full, how long it waits there, and how slowly it sinks again. A press shorter than `tap` is no shot. */
  rise: 1400, bend: 1.35, stay: 600, sink: 4200, least: 0.12, tap: 110,
  /** A finger: it has no button to find, so a press this short is a tap, and power begins only then. Slower than with a mouse, because a finger lifts less exactly, and full power stays until it is let go. */
  wait: 170, touchRise: 2100,
  /** lock: pixels before anything happens, pixels of travel to full power on a 1080 px high window, and the curve: above 1 the soft end gets more of the way. */
  slack: 8, travel: 360, travelMin: 150, curve: 1.15,
  /** lock: where the power was this long before the click. */
  settle: 60,
  /** meter: there and back. */
  sweep: 1800, guard: 140,
} as const;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

export abstract class PointMethod {
  active = false;
  /** point: the line follows the cursor. load: the line stands and power is being given. */
  phase: 'point' | 'load' = 'point';
  aim = 0;
  protected place = 0; protected t0 = 0; protected last = 0; private hist: Array<{ t: number; aim: number }> = [];

  begin(place: number, t: number, aim = 0): void { this.active = true; this.phase = 'point'; this.place = place; this.aim = aim; this.last = t; this.hist = [{ t, aim }]; }
  /** The cursor on the board, or how far beyond it, seen from the disc. */
  point(p: Vec2, t: number): void {
    if (!this.active || this.phase !== 'point' || !Number.isFinite(p.u) || !Number.isFinite(p.v) || Math.hypot(p.u, p.v) < METHOD.near) return;
    this.set(wrap(Math.atan2(p.u, -p.v) + this.place), t);
  }
  /** A finger, wheel or key turns the line by hand. That is on purpose, so no part of it is taken for a jerk. */
  nudge(rad: number, t = this.last): void { if (!this.active || !Number.isFinite(rad)) return; this.last = Math.max(this.last, t); this.aim = clamp(this.aim + rad, -FEEL.maxAim, FEEL.maxAim); this.hist = [{ t: this.last, aim: this.aim }]; }
  private set(a: number, t: number) { this.last = Math.max(this.last, t); this.aim = clamp(a, -FEEL.maxAim, FEEL.maxAim); this.hist.push({ t: this.last, aim: this.aim }); while (this.hist.length > 2 && this.hist[1]!.t < this.last - 200) this.hist.shift(); }
  protected freeze(t: number): void {
    this.steady(t); this.phase = 'load'; this.t0 = this.last = Math.max(t, this.last);
  }
  protected shot(power: number): Shot { this.active = false; this.phase = 'point'; return { place: this.place, aim: this.aim, power: clamp(power, 0, 1) }; }
  /** Button down. y: pixels down the screen. */
  abstract press(t: number, y: number, room?: number): Shot | null;
  /** The line turned while power is being given: a finger that moves along. */
  turn(aim: number, t: number): void { if (this.active && Number.isFinite(aim)) this.set(aim, t); }
  /** A finger coming up rolls a little: the line it had just before. */
  protected steady(t: number): void { let was = this.hist[0]!; for (const h of this.hist) if (h.t <= t - METHOD.before) was = h; if (Math.abs(was.aim - this.aim) < METHOD.jerk) this.aim = was.aim; }
  /** Button up. */
  release(_t: number): Shot | null { return null; }
  /** The mouse while the line stands. */
  slide(_y: number, _t: number): void { /* most methods do not care */ }
  /** 0..1, or null when there is none yet. */
  abstract power(t: number): number | null;
  /** Back to pointing, with the line where it was. False when there was nothing to take back. */
  undo(): boolean { if (this.phase !== 'load') return false; this.phase = 'point'; this.hist = [{ t: this.last, aim: this.aim }]; return true; }
  cancel(): void { this.active = false; this.phase = 'point'; }
}

export class HoldMethod extends PointMethod {
  static at(ms: number): number {
    if (ms <= 0) return 0; if (ms < METHOD.rise) return Math.pow(ms / METHOD.rise, METHOD.bend); const over = ms - METHOD.rise - METHOD.stay; return over <= 0 ? 1 : Math.max(METHOD.least, 1 - over / METHOD.sink);
  }
  press(t: number): null { if (this.active && this.phase === 'point') this.freeze(t); return null; }
  power(t: number): number | null { return this.phase === 'load' ? HoldMethod.at(t - this.t0) : null; }
  release(t: number): Shot | null { if (!this.active || this.phase !== 'load') return null; const ms = t - this.t0; if (ms < METHOD.tap) { this.undo(); return null; } return this.shot(HoldMethod.at(ms)); }
}

export class LockMethod extends PointMethod {
  private y0 = 0; private y = 0; private full = 220; private way: Array<{ t: number; p: number | null }> = [];
  /** Travel to full power for a window this high with this much room under the cursor: the same everywhere, and shorter only when the mouse would run out of window. */
  static travel(height: number, room: number, sensitivity = 1): number { const want = (METHOD.travel * clamp(height / 1080, 0.7, 1.25)) / sensitivity; return Math.max(METHOD.travelMin / Math.max(1, sensitivity), Math.min(want, room)); }
  /** room: pixels of travel to full power, from `travel`. */
  press(t: number, y: number, room = 220): Shot | null {
    if (!this.active) return null;
    if (this.phase === 'point') { this.freeze(t); this.y0 = this.y = y; this.full = Math.max(60, room); this.way = [{ t, p: null }]; return null; }
    // The click itself shakes the mouse: what counts is the power it had come to rest on.
    let was = this.way[0]!; for (const w of this.way) if (w.t <= t - METHOD.settle) was = w; const now = this.now(), p = was.p !== null && now !== null && Math.abs(was.p - now) < 0.06 ? was.p : now;
    return p === null ? null : this.shot(p);
  }
  slide(y: number, t: number): void { if (!this.active || this.phase !== 'load' || !Number.isFinite(y)) return; this.y = y; this.last = Math.max(t, this.last); this.way.push({ t: this.last, p: this.now() }); while (this.way.length > 2 && this.way[1]!.t < this.last - 250) this.way.shift(); }
  private now(): number | null { const d = this.y - this.y0 - METHOD.slack; return d <= 0 ? null : clamp(Math.pow(d / (this.full - METHOD.slack), METHOD.curve), 0.004, 1); }
  power(): number | null { return this.phase === 'load' ? this.now() : null; }
}

/** Hold with a finger, anywhere on the table: the meter fills for as long as it is down. */
export class TouchMethod extends HoldMethod {
  static override at(ms: number): number { return ms <= 0 ? 0 : Math.min(1, Math.pow(ms / METHOD.touchRise, METHOD.bend)); }
  override power(t: number): number | null { return this.phase === 'load' ? TouchMethod.at(t - this.t0) : null; }
  override release(t: number): Shot | null { if (!this.active || this.phase !== 'load') return null; const ms = t - this.t0; if (ms < METHOD.tap) { this.undo(); return null; } this.steady(t); return this.shot(TouchMethod.at(ms)); }
}

export class MeterMethod extends PointMethod {
  static at(ms: number): number { const x = (Math.max(0, ms) % METHOD.sweep) / METHOD.sweep, up = x < 0.5 ? x * 2 : 2 - x * 2; return Math.pow(up, 1.2); }
  press(t: number): Shot | null { if (!this.active) return null; if (this.phase === 'point') { this.freeze(t); return null; } return t - this.t0 < METHOD.guard ? null : this.shot(MeterMethod.at(t - this.t0)); }
  power(t: number): number | null { return this.phase === 'load' ? MeterMethod.at(t - this.t0) : null; }
}

export const makeMethod = (id: Exclude<MethodId, 'pull'>): PointMethod => (id === 'point' ? new HoldMethod() : id === 'meter' ? new MeterMethod() : new LockMethod());

/** A finger turns the line by moving sideways, anywhere on the screen: slow is precise, fast gets there. px and ms since the last sample; radians. */
export function turnBy(dx: number, dt: number): number { const v = Math.abs(dx) / Math.max(1, dt); return dx * (0.0009 + 0.0032 * clamp((v - 0.06) / 0.7, 0, 1)); }
