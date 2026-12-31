/**
 * The flick, as pure logic: no DOM, no Three.js, so it can be tested number by number.
 *
 * Input arrives as "pull" points in pixels: u to the shooter's right, v back toward the shooter, both already
 * unprojected on to the board, so a pull straight back in the room is a pull straight back here
 * whatever the camera is doing.
 */
import { QUADRANT_HALF, powerToSpeed, speedToPower, type Shot } from './core.ts';

export const FEEL = {
  /** Back on the disc: a pull shorter than this is no shot. Pixels. */
  deadMouse: 12,
  deadTouch: 16,
  /** Pull that gives full power. The scene picks a length between these that fits on the screen. */
  fullMin: 120,
  fullMax: 260,
  /** Precise-when-slow aiming: slow pointer = this share of the turn, fast pointer = all of it. */
  slowGain: 0.3,
  slowPx: 45,     // px/s across the pull; at or under this the gain is slowGain
  fastPx: 420,    // px/s; at or over this it follows one to one and any difference is taken back
  /** Release looks back this far, which removes the jerk of the finger coming up. */
  twitchMs: 40,
  /** One notch of the wheel or one arrow key press. */
  notch: (0.1 * Math.PI) / 180,
  maxAim: (80 * Math.PI) / 180,
  /** Real flick: swipe speed for no power and full power, screen pixels per second, so a thumb on a phone and a mouse on a desk feel alike. */
  swipeMin: 150,
  swipeMax: 2600,
  /** The softest a finger pushed forward can shoot: just short of the ring. An ordinary flick (1000 px/s) gives 0.4, 3800 px/s everything. */
  flickLeast: 0.24,
} as const;

export type Vec2 = { u: number; v: number };
interface Sample { t: number; aim: number; len: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

/**
 * One Euro filter (Casiez 2012) on a point: heavy only when the pointer is nearly still, so it removes shake and adds no drag to a real move.
 * Both axes share one strength, taken from the speed of the point, so a straight pull stays exactly straight.
 */
export class PointFilter {
  private x = 0; private y = 0; private dx = 0; private dy = 0; private t = 0;
  constructor(private minCut: number, private beta: number, private dCut = 4) {}
  static alpha(cut: number, dt: number) { return 1 / (1 + 1 / (2 * Math.PI * cut * dt)); }
  reset(x: number, y: number, tMs: number) { this.x = x; this.y = y; this.dx = this.dy = 0; this.t = tMs; }
  next(x: number, y: number, tMs: number): void {
    const dt = Math.max(0.0005, (tMs - this.t) / 1000); this.t = tMs; const d = PointFilter.alpha(this.dCut, dt);
    this.dx += d * ((x - this.x) / dt - this.dx); this.dy += d * ((y - this.y) / dt - this.dy);
    const k = PointFilter.alpha(this.minCut + this.beta * Math.hypot(this.dx, this.dy), dt); this.x += k * (x - this.x); this.y += k * (y - this.y);
  }
  get u() { return this.x; } get v() { return this.y; }
}

/**
 * How hard a pull shoots. pull: 0..1, what the meter beside the disc shows. The answer is Shot.power, of which the middle hole wants 0.4 to 0.45 and half sends most discs off the board:
 * taken one to one, the upper half of the pull was only good for that. So the first four fifths of the way cover what one plays with, and the hard shots lie at its end.
 */
const plain = (pull: number): number => { const p = clamp(pull, 0, 1); return 0.56 * p + 0.24 * p ** 9; };
/** Then every shot, pulled or flicked, leaves this much faster. */
const harder = (power: number): number => speedToPower(1.1 * powerToSpeed(power));
export const strength = (pull: number): number => harder(plain(pull));
/** The pull that gives this much. */
export function pullFor(power: number): number { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (strength(m) < power) a = m; else b = m; } return (a + b) / 2; }

export interface AimState { place: number; aim: number; power: number | null }

/** Pull back and let go. */
export class PullAim {
  active = false;
  aim = 0;
  power: number | null = null;
  private dead = 12; private full = 200;
  private out = 0; private raw = 0; private fine = 0;
  private lastT = 0; private hist: Sample[] = [];
  private f = new PointFilter(6, 0.12);
  private u = 0; private v = 0; private steered = false; private place = 0;

  begin(place: number, touch: boolean, fullPx: number, t: number, restAim = 0): void {
    this.active = true; this.place = place;
    this.dead = touch ? FEEL.deadTouch : FEEL.deadMouse;
    this.full = Math.max(this.dead + 40, fullPx);
    this.aim = this.out = this.raw = restAim; this.fine = 0; this.power = null;
    this.u = this.v = 0; this.steered = false; this.lastT = t;
    this.f.reset(0, 0, t);
    this.hist = [{ t, aim: this.aim, len: 0 }];
  }

  /** p is measured from where the disc was grabbed. */
  move(p: Vec2, t: number): void {
    if (!this.active || !Number.isFinite(p.u) || !Number.isFinite(p.v)) return;
    t = Math.max(t, this.lastT);
    const dt = Math.max(0.001, (t - this.lastT) / 1000); this.lastT = t;
    const pu = this.u, pv = this.v;
    this.f.next(p.u, p.v, t); this.u = this.f.u; this.v = this.f.v;
    const len = Math.hypot(this.u, this.v);
    if (len >= this.dead) {
      // The shot goes opposite the pull. Heading 0 is straight across the table; aim is measured from "at the centre hole".
      const target = clamp(wrap(Math.atan2(-this.u, this.v) + this.place), -FEEL.maxAim, FEEL.maxAim);
      if (!this.steered) { this.steered = true; this.out = target; }
      else {
        const across = (Math.abs((this.u - pu) * this.v - (this.v - pv) * this.u) / len) / dt;
        const k = clamp((across - FEEL.slowPx) / (FEEL.fastPx - FEEL.slowPx), 0, 1);
        const gain = FEEL.slowGain + (1 - FEEL.slowGain) * k;
        this.out += gain * (target - this.raw);
        // A fast or a large move takes back whatever slow aiming left behind, so the disc never points far from the pull.
        const off = target - this.out;
        this.out += off * (1 - Math.exp(-dt * 14 * k)) ;
        const slack = 0.10;
        if (Math.abs(target - this.out) > slack) this.out = target - Math.sign(target - this.out) * slack;
      }
      this.raw = target;
    } else this.steered = false;
    this.set(len);
    this.hist.push({ t, aim: this.out, len });
    while (this.hist.length > 2 && this.hist[1]!.t < t - 250) this.hist.shift();
  }

  /** Mouse wheel and arrow keys. */
  nudge(rad: number): void {
    if (!this.active || !Number.isFinite(rad)) return;
    this.fine = clamp(this.fine + rad, -0.6, 0.6);
    this.aim = clamp(this.out + this.fine, -FEEL.maxAim, FEEL.maxAim);
  }

  private powerOf(len: number): number | null {
    return len < this.dead ? null : clamp((len - this.dead) / (this.full - this.dead), 0, 1);
  }
  private set(len: number) {
    this.power = this.powerOf(len);
    this.aim = clamp(this.out + this.fine, -FEEL.maxAim, FEEL.maxAim);
  }

  release(t: number): Shot | null {
    if (!this.active) return null;
    this.active = false;
    if (this.power === null) return null; // back on the disc
    const cut = Math.max(t, this.lastT) - FEEL.twitchMs;
    let s = this.hist[this.hist.length - 1]!;
    for (let i = this.hist.length - 1; i >= 0; i--) { s = this.hist[i]!; if (s.t <= cut) break; }
    const now = this.hist[this.hist.length - 1]!;
    if (this.powerOf(s.len) === null) s = now; // a pull quicker than the look-back: take what there is
    const shot = { place: this.place, aim: clamp(s.aim + this.fine, -FEEL.maxAim, FEEL.maxAim), power: this.powerOf(s.len)! };
    this.power = null;
    return shot;
  }
  cancel(): void { this.active = false; this.power = null; }
}

/** Swipe forward through the disc. Points in board metres from the disc centre, same axes. */
export class SwipeAim {
  active = false; aim = 0; power: number | null = null;
  private pts: Array<Vec2 & { t: number }> = []; private place = 0; private armed = false; private fine = 0;
  begin(place: number, p: Vec2, t: number, aim: number) { this.active = true; this.place = place; this.pts = [{ ...p, t }]; this.armed = false; this.aim = aim; this.power = null; this.fine = 0; }
  nudge(rad: number) { this.fine += rad; this.aim = clamp(this.aim + rad, -FEEL.maxAim, FEEL.maxAim); }
  /** Returns the shot the moment the finger goes through the disc. pxPerM: screen pixels to a metre at the disc. */
  move(p: Vec2, t: number, pxPerM: number): Shot | null {
    if (!this.active || !Number.isFinite(p.u) || !Number.isFinite(p.v)) return null;
    this.pts.push({ ...p, t });
    while (this.pts.length > 2 && this.pts[0]!.t < t - 90) this.pts.shift();
    if (Math.hypot(p.u, p.v) > 0.012 && p.v > 0.006) {
      this.armed = true;
      this.aim = clamp(wrap(Math.atan2(-p.u, p.v) + this.place) + this.fine, -FEEL.maxAim, FEEL.maxAim);
    }
    if (!this.armed) return null;
    // Least-squares velocity over the last 60 ms: steady against single bad samples.
    const w = this.pts.filter((q) => q.t >= t - 60); if (w.length < 2) return null;
    let mt = 0, mu = 0, mv = 0; for (const q of w) { mt += q.t; mu += q.u; mv += q.v; } mt /= w.length; mu /= w.length; mv /= w.length;
    let tt = 0, tu = 0, tv = 0; for (const q of w) { tt += (q.t - mt) ** 2; tu += (q.t - mt) * (q.u - mu); tv += (q.t - mt) * (q.v - mv); }
    if (tt <= 0) return null;
    const vu = (tu / tt) * 1000, vv = (tv / tt) * 1000, sp = Math.hypot(vu, vv) * pxPerM;
    if (p.v > 0.002 || vv * pxPerM > -FEEL.swipeMin) return null;
    if (Math.abs(p.u) > 0.03) { this.armed = false; return null; } // went past beside the disc
    this.active = false;
    const heading = Math.atan2(vu, -vv);
    return { place: this.place, aim: clamp(wrap(heading + this.place) + this.fine, -FEEL.maxAim, FEEL.maxAim), power: clamp((sp - FEEL.swipeMin) / (FEEL.swipeMax - FEEL.swipeMin), 0, 1) };
  }
  cancel() { this.active = false; this.power = null; }
}

/**
 * A finger pushed forward. x and y are screen pixels, u and v the same point in board metres, v toward the player. It shoots by itself when the
 * swipe is over (slowing down, or long enough), otherwise when the finger comes up; the fastest part of it gives the power, its whole length the direction.
 */
export class FlickAim {
  active = false; aim = 0; private pts: Array<Vec2 & { x: number; y: number; t: number }> = []; private place = 0; private peak = 0;
  /** From the disc, or out of a pull: the swipe starts where the finger was farthest back. */
  begin(place: number, pts: Array<Vec2 & { x: number; y: number; t: number }>) { this.active = true; this.place = place; let far = 0; pts.forEach((q, i) => { if (q.v >= pts[far]!.v) far = i; }); this.pts = pts.slice(far); this.peak = 0; this.aim = 0; }
  /** Pixels per second over the last 60 ms. Never over less than 45: a phone holds the first few pixels back and then sends them all at once. */
  static speed(pts: ReadonlyArray<{ x: number; y: number; t: number }>) {
    const e = pts[pts.length - 1]; if (!e) return 0; let a = e; for (let i = pts.length - 1; i >= 0; i--) { a = pts[i]!; if (e.t - a.t >= 60) break; }
    return (Math.hypot(e.x - a.x, e.y - a.y) / Math.max(45, e.t - a.t)) * 1000;
  }
  static power(px: number) { return pullFor(harder(clamp(0.19 + px * 0.00018, FEEL.flickLeast, plain(1)))); }
  get power() { return FlickAim.power(this.peak); }
  move(p: Vec2 & { x: number; y: number; t: number }): Shot | null {
    if (!this.active || !Number.isFinite(p.u) || !Number.isFinite(p.v)) return null; const a = this.pts[0]!; this.pts.push(p);
    const go = Math.hypot(p.x - a.x, p.y - a.y), sp = FlickAim.speed(this.pts); this.peak = Math.max(this.peak, sp);
    if (go > 10 && p.v < a.v) this.aim = clamp(wrap(Math.atan2(p.u - a.u, a.v - p.v) + this.place), -FEEL.maxAim, FEEL.maxAim);
    return this.peak > 450 && ((go > 60 && sp < this.peak * 0.7) || go > 170) ? this.release() : null;
  }
  /** Null if the finger went back to where it began. */
  release(): Shot | null { if (!this.active) return null; this.active = false; const a = this.pts[0]!, e = this.pts[this.pts.length - 1]!; return e.v < a.v && Math.hypot(e.x - a.x, e.y - a.y) >= 14 ? { place: this.place, aim: this.aim, power: this.power } : null; }
  cancel() { this.active = false; }
}

/** Seat frame <-> board. Seat 1 is seat 0 turned half round the centre hole: the same table, the other chair. */
export const flip = (seat: 0 | 1) => (seat === 0 ? 1 : -1);
export function shotDir(seat: 0 | 1, place: number, aim: number) { const h = aim - place, s = flip(seat); return { x: Math.sin(h) * s, z: -Math.cos(h) * s }; }
export { QUADRANT_HALF };
