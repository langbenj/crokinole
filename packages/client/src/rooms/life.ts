/**
 * People with somewhere to go. Any room can use this over an Actor (people.ts); it needs nothing else from the room.
 *
 *   const ines = new Person(await loadActor(kit, 'ines', cube), { x: -2.4, z: 1.5, yaw: Math.PI }, 7);
 *   ines.wear((p, t) => ({ ...p, ...carryTray }));                       // on top of whatever he does, until taken off
 *   ines.walk({ via: [[-1.5, -1.4]], to: { x: 1.2, z: -1.6, yaw: 0 } }); // acts queue up: walk, wait, sit, rise, act
 *   ines.wait(4, (t) => talk(standing(ines, t), t, 7));
 *   ines.sit({ x: 1.7, z: -2, yaw: 0 }); ines.wait(20); ines.rise();
 *   ines.react('twenty');                                                // a moment in the game, on top of the act
 *   ines.update(dt, t);                                                  // every frame
 *
 * Feet: planWalk() lays out every footfall in the room before the first step, so a planted foot never moves.
 * It is a pure function of time and can be used inside a gag's play(t) as well: person.show(plan.at(t), ...).
 */
import * as THREE from 'three';
import { blend, type Actor, type ActorPose } from './people.ts';
import type { Cue } from './gags.ts';

export type V3 = [number, number, number];
export interface Place { x: number; z: number; yaw: number; /** Room height of the feet, for somebody standing on a chair. */ y?: number }
const PI = Math.PI, TAU = PI * 2;
export const lin = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ease = (x: number) => { const t = lin(x); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Shortest way round from a to b. */
export const turnTo = (a: number, b: number) => { const d = (b - a) % TAU; return d > PI ? d - TAU : d < -PI ? d + TAU : d; };
/** 1 inside [a, b] with soft edges e. */
export const during = (t: number, a: number, b: number, e = 0.3) => ease((t - a) / e) * (1 - ease((t - b + e) / e));

/** Repeatable random numbers. */
export function seeded(seed: number): () => number { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
/** Smooth wandering in -1..1 that never repeats in a match. hz = about how often it changes its mind. */
export function wander(t: number, seed: number, hz = 0.2): number {
  const x = t * hz * 2 + seed * 17.31, i = Math.floor(x), f = ease(x - i), h = (n: number) => { const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return mix(h(i), h(i + 1), f);
}

// ---------------------------------------------------------------- walking

interface Foot { x: number; z: number; yaw: number; /** Sole above the floor. */ up: number; /** + = heel up, - = toes up. */ pitch: number }
export interface Gait { x: number; z: number; yaw: number; feet: [Foot, Foot]; /** 0 = standing, 1 = full stride. */ go: number }
interface Step { side: 0 | 1; lift: number; land: number; x: number; z: number; yaw: number; d: number }
export interface WalkPlan { duration: number; length: number; from: Place; to: Place; at(t: number): Gait }
export interface WalkOptions {
  from: Place; to: { x: number; z: number; yaw?: number }; via?: [number, number][];
  /** Metres a second. A stroll is 0.8, a waitress 1.25. */
  speed?: number;
  /** Half the distance between the feet, and how far each stride reaches (1 = ordinary). */
  width?: number; stride?: number;
  /** Corner radius. */
  round?: number;
}
const HALF = 0.092, TOE = 0.10;

export function planWalk(o: WalkOptions): WalkPlan {
  const speed = o.speed ?? 0.95, w = o.width ?? HALF, r = o.round ?? 0.4, P: [number, number][] = [[o.from.x, o.from.z]];
  const raw: [number, number][] = [[o.from.x, o.from.z], ...(o.via ?? []), [o.to.x, o.to.z]];
  // corners become curves
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1]!, b = raw[i]!, c = raw[i + 1];
    if (!c) { P.push(b); break; }
    const d0 = Math.hypot(b[0] - a[0], b[1] - a[1]), d1 = Math.hypot(c[0] - b[0], c[1] - b[1]), k0 = Math.min(r, d0 / 2) / (d0 || 1), k1 = Math.min(r, d1 / 2) / (d1 || 1);
    const p: [number, number] = [mix(b[0], a[0], k0), mix(b[1], a[1], k0)], q: [number, number] = [mix(b[0], c[0], k1), mix(b[1], c[1], k1)];
    for (let j = 0; j <= 10; j++) { const u = j / 10, v = 1 - u; P.push([v * v * p[0] + 2 * u * v * b[0] + u * u * q[0], v * v * p[1] + 2 * u * v * b[1] + u * u * q[1]]); }
  }
  const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1]! + Math.hypot(P[i]![0] - P[i - 1]![0], P[i]![1] - P[i - 1]![1]));
  const L = D[D.length - 1]!;
  const spot = (s: number): [number, number] => {
    if (s <= 0 || P.length < 2) return P[0]!; if (s >= L) return P[P.length - 1]!;
    let i = 1; while (D[i]! < s) i++; const k = (s - D[i - 1]!) / (D[i]! - D[i - 1]! || 1), a = P[i - 1]!, b = P[i]!; return [mix(a[0], b[0], k), mix(a[1], b[1], k)];
  };
  const e = Math.min(0.14, L / 3), head = (s: number) => { const m = Math.min(L - e, Math.max(e, s)), a = spot(m - e), b = spot(m + e); return Math.atan2(b[0] - a[0], b[1] - a[1]); };
  const still = L < 0.06, h0 = still ? o.from.yaw : head(0), end: Place = { x: o.to.x, z: o.to.z, yaw: o.to.yaw ?? (still ? o.from.yaw : head(L)) }, h1 = still ? o.from.yaw : head(L);
  const steps: Step[] = [], foot = (side: 0 | 1, x: number, z: number, yaw: number) => { const k = side ? -1 : 1; return { x: x + Math.cos(yaw) * w * k, z: z - Math.sin(yaw) * w * k, yaw: yaw + k * TOE }; };
  /** Shuffles round on the spot. Returns how long it takes. */
  const about = (x: number, z: number, a: number, d: number, t0: number): number => {
    if (Math.abs(d) < 0.12) return 0;
    const pairs = Math.ceil(Math.abs(d) / 1.15), T = 0.30 + pairs * 0.62, n = pairs * 2, first: 0 | 1 = d > 0 ? 0 : 1;
    for (let i = 0; i < n; i++) { const yaw = a + d * Math.min(1, (Math.floor(i / 2) + 1) / pairs), side = (i % 2 ? 1 - first : first) as 0 | 1, t = t0 + (T - 0.1) * (i / n); steps.push({ side, lift: t, land: t + ((T - 0.1) / n) * 0.96, ...foot(side, x, z, yaw), d: 0.12 }); }
    return T;
  };
  const d0 = turnTo(o.from.yaw, h0), T0 = about(o.from.x, o.from.z, o.from.yaw, d0, 0);
  // distance over time: off, along, stop
  const A = 1.5, v = Math.min(speed, Math.sqrt(L * A)), ta = v / A, tc = still ? 0 : (L - v * ta) / v, T = still ? 0 : ta * 2 + tc;
  const dist = (t: number) => (t <= 0 ? 0 : t >= T ? L : t < ta ? 0.5 * A * t * t : t < ta + tc ? 0.5 * v * ta + v * (t - ta) : L - 0.5 * A * (T - t) ** 2);
  const when = (s: number) => (s <= 0 ? 0 : s >= L ? T : s < 0.5 * v * ta ? Math.sqrt((2 * s) / A) : s < L - 0.5 * v * ta ? ta + (s - 0.5 * v * ta) / v : T - Math.sqrt((2 * (L - s)) / A));
  const n = still ? 0 : Math.max(1, Math.round(L / ((0.31 + 0.235 * v) * (o.stride ?? 1)))), S = still ? 0 : L / n;
  const lead: 0 | 1 = d0 > 0 ? 0 : 1;
  for (let k = 1; k <= n + (still ? 0 : 1); k++) {
    const at = Math.min(L, k * S), prev = Math.max(0, (k - 2) * S), side = ((k + lead) % 2) as 0 | 1, [x, z] = spot(at), last = k > n;
    const lift = k === 1 ? 0 : when(prev + 0.68 * S), land = last ? T + 0.06 : Math.max(lift + 0.16, when(at - 0.54 * S));
    steps.push({ side, lift: T0 + lift, land: T0 + land, ...foot(side, x, z, head(at)), d: at - prev });
  }
  const gone = T ? T + 0.08 : 0, d1 = turnTo(h1, end.yaw), T1 = about(end.x, end.z, h1, d1, T0 + gone);
  const by: [Step[], Step[]] = [steps.filter((s) => s.side === 0), steps.filter((s) => s.side === 1)];
  const at = (t: number): Gait => {
    const s = dist(t - T0), [x, z] = spot(s);
    const yaw = t < T0 ? o.from.yaw + d0 * ease(t / (T0 || 1)) : t < T0 + gone || !T1 ? (still ? o.from.yaw : head(s)) : h1 + d1 * ease((t - T0 - gone) / T1);
    const go = still ? 0 : (dist(t - T0 + 0.05) - dist(t - T0 - 0.05)) / 0.1 / 1.1;
    const feet = by.map((list, side): Foot => {
      let i = -1; while (i + 1 < list.length && list[i + 1]!.lift <= t) i++;
      const from = i > 0 ? list[i - 1]! : i === 0 ? null : null, was = foot(side as 0 | 1, o.from.x, o.from.z, o.from.yaw), a = from ?? was;
      const big = (d: number) => Math.min(1, d / 1.0), next = list[i + 1];
      if (i < 0) return { ...was, up: 0, pitch: next ? 0.45 * big(next.d) * ease((t - next.lift + 0.22) / 0.22) : 0 };
      const c = list[i]!;
      if (t < c.land) {
        const u = lin((t - c.lift) / (c.land - c.lift)), k = ease(u) * 0.6 + u * 0.4, b = big(c.d);
        return { x: mix(a.x, c.x, k), z: mix(a.z, c.z, k), yaw: a.yaw + turnTo(a.yaw, c.yaw) * k, up: (0.028 + 0.055 * b) * Math.sin(PI * Math.min(1, u * 1.02)) ** 0.9, pitch: mix(0.62 * b, -0.30 * b, ease(u * 1.15)) };
      }
      const q = big(c.d), rise = next ? (next.lift - c.land) : 9;
      return { x: c.x, z: c.z, yaw: c.yaw, up: 0, pitch: -0.30 * q * (1 - ease((t - c.land) / 0.13)) + (next ? 0.62 * big(next.d) * ease((t - next.lift + rise * 0.45) / (rise * 0.45)) : 0) };
    }) as [Foot, Foot];
    return { x, z, yaw, feet, go: lin(go) };
  };
  return { duration: T0 + gone + T1 + 0.05, length: L, from: o.from, to: end, at };
}

// ---------------------------------------------------------------- a body

/** One frame of a person: where the actor's origin is, the pose in his own metres, how the feet are tilted, his face. */
export interface Frame { x: number; z: number; yaw: number; y?: number; pose: ActorPose; pitch?: [number, number]; face?: Face }
export interface Face { smile?: number; laugh?: number; oh?: number; sad?: number; blink?: number }
export interface Seat extends Place { /** Seat height above the floor, default 0.45. */ h?: number; /** Feet on a rung this high. */ rung?: number; /** Where he stands when he gets up, if not straight in front (a table is in the way). */ out?: [number, number] }

const Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
const POINTS = ['hips', 'leftHand', 'rightHand', 'leftFoot', 'rightFoot'] as const, DIRS = ['leftElbow', 'rightElbow', 'leftKnee', 'rightKnee', 'leftPoint', 'rightPoint', 'leftPalm', 'rightPalm'] as const;
/** The same pose seen from another origin. */
export function rebase(p: ActorPose, a: Place, b: Place): ActorPose {
  const d = a.yaw - b.yaw, c = Math.cos(d), s = Math.sin(d), dx = a.x - b.x, dz = a.z - b.z, cb = Math.cos(b.yaw), sb = Math.sin(b.yaw), ox = dx * cb - dz * sb, oz = dx * sb + dz * cb;
  if (Math.abs(d) < 1e-6 && Math.abs(ox) + Math.abs(oz) < 1e-6) return p;
  const o: ActorPose = { ...p, turn: (p.turn ?? 0) + turnTo(0, d) }; const r = ([x, y, z]: V3, m: number): V3 => [x * c + z * s + ox * m, y, z * c - x * s + oz * m];
  for (const k of POINTS) if (p[k]) o[k] = r(p[k]!, 1);
  for (const k of DIRS) if (p[k]) o[k] = r(p[k]!, 0);
  return o;
}

export type Wear = (p: ActorPose, t: number, me: Person) => ActorPose;
interface Act { dur: number; frame(u: number, t: number): Frame; done?(): void; fade: number; begun?(): void; home: boolean }

export class Person {
  /** Where he stands or sits now. */
  place: Place; seat: Seat | null = null;
  /** Pelvis height standing, how far he can reach down with a leg, his size against 1.70 m. */
  readonly hip: number; readonly size: number; private readonly leg: number; private readonly ankle: number; private readonly hipDrop: number; private readonly hipWide: number;
  readonly rnd: () => number;
  private queue: Act[] = []; private act: Act | null = null; private u = 0; private last: Frame; private was: Frame | null = null; private fade = 1; private fadeT = 0.35;
  private worn: { fn: Wear; k: number; to: number; s: number }[] = [];
  private mood: { kind: Cue; t: number; wait: number } | null = null;
  private target: THREE.Vector3 | null = null; private gaze = 0; private gazeTo = 0;
  private nextBlink = 1; private mesh: THREE.Mesh | null = null; private feel: Face = {};
  /** Somebody else (a gag) moves him: update() leaves him alone. */
  held = false;
  /** Called when he has nothing to do. Queue something. Until then he goes on standing or sitting. */
  idle: ((me: Person) => void) | null = null;
  /** How he stands and sits when nothing else is said. */
  stands: (t: number) => ActorPose = (t) => standing(this, t); sits: (t: number) => ActorPose = (t) => sitting(this, t);

  constructor(readonly actor: Actor, at: Place, readonly seed = 1) {
    this.place = { ...at }; this.rnd = seeded(seed); const b = actor.bones, r = b['root']!;
    actor.root.updateMatrixWorld(true); const y = (n: string) => new THREE.Vector3().setFromMatrixPosition(b[n]!.matrixWorld).applyMatrix4(actor.root.matrixWorld.clone().invert());
    const root = y('root'), up = y('upperleg01_L'), kn = y('lowerleg01_L'), an = y('foot_L');
    this.hip = r.position.y - 0.012; this.ankle = an.y; this.leg = (up.distanceTo(kn) + kn.distanceTo(an)) * 0.996; this.hipDrop = root.y - up.y; this.hipWide = up.x; this.size = y('head').y / 1.50;
    actor.root.traverse((o) => { if ((o as THREE.Mesh).morphTargetDictionary) this.mesh = o as THREE.Mesh; });
    this.last = { ...at, pose: this.stands(0) }; this.show(this.last);
  }

  // ---- things to do, one after another
  get free(): boolean { return !this.held && !this.queue.length && (!this.act || this.act.home); }
  get doing(): number { return this.queue.length + (this.act && !this.act.home ? 1 : 0); }
  private endPlace(): Place { return this.planned; }
  private planned: Place = { x: 0, z: 0, yaw: 0 }; private planSeat: Seat | null = null;
  private push(a: Partial<Act> & Pick<Act, 'dur' | 'frame'>): this { if (!this.queue.length && (!this.act || this.act.home)) { this.planned = this.place; this.planSeat = this.seat; } this.queue.push({ fade: 0.35, home: false, ...a }); return this; }
  private sync(): void { if (!this.queue.length && (!this.act || this.act.home)) { this.planned = { ...this.place }; this.planSeat = this.seat; } }

  walk(o: Omit<WalkOptions, 'from'>): this {
    this.sync(); if (this.planSeat) this.rise();
    const plan = planWalk({ width: HALF * this.size, stride: this.size, ...o, from: this.endPlace() }), to = plan.to;
    this.push({ dur: plan.duration, frame: (u) => this.gait(plan.at(u)), done: () => { this.place = to; } }); this.planned = to; return this;
  }
  /** Stays where he is for a while: pose(seconds into it, room time). */
  wait(sec: number, pose?: (u: number, t: number) => ActorPose, face?: Face | ((u: number, t: number) => Face), home = false): this {
    this.sync(); return this.push({ dur: sec, home, frame: (u, t) => ({ ...(this.seat ?? this.place), pose: pose ? pose(u, t) : this.seat ? this.sits(t) : this.stands(t), ...(face ? { face: typeof face === 'function' ? face(u, t) : face } : {}) }), fade: 0.5 });
  }
  /** Like wait(), but he drops it at once when something else is queued: he counts as free. */
  loiter(sec: number, pose?: (u: number, t: number) => ActorPose, face?: Face | ((u: number, t: number) => Face)): this { return this.wait(sec, pose, face, true); }
  /** Goes over softly to a new stands() or sits() you have just given him. */
  settle(): void { if (this.act?.home && !this.queue.length) this.act = null; }
  /** Any act of your own. */
  perform(dur: number, frame: (u: number, t: number) => Frame, end?: Place): this { this.sync(); this.push({ dur, frame, done: () => { if (end) this.place = end; } }); if (end) this.planned = end; return this; }
  /** Calls fn when he gets to this point. (Not called "then": that would make a Person look like a promise.) */
  next(fn: () => void): this { this.sync(); return this.push({ dur: 0, frame: () => this.last, done: fn }); }
  /** He must stand with his back to the seat, about 0.36 m in front of it; walk() to `beside(seat)` first. */
  sit(s: Seat): this {
    this.sync(); const f = this.stood(s); this.planSeat = s; this.planned = { x: f.x, z: f.z, yaw: s.yaw };
    return this.push({ dur: 1.5, frame: (u, t) => this.getUp(s, 1 - ease(u / 1.5), t), done: () => { this.seat = s; } });
  }
  rise(): this {
    this.sync(); const s = this.planSeat; if (!s) return this; const f = this.stood(s); this.planSeat = null; this.planned = f;
    return this.push({ dur: 1.35, frame: (u, t) => this.getUp(s, ease(u / 1.35), t), done: () => { this.seat = null; this.place = f; } });
  }
  /** Where his feet are when he gets up from a seat. */
  stood(s: Seat): Place { if (s.out) return { x: s.out[0], z: s.out[1], yaw: s.yaw }; const d = 0.36 * this.size; return { x: s.x + Math.sin(s.yaw) * d, z: s.z + Math.cos(s.yaw) * d, yaw: s.yaw }; }
  getUp(s: Seat, k: number, t: number): Frame {
    const a = this.sits(t), f = this.stood(s), b = rebase(this.stands(t), f, s), ys = a.hips![1], zs = a.hips![2], up = ease((k - 0.28) / 0.72), fw = ease(k / 0.62), p = blend(a, b, ease((k - 0.1) / 0.8));
    const bow = Math.sin(PI * lin(k * 1.08)) ** 1.2; p.hips = [0, mix(ys, b.hips![1], up), mix(zs, b.hips![2], fw)]; p.lean = mix(a.lean ?? 0, b.lean ?? 0, k) + 0.62 * bow; p.look = [0, 0.1 - 0.35 * bow, 0];
    for (const side of ['left', 'right'] as const) { const g = side === 'left' ? 1 : -1, h = `${side}Hand` as const, hh = p[h]!; p[h] = [mix(hh[0], g * 0.17, bow * 0.7), mix(hh[1], p.hips[1] + 0.10, bow * 0.7), mix(hh[2], p.hips[2] + 0.30, bow * 0.7)]; }
    p.leftFoot = b.leftFoot!; p.rightFoot = b.rightFoot!; p.leftKnee = [0.12, 0, 1]; p.rightKnee = [-0.12, 0, 1];
    if (k < 0.3) { const q = ease(k / 0.3); for (const n of ['leftFoot', 'rightFoot', 'leftKnee', 'rightKnee'] as const) if (a[n]) p[n] = a[n]!.map((x, i) => mix(x, p[n]![i]!, q) + (i === 1 && s.out && n.endsWith('Foot') ? 0.05 * Math.sin(PI * q) : 0)) as V3; }
    return { x: s.x, z: s.z, yaw: s.yaw, pose: p };
  }
  stop(): void { this.queue = []; this.act = null; this.u = 0; }

  // ---- on top of what he does
  /** Something carried or worn over every act (a tray, a phone). Returns the way to take it off again. */
  wear(fn: Wear, s = 0.4): () => void { const w = { fn, k: 0, to: 1, s }; this.worn.push(w); return () => { w.to = 0; }; }
  /** Looks at a spot in the room, or stops looking (null). */
  look(at: { x: number; y: number; z: number } | null): void { if (at) { (this.target ??= new THREE.Vector3()).set(at.x, at.y, at.z); this.gazeTo = 1; } else this.gazeTo = 0; }
  /** A moment in the game. He sees it a little late, in his own time. */
  react(kind: Cue, wait = 0.15 + this.rnd() * 0.5): void { this.mood = { kind, t: 0, wait }; }
  feels(f: Face): void { this.feel = f; }

  // ---- every frame
  update(dt: number, t: number): void {
    if (this.held || this.actor.absent) return;
    let guard = 0;
    while ((!this.act || this.u >= this.act.dur || (this.act.home && this.queue.length > 0)) && guard++ < 8) {
      const over = this.act ? Math.max(0, Math.min(0.1, this.u - this.act.dur)) : 0; if (this.act && !this.act.home) this.act.done?.();
      if (!this.queue.length) this.idle?.(this);
      const next = this.queue.shift() ?? { dur: Infinity, home: true, fade: 0.5, frame: (_u: number, q: number): Frame => ({ ...(this.seat ?? this.place), pose: this.seat ? this.sits(q) : this.stands(q) }) };
      this.act = next; this.u = this.queue.length || !next.home ? over : 0; next.begun?.();
      if (next.dur > 0) { this.was = this.last; this.fade = 0; this.fadeT = next.fade; } else { next.done?.(); this.act = null; }
    }
    if (!this.act) return;
    this.u += dt; const raw = this.act.frame(Math.min(this.u, this.act.dur), t); let f = raw;
    if (this.fade < 1 && this.was) { this.fade = Math.min(1, this.fade + dt / this.fadeT); f = { ...raw, pose: blendPose(rebase(this.was.pose, this.was, raw), raw.pose, ease(this.fade)) }; }
    this.last = f; let p = f.pose; const soft = Math.min(dt, 0.05);
    for (const w of this.worn) { w.k += Math.sign(w.to - w.k) * Math.min(Math.abs(w.to - w.k), dt / w.s); if (w.k > 0) p = blend(p, w.fn(p, t, this), ease(w.k)); }
    this.worn = this.worn.filter((w) => w.to || w.k > 0);
    this.gaze += (this.gazeTo - this.gaze) * (1 - Math.exp(-dt * 5)); if (this.target && this.gaze > 0.01) p = { ...p, look: blend({ look: p.look ?? [0, 0, 0] }, { look: this.toward(this.target, f, p) }, this.gaze).look! };
    p = this.weigh(p, soft); let face: Face = { ...this.feel, ...f.face };
    if (this.mood) { const m = this.mood; m.t += dt; const u = m.t - m.wait; if (u > 0) { const r = reaction(m.kind, u, this.seed, !!this.seat, p, this); p = r.pose; face = { ...face, ...r.face }; if (u > r.dur) this.mood = null; } }
    this.show({ ...f, pose: p, face }, t);
  }

  private mass: Record<string, [number, number]> = {};
  /** Head and trunk follow what is asked of them with a little lag and a touch of overshoot, the head quicker than the back. Hands and feet stay exact: they hold things and stand on the floor. */
  private weigh(p: ActorPose, dt: number): ActorPose {
    if (dt <= 0) return p; const go = (n: string, to: number, w: number, z: number) => { const s = (this.mass[n] ??= [to, 0]), steps = Math.max(1, Math.ceil(dt / 0.017)), h = dt / steps; for (let i = 0; i < steps; i++) { s[1] += (w * w * (to - s[0]) - 2 * z * w * s[1]) * h; s[0] += s[1] * h; } return s[0]; };
    const l = p.look ?? [0, 0, 0]; return { ...p, look: [go('ly', l[0], 11, 0.62), go('lp', l[1], 12, 0.66), go('lr', l[2] ?? 0, 9, 0.6)], bend: go('b', p.bend ?? 0, 9, 0.7), lean: p.lean ?? 0, sway: go('s', p.sway ?? 0, 8, 0.66), twist: go('t', p.twist ?? 0, 9, 0.68), shrug: go('sh', p.shrug ?? 0, 16, 0.7) };
  }

  /** Puts him somewhere, whatever he was doing. For gags: hold him first. */
  show(f: Frame, t = 0): void {
    const a = this.actor, y = a.root.position.y; a.root.position.set(f.x, f.y ?? y, f.z); a.root.rotation.y = f.yaw;
    let p = f.pose; const q = f.pitch;
    if (q) { // a tilted foot turns about its ball or its heel, so the ankle travels
      p = { ...p };
      for (const [i, k, kn] of [[0, 'leftFoot', 'leftKnee'], [1, 'rightFoot', 'rightKnee']] as const) {
        const c = q[i], v = p[k]; if (!v || Math.abs(c) < 1e-3) continue; const K = p[kn] ?? [0, 0, 1], n = Math.hypot(K[0], K[2]) || 1, h = this.ankle, back = c > 0 ? 0.12 : -0.05, s = Math.sin(c), g = 1 - Math.cos(c), dy = back * s - h * g, dz = back * g + h * s;
        p[k] = [v[0] + (K[0] / n) * dz, v[1] + dy, v[2] + (K[2] / n) * dz];
      }
    }
    a.pose(p);
    if (q) for (const [i, s] of [[0, 'L'], [1, 'R']] as const) if (Math.abs(q[i]) > 1e-3) { a.bones[`foot_${s}`]!.quaternion.multiply(Q.setFromAxisAngle(X, q[i])); if (q[i] > 0) a.bones[`toe1-1_${s}`]?.quaternion.setFromAxisAngle(X, -q[i]); else a.bones[`toe1-1_${s}`]?.quaternion.identity(); }
    const m = this.mesh; if (!m?.morphTargetInfluences) return;
    let blink = f.face?.blink ?? 0; const d = t - this.nextBlink; if (d > 0) { if (d < 0.2) blink = Math.max(blink, Math.sin(PI * (d / 0.2)) ** 0.7); else this.nextBlink = t + 1.6 + 4.2 * this.rnd(); } if (this.nextBlink - t > 8) this.nextBlink = t + 1;
    for (const [n, i] of Object.entries(m.morphTargetDictionary!)) { const v = n === 'blink' ? blink : ((f.face as Record<string, number> | undefined)?.[n] ?? 0); m.morphTargetInfluences[i] = lin(v) * (n === 'laugh' ? 0.85 : 1); }
  }

  /** The frame for a moment of a planned walk. `over` = anything to put on top (arms, look). */
  gait(g: Gait, over: ActorPose = {}): Frame {
    const c = Math.cos(g.yaw), s = Math.sin(g.yaw), k = this.size, own = (f: Foot): V3 => { const dx = f.x - g.x, dz = f.z - g.z; return [dx * c - dz * s, f.up, dx * s + dz * c]; };
    const l = own(g.feet[0]), r = own(g.feet[1]), dir = (f: Foot): V3 => [Math.sin(f.yaw - g.yaw), 0, Math.cos(f.yaw - g.yaw)];
    const lead = (l[2] - r[2]) / 2, onLeft = lin(0.5 + (g.feet[1].up - g.feet[0].up) * 9), sway = (onLeft - 0.5) * 0.045 * k;
    let h = this.hip; // as high as the legs allow
    for (const [f, x, q] of [[l, this.hipWide, g.feet[0]], [r, -this.hipWide, g.feet[1]]] as const) { const tilt = Math.max(0, q.pitch), dy = 0.12 * Math.sin(tilt), dz = f[2] + this.ankle * Math.sin(tilt), dx = f[0] - x - sway; h = Math.min(h, Math.sqrt(Math.max(0.2, this.leg ** 2 - dz * dz - dx * dx)) + this.ankle + f[1] + dy + this.hipDrop); }
    const swing = lead * 0.62, y = this.hip - 0.10 * k, wide = 0.245 * k;
    const pose: ActorPose = {
      hips: [sway, h - 0.004, 0], turn: -0.42 * lead, twist: 0.85 * lead, tip: (onLeft - 0.5) * -0.05, sway: (onLeft - 0.5) * 0.07, lean: 0.035 * g.go, bend: 0.05, look: [0, 0.06, 0],
      leftFoot: l, rightFoot: r, leftKnee: dir(g.feet[0]), rightKnee: dir(g.feet[1]), leftGrip: 0.35, rightGrip: 0.35,
      leftHand: [wide, y + Math.abs(swing) * 0.22, 0.05 - swing], rightHand: [-wide, y + Math.abs(swing) * 0.22, 0.05 + swing], leftElbow: [0.35, -0.6, -1], rightElbow: [-0.35, -0.6, -1], ...over,
    };
    return { x: g.x, z: g.z, yaw: g.yaw, pose, pitch: [g.feet[0].pitch, g.feet[1].pitch] };
  }

  /** Head angles that look at a room point from this frame. */
  toward(at: THREE.Vector3, f: Frame, p: ActorPose): [number, number, number] {
    const dx = at.x - f.x, dz = at.z - f.z, head = (p.hips?.[1] ?? this.hip) + 0.62 * this.size, y = at.y - this.actor.root.position.y - head;
    const yaw = turnTo(0, Math.atan2(dx, dz) - f.yaw - (p.turn ?? 0) - (p.twist ?? 0)), pitch = -Math.atan2(y, Math.hypot(dx, dz)) - (p.lean ?? 0) - (p.bend ?? 0);
    return [Math.max(-1.25, Math.min(1.25, yaw)), Math.max(-0.7, Math.min(0.8, pitch)), 0];
  }
  /** A room point in his own metres at a place. */
  own(x: number, y: number, z: number, at: Place = this.seat ?? this.place): V3 { const c = Math.cos(at.yaw), s = Math.sin(at.yaw), dx = x - at.x, dz = z - at.z; return [dx * c - dz * s, y - this.actor.root.position.y, dx * s + dz * c]; }
}
/** blend(), but a value only the first pose has fades to nothing instead of staying. */
function blendPose(a: ActorPose, b: ActorPose, k: number): ActorPose {
  const from: ActorPose = { ...a }; for (const n of ['turn', 'lean', 'tip', 'bend', 'sway', 'twist', 'shrug', 'jaw'] as const) if (from[n] !== undefined && b[n] === undefined) from[n] = from[n]! * (1 - k);
  return k >= 1 ? b : blend(from, b, k);
}

// ---------------------------------------------------------------- ways to stand and sit

/** Weight goes from one leg to the other now and then; the feet stay. */
export function standing(me: Person, t: number, o: ActorPose = {}): ActorPose {
  const s = me.seed, k = me.size, w = wander(t, s, 0.09), b = Math.sin(t * (1.35 + 0.1 * (s % 3)) + s), y = me.hip - 0.10 * k, u = wander(t, s + 9, 0.13);
  return {
    hips: [0.035 * w * k, me.hip - 0.006 - 0.012 * Math.abs(w), 0], tip: 0.05 * w, sway: -0.07 * w, turn: 0.05 * u, twist: -0.04 * u, bend: 0.05 + 0.010 * b, shrug: 0.03 + 0.02 * b, look: [0.35 * wander(t, s + 3, 0.12), 0.06 + 0.08 * wander(t, s + 5, 0.1), 0.05 * w],
    leftFoot: [HALF * k * 1.0, 0, 0], rightFoot: [-HALF * k * 1.0, 0, 0], leftKnee: [TOE, 0, 1], rightKnee: [-TOE, 0, 1],
    leftHand: [0.235 * k, y, 0.07 + 0.02 * u], rightHand: [-0.235 * k, y, 0.07 - 0.02 * u], leftElbow: [0.35, -0.6, -1], rightElbow: [-0.35, -0.6, -1], leftGrip: 0.35, rightGrip: 0.35, ...o,
  };
}
/** Hands on hips. */
export const akimbo = (me: Person): ActorPose => ({ leftHand: [0.185 * me.size, me.hip + 0.06, 0.03], rightHand: [-0.185 * me.size, me.hip + 0.06, 0.03], leftElbow: [1, -0.1, -0.35], rightElbow: [-1, -0.1, -0.35], leftPoint: [-0.55, -0.5, 0.65], rightPoint: [0.55, -0.5, 0.65], leftPalm: [-0.9, 0, -0.4], rightPalm: [0.9, 0, -0.4], leftGrip: 0.3, rightGrip: 0.3 });
/** On a chair, forearms on the thighs, or on a table: table = [height above the floor, distance of its edge in front of the seat]. */
export function sitting(me: Person, t: number, o: ActorPose = {}, table?: [number, number]): ActorPose {
  const s = me.seed, k = me.size, b = Math.sin(t * (1.3 + 0.1 * (s % 4)) + s), w = wander(t, s, 0.07), u = wander(t, s + 4, 0.11), seat = (me.seat?.h ?? 0.45) + 0.098 * k, rung = me.seat?.rung;
  const arms: ActorPose = table
    ? { leftHand: [0.15 + 0.02 * u, table[0] + 0.045, table[1] + 0.13], rightHand: [-0.16, table[0] + 0.045, table[1] + 0.12 + 0.02 * w], leftPoint: [-0.7, -0.05, 0.7], rightPoint: [0.7, -0.05, 0.7], leftElbow: [0.8, -0.5, -0.2], rightElbow: [-0.8, -0.5, -0.2] }
    : { leftHand: [0.13, seat + 0.095, 0.30], rightHand: [-0.13, seat + 0.095, 0.31], leftPoint: [-0.35, -0.25, 1], rightPoint: [0.35, -0.25, 1], leftElbow: [0.8, -0.6, -0.3], rightElbow: [-0.8, -0.6, -0.3] };
  return {
    hips: [0.012 * w, seat, -0.03], tip: 0.04 * w, sway: -0.05 * w, lean: (table ? 0.12 : -0.02) + 0.05 * u, bend: (table ? 0.24 : 0.14) + 0.012 * b, shrug: 0.03 + 0.02 * b, twist: 0.08 * wander(t, s + 6, 0.08), look: [0.3 * wander(t, s + 3, 0.12), 0.08 + 0.1 * wander(t, s + 5, 0.1), 0.05 * w],
    leftPalm: [0, -1, 0], rightPalm: [0, -1, 0], leftGrip: 0.38, rightGrip: 0.42, ...arms,
    leftFoot: rung ? [0.12, rung, 0.24] : [0.12 * k, 0, 0.36 * k], rightFoot: rung ? [-0.12, rung, 0.24] : [-0.12 * k, 0, 0.33 * k], leftKnee: [0.18, 0.5, 1], rightKnee: [-0.18, 0.5, 1], ...o,
  };
}

// ---------------------------------------------------------------- talk, laughter, drink: put on top of a pose

/** Speaks with his hands: phrases, then a pause. k = how lively. */
export function talk(p: ActorPose, t: number, seed: number, k = 1): ActorPose {
  const on = ease(wander(t, seed + 20, 0.22) * 2.2 + 0.9) * k, L = ease(wander(t, seed + 21, 0.3) * 2 + 0.5) * on, R = ease(wander(t, seed + 22, 0.3) * 2 + 0.6) * on, beat = Math.sin(t * 7.3 + seed) * 0.5 + Math.sin(t * 4.1 + seed * 2) * 0.5;
  const y = (p.hips?.[1] ?? 0.93) + (p.lean ?? 0) * 0.1, hand = (g: 1 | -1, a: number): [V3, V3, V3] => [[g * (0.19 + 0.07 * wander(t, seed + 23 + g, 0.9)), y + 0.27 + 0.07 * wander(t, seed + 25 + g, 1.1) + 0.025 * beat * a, 0.33 + (p.hips?.[2] ?? 0) + (p.lean ?? 0) * 0.3 + 0.05 * wander(t, seed + 27 + g, 0.8)], [-g * 0.35, 0.35 + 0.3 * wander(t, seed + 29 + g, 0.7), 1], [-g * 0.75, 0.55, 0.2]];
  const [lh, lp, lq] = hand(1, L), [rh, rp, rq] = hand(-1, R), l = blend({ leftHand: p.leftHand!, leftPoint: p.leftPoint ?? [-0.2, -0.3, 1], leftPalm: p.leftPalm ?? [0, -1, 0], leftGrip: p.leftGrip ?? 0.35, leftElbow: p.leftElbow ?? [0.55, -1, -0.45] }, { leftHand: lh, leftPoint: lp, leftPalm: lq, leftGrip: 0.18, leftElbow: [0.6, -1, -0.3] }, L), r = blend({ rightHand: p.rightHand!, rightPoint: p.rightPoint ?? [0.2, -0.3, 1], rightPalm: p.rightPalm ?? [0, -1, 0], rightGrip: p.rightGrip ?? 0.35, rightElbow: p.rightElbow ?? [-0.55, -1, -0.45] }, { rightHand: rh, rightPoint: rp, rightPalm: rq, rightGrip: 0.18, rightElbow: [-0.6, -1, -0.3] }, R);
  const lk = p.look ?? [0, 0, 0]; return { ...p, ...l, ...r, look: [lk[0], lk[1] + 0.05 * beat * on, (lk[2] ?? 0) + 0.07 * wander(t, seed + 31, 0.5) * on], bend: (p.bend ?? 0) + 0.03 * wander(t, seed + 32, 0.4) * on };
}
/** How open the mouth of somebody talking is, for a face. */
export const mouth = (t: number, seed: number, k = 1): Face => { const on = ease(wander(t, seed + 20, 0.22) * 2.2 + 0.9) * k; return { oh: 0.42 * on * Math.abs(Math.sin(t * 9.1 + seed) * Math.sin(t * 5.3)), smile: 0.25 * on }; };
/** Nods along. */
export const listen = (p: ActorPose, t: number, seed: number): ActorPose => { const n = ease(wander(t, seed + 40, 0.35) * 3 - 0.8), l = p.look ?? [0, 0, 0]; return { ...p, look: [l[0], l[1] + 0.07 * n * Math.sin(t * 8), (l[2] ?? 0) + 0.10 * wander(t, seed + 41, 0.15)] }; };
/** k = 0 calm .. 1 helpless. Throws the head back, then folds forward. */
export function laughing(p: ActorPose, t: number, seed: number, k: number): ActorPose {
  if (k <= 0) return p; const sh = Math.sin(t * 24 + seed) * 0.5 + 0.5, rock = Math.sin(t * 2.1 + seed), l = p.look ?? [0, 0, 0];
  return { ...p, shrug: (p.shrug ?? 0) + k * (0.25 + 0.28 * sh), bend: (p.bend ?? 0) + k * (0.05 + 0.16 * rock + 0.015 * sh), lean: (p.lean ?? 0) + k * 0.06 * rock, look: [l[0], l[1] + k * (-0.22 * rock - 0.08), (l[2] ?? 0) + 0.12 * k * Math.sin(t * 1.3 + seed)] };
}
/** Hand from the glass to the mouth and back. u = seconds, whole = 4.2 s. rest = where the glass stands, his own metres. Give the glass hand(…). */
export function sip(p: ActorPose, u: number, rest: V3, side: 'left' | 'right' = 'right', me?: Person): ActorPose {
  const g = side === 'left' ? 1 : -1, H = `${side}Hand` as const, E = `${side}Elbow` as const, Pt = `${side}Point` as const, Pa = `${side}Palm` as const, G = `${side}Grip` as const;
  const reach = ease(u / 0.7) * (1 - ease((u - 3.6) / 0.6)), up = ease((u - 0.75) / 0.8) * (1 - ease((u - 2.5) / 0.9)), tilt = ease((u - 1.4) / 0.4) * (1 - ease((u - 2.3) / 0.4)), k = me?.size ?? 1;
  const hy = p.hips?.[1] ?? 0.93, hz = (p.hips?.[2] ?? 0) + 0.45 * Math.sin((p.lean ?? 0) + (p.bend ?? 0) * 0.5), mouthAt: V3 = [g * 0.055, hy + 0.555 * k + 0.02 * tilt, hz + 0.20];
  const hold: V3 = [rest[0] + g * 0.045, rest[1] + 0.07, rest[2] - 0.015], at: V3 = [0, 1, 2].map((i) => mix(hold[i]!, mouthAt[i]!, up)) as V3; at[2] += 0.08 * Math.sin(PI * up) ; const l = p.look ?? [0, 0, 0];
  const q = blend({ [H]: p[H]!, [Pt]: p[Pt] ?? [0, 0, 1], [Pa]: p[Pa] ?? [0, -1, 0], [G]: p[G] ?? 0.35, [E]: p[E] ?? [g * 0.6, -1, -0.3] } as ActorPose, { [H]: at, [Pt]: [-g * 0.35, 0.15 + 0.45 * tilt, 1], [Pa]: [-g, 0, 0.12], [G]: 0.55, [E]: [g * 0.7, -0.9, 0] } as ActorPose, reach);
  return { ...p, ...q, look: [l[0] * (1 - up), mix(l[1], -0.16 * tilt + 0.05, up), (l[2] ?? 0) * (1 - up)] };
}
/** Is the glass in his hand at this moment of sip()? */
export const sipping = (u: number) => u > 0.62 && u < 3.68;
/** Puts an upright thing (a glass, a cup) into a hand after the pose is set. Its origin is its foot. grip = height of the fingers on it. */
const A = new THREE.Vector3(), B = new THREE.Vector3();
export function inHand(a: Actor, side: 'L' | 'R', thing: THREE.Object3D, grip = 0.07, tilt = 0): void {
  a.world(`finger3-2_${side}`, A); a.world(`finger1-3_${side}`, B); A.lerp(B, 0.5); const y = a.root.rotation.y; thing.rotation.set(-tilt, y, 0, 'YXZ');
  thing.position.set(A.x + Math.sin(y) * Math.sin(tilt) * grip, A.y - grip * Math.cos(tilt), A.z + Math.cos(y) * Math.sin(tilt) * grip);
}

/** Somebody with a glass or a cup in front of him: lifts it now and then. `rest` = where it stands, in the room. */
export class Cup {
  u = -1; private next: number; private readonly v = new THREE.Vector3();
  constructor(readonly me: Person, readonly thing: THREE.Object3D, readonly rest: () => THREE.Vector3, readonly side: 'left' | 'right' = 'right', readonly every = 20, readonly grip = 0.075) {
    this.next = 3 + me.rnd() * every; me.wear((p) => { if (this.u < 0) return p; const r = this.rest(); return sip(p, this.u, me.own(r.x, r.y, r.z), side, me); }, 0.01);
  }
  start(): void { if (this.u < 0) this.u = 0; }
  update(dt: number, ok: boolean): void { if (this.u >= 0) { this.u += dt; if (this.u > 4.3) this.u = -1; } else if (ok && (this.next -= dt) < 0) { this.next = this.every * (0.6 + 0.9 * this.me.rnd()); this.start(); } }
  /** After everybody is posed. */
  place(): void { if (sipping(this.u)) inHand(this.me.actor, this.side === 'left' ? 'L' : 'R', this.thing, this.grip, 0.7 * during(this.u, 1.3, 2.7, 0.45)); else { this.thing.position.copy(this.v.copy(this.rest())); this.thing.rotation.set(0, 0, 0); } }
}

// ---------------------------------------------------------------- what bystanders do when something happens on the board

/** Everybody answers in his own way: the seed picks one of three. */
export function reaction(kind: Cue, u: number, seed: number, seated: boolean, p: ActorPose, me: Person): { pose: ActorPose; face: Face; dur: number } {
  const way = seed % 3, hy = p.hips?.[1] ?? me.hip, z = (p.hips?.[2] ?? 0) + 0.02, k = me.size, l = p.look ?? [0, 0, 0], arms = (L: V3, R: V3, o: ActorPose): ActorPose => ({ leftHand: L, rightHand: R, ...o });
  if (kind === 'miss') {
    const on = during(u, 0, 2.5, 0.35), suck = during(u, 0, 0.7, 0.2);
    if (way === 0) { const q = arms(p.leftHand ?? [0.2, hy, 0.1], [-0.07, hy + 0.60 * k, z + 0.14], { rightElbow: [-0.8, -0.8, 0.3], rightPoint: [0.6, 0.6, -0.15], rightPalm: [0.15, 0, -1], rightGrip: 0.12 }); return { pose: { ...blend(p, q, on), look: [l[0], l[1] + 0.28 * on, 0.12 * on] }, face: { sad: on, oh: 0.3 * suck }, dur: 2.6 }; } // hand to the brow
    if (way === 1) return { pose: { ...p, shrug: (p.shrug ?? 0) + 0.9 * during(u, 0, 1.3, 0.25), look: [l[0] + 0.35 * during(u, 0.5, 2.4, 0.5), l[1] - 0.05, -0.22 * on], lean: (p.lean ?? 0) - 0.07 * on }, face: { sad: 0.7 * on, oh: 0.6 * suck }, dur: 2.6 }; // winces and turns away
    const shake = Math.sin(u * 7.5) * 0.22 * during(u, 0.4, 2.2, 0.4); return { pose: { ...p, look: [l[0] + shake, l[1] + 0.12 * on, 0], bend: (p.bend ?? 0) + 0.08 * on }, face: { sad: on }, dur: 2.6 }; // slow shake of the head
  }
  const long = kind === 'win' ? 4.2 : 2.7, on = during(u, 0, long, 0.35), clap = Math.abs(Math.sin(u * (11 + way)));
  if (way === 0 || (kind === 'win' && way === 2)) { // claps
    const g = 0.035 + 0.075 * clap, q = arms([g, hy + 0.34 * k, z + 0.30], [-g, hy + 0.32 * k, z + 0.30], { leftPoint: [-0.15, 0.75, 0.6], rightPoint: [0.15, 0.55, 0.8], leftPalm: [-1, 0, 0], rightPalm: [1, 0, 0], leftGrip: 0.06, rightGrip: 0.06, leftElbow: [0.7, -1, -0.2], rightElbow: [-0.7, -1, -0.2] });
    return { pose: { ...blend(p, q, during(u, 0, long, 0.3)), look: [l[0], l[1] - 0.05 * on, 0.06 * Math.sin(u * 3)] }, face: { laugh: 0.55 * on, smile: 0.4 * on }, dur: long };
  }
  if (way === 1) { // both arms up
    const h = seated ? 0.80 : 0.86, b = 0.03 * Math.sin(u * 13) * during(u, 0.3, long, 0.4), up = ease(u / 0.28) * (1 - ease((u - long * 0.55) / 0.7)), q = arms([0.27 * k, hy + (h + b) * k, z + 0.12], [-0.27 * k, hy + (h - b) * k, z + 0.12], { leftPoint: [0.15, 1, 0], rightPoint: [-0.15, 1, 0], leftPalm: [-0.2, 0, 1], rightPalm: [0.2, 0, 1], leftGrip: 0.85, rightGrip: 0.85, leftElbow: [1, -0.4, 0.2], rightElbow: [-1, -0.4, 0.2] });
    return { pose: { ...blend(p, q, up), look: [l[0], l[1] - 0.15 * up, 0], bend: (p.bend ?? 0) - 0.08 * up }, face: { laugh: on }, dur: long };
  }
  const q = arms(p.leftHand ?? [0.2, hy, 0.1], [-0.20, hy + 0.33 * k, z + 0.36], { rightPoint: [0.1, 0.9, 0.4], rightPalm: [0.9, 0.1, -0.2], rightGrip: 0.85, rightElbow: [-0.5, -1, 0] }); // thumb-side fist, one pump, and an approving nod
  const pump = during(u, 0, long, 0.3), v = Math.sin(lin((u - 0.3) / 0.35) * PI) * 0.10; q.rightHand![1] -= v;
  return { pose: { ...blend(p, q, pump), look: [l[0], l[1] + 0.12 * Math.sin(u * 8) * during(u, 0.5, 1.8, 0.3), 0] }, face: { smile: on, oh: 0.5 * during(u, 0, 0.6, 0.2) }, dur: long };
}
