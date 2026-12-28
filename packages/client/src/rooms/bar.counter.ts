/**
 * Life at the counter. The barman works through real jobs (pulls pints, serves, wipes, polishes, pours a short with a flourish,
 * rings up, chats); the man on the stool drinks his pint, and when it is empty he gets another. Mel dries glasses and
 * builds a tower of them that grows through the match.
 * Every job is a function of its own time and begins and ends in the same resting place, so a gag can take over between jobs.
 */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import { FLOOR } from './kit.ts';
import { ballistic, clamp01, easeBack, easeIn, easeOut, mix, smooth, track, type Cue, type Gag, type Key } from './gags.ts';
import { blend, type Actor, type ActorPose } from './people.ts';
import { drift, gate, walk } from './crowd.ts';
import type { BarShared } from './bar.shared.ts';
import { BELL, FONTS, SPOUTS, clothHung, clothMix, clothOnHead, clothPad, makeProps, type Pint } from './bar.props.ts';
import type { BarTv } from './bar.tv.ts';
import { mouseGag } from './bar.mouse.ts';

type V3 = [number, number, number];
const H = (h: number) => FLOOR + h, BAR = H(1.07);
const AISLE = -3.34, HOME = -2.42, MEL = -0.98, COASTER: V3 = [-1.28, BAR + 0.004, -2.40], TOWER = { x: -0.655, z: -2.86, step: 0.052 };
const rng = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

export interface Job { id: string; dur: number; weight: number; uses?: string[]; can?(): boolean; play(t: number): void; done?(): void }

/** Runs one person's jobs with rests between; steps back while a gag holds him. */
export class Shift {
  job: Job | null = null; t = 0; rest = 1.5; private last = ''; next: Job | null = null;
  constructor(private who: string, private jobs: Job[], private shared: BarShared, private rnd: () => number, private gap: [number, number]) {}
  update(dt: number): boolean {
    if (this.job) {
      this.t += dt; const j = this.job;
      if (this.t < j.dur) { j.play(this.t); return true; }
      j.play(j.dur); j.done?.(); this.shared.busy.release(`shift:${this.who}`); this.job = null; this.rest = mix(this.gap[0], this.gap[1], this.rnd());
      return true;
    }
    if (!this.shared.busy.free([this.who])) { this.rest = Math.max(this.rest, 1.2); return false; }
    this.rest -= dt; if (this.rest > 0) return true;
    if (this.shared.busy.wanted.has(this.who)) return true; // somebody has plans with him
    const fits = (j: Job) => (j.can?.() ?? true) && this.shared.busy.free([this.who, ...(j.uses ?? [])]) && !(j.uses ?? []).some((u) => this.shared.busy.wanted.has(u));
    let j = this.next && fits(this.next) ? this.next : null; if (j) this.next = null;
    if (!j) { const pool = this.jobs.filter((x) => x.weight > 0 && x.id !== this.last && fits(x)); let w = this.rnd() * pool.reduce((a, x) => a + x.weight, 0); j = pool.find((x) => (w -= x.weight) <= 0) ?? null; }
    if (!j) { this.rest = 0.5; return true; }
    this.shared.busy.claim(`shift:${this.who}`, [this.who, ...(j.uses ?? [])]); this.job = j; this.t = 0; this.last = j.id; j.play(0); return true;
  }
  /** For the dev page: drops everything and does this job at time t. */
  force(id: string, t: number): void { if (this.job) { this.job.play(this.job.dur); this.job.done?.(); this.shared.busy.release(`shift:${this.who}`); } const j = this.jobs.find((x) => x.id === id)!; this.shared.busy.claim(`shift:${this.who}`, [this.who, ...(j.uses ?? [])]); this.job = j; this.t = t; j.play(0); }
  ask(id: string): void { this.next = this.jobs.find((j) => j.id === id) ?? null; if (!this.job) this.rest = Math.min(this.rest, 0.4); }
}

export interface Counter {
  gags: Gag[];
  update(dt: number, t: number, calm: boolean): void;
  cue(kind: Cue): void;
  /** Mel comes to work. */
  hire(a: Actor): Gag[];
  resetCustomer(): void; resetBartender(): void;
}

export function counter(ctx: RoomCtx, shared: BarShared, seated: (t: number) => ActorPose, resting: (t: number) => ActorPose, tv: BarTv): Counter {
  const { kit, root } = ctx, { bartender: bar, customer: guest } = shared.actors, { busy, bus } = shared;
  const P = makeProps(kit, root, shared.light, H), rnd = rng(20261), rndG = rng(77), rndM = rng(4242);
  const [glassA, glassB, glassC, glassD] = P.pints as [Pint, Pint, Pint, Pint], towel = P.cloths[0]!, rag = P.cloths[1]!;
  let now = 0, calm = 0, level = 0.86, mine: Pint = glassA, spare: Pint = glassB;
  const tmp = new THREE.Vector3(), tq = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), M4 = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
  P.bell.position.set(BELL.x, H(BELL.h), BELL.z); P.rope.position.copy(P.bell.position); P.bowl.position.set(-1.50, BAR, -2.47);
  const put = (o: THREE.Object3D, p: V3 | THREE.Vector3, up?: V3) => { if (Array.isArray(p)) o.position.set(...p); else o.position.copy(p); o.quaternion.identity(); if (up) o.quaternion.setFromUnitVectors(UP, tmp.set(...up).normalize()); o.visible = true; };

  // ------------------------------------------------ bodies
  /** Puts somebody in the aisle at X(t), turned the way he walks, and gives legs, trunk and swinging arms. */
  const inAisle = (a: Actor, t: number, X: (t: number) => number, hip: number, idle: ActorPose, yaw = 0, z = AISLE): ActorPose => {
    const v = (X(t + 0.08) - X(t - 0.08)) / 0.16, k = smooth(Math.abs(v) / 0.45);
    a.root.position.set(X(t), FLOOR, z); a.root.rotation.y = yaw * (1 - k) + Math.sign(v) * 1.25 * k;
    if (k <= 0) return idle; const w = walk(X(t) / 1.15, k, hip + 0.01); return blend(idle, w, k);
  };
  const L = (a: Actor, p: V3): V3 => a.local(...p);
  /** A hand closed round something upright at a board-space point. */
  const grab = (a: Actor, side: 'left' | 'right', at: V3 | THREE.Vector3, o: { point?: V3; palm?: V3; grip?: number; depth?: number; elbow?: V3 } = {}): ActorPose => {
    const q = Array.isArray(at) ? at : ([at.x, at.y, at.z] as V3), k = side === 'left' ? 1 : -1, point = o.point ?? [-0.28 * k, 0.05, 1], palm = o.palm ?? [-k, 0, 0.1];
    const h = a.wristFor(L(a, q), point, palm, o.depth ?? 0.04), g = o.grip ?? 0.52, e = o.elbow ?? [0.8 * k, -1, -0.3];
    return side === 'left' ? { leftHand: h, leftPoint: point, leftPalm: palm, leftGrip: g, leftElbow: e } : { rightHand: h, rightPoint: point, rightPalm: palm, rightGrip: g, rightElbow: e };
  };
  const over = (base: ActorPose, hand: ActorPose, k: number): ActorPose => { if (k <= 0) return base; if (k >= 1) return { ...base, ...hand }; const part: ActorPose = {}; for (const key of Object.keys(hand) as (keyof ActorPose)[]) if (base[key] !== undefined) (part as Record<string, unknown>)[key] = base[key]; return { ...base, ...blend(part, hand, k) }; };
  const under = (a: Actor, dx = 0.22): V3 => [a.root.position.x + dx, H(0.84), -3.10]; // the shelf below the counter

  // ------------------------------------------------ the towel lives on his shoulder
  let towelHeld = false;
  const towelOnShoulder = () => {
    if (towelHeld) return; const s = bar.world('shoulder01_L', new THREE.Vector3()); towel.mesh.visible = true; towel.mesh.position.set(s.x, s.y + 0.012, s.z - 0.005).add(tmp.set(-0.02, 0.03, 0).applyQuaternion(bar.root.quaternion));
    towel.mesh.quaternion.copy(bar.root.quaternion); 
  };
  towel.shape(clothHung(0.15, 0.52, 0.052, 0.52)); rag.shape(clothPad); rag.mesh.visible = false;
  const ragIn = (a: Actor, side: 'L' | 'R', flat = true) => { const w = a.world(`finger3-1_${side}`, new THREE.Vector3()); rag.mesh.visible = true; if (flat) rag.mesh.position.set(w.x, BAR, w.z + 0.03); else rag.mesh.position.copy(w).add(tmp.set(0, -0.02, 0.03)); rag.mesh.quaternion.copy(a.root.quaternion); };

  // ------------------------------------------------ the barman's jobs
  const lean = (o: ActorPose = {}): ActorPose => ({ ...resting(now), ...o });
  const X = (...k: Key[]) => (t: number) => track(t, k);
  const bow = (p: ActorPose, k: number): ActorPose => (k <= 0 ? p : { ...p, lean: (p.lean ?? 0) + 0.24 * k, bend: (p.bend ?? 0) + 0.34 * k });
  const stream = (font: 0 | 1, on: boolean, top: number) => { P.stream.visible = on; if (on) { const s = SPOUTS[font]!; P.stream.position.set(s.x, BAR + s.h - 0.004, s.z); P.stream.scale.set(1, Math.max(0.005, s.h - top), 1); } };
  const handle = (font: 0 | 1, k: number) => { P.handles[font].rotation.x = -0.72 * k; };
  const handleTop = (font: 0 | 1, k: number): V3 => { const f = FONTS[font], a = -0.72 * k; return [f.x, BAR + 0.285 + 0.115 * Math.cos(a), f.z - 0.012 + 0.115 * Math.sin(a)]; };
  /** Glass under a spout, leaning so the beer runs down its side. Returns the up direction. */
  const underSpout = (font: 0 | 1, tilt: number, lift: number): { at: V3; up: V3 } => { const s = SPOUTS[font]!, dir = FONTS[font].turn > 0 ? 1 : -1, up: V3 = [Math.sin(tilt) * dir * 0.8, Math.cos(tilt), -Math.sin(tilt) * 0.6]; return { at: [s.x - up[0] * 0.10, BAR + 0.010 + lift, s.z - up[2] * 0.10], up }; };

  /** A pint for the man on the stool, and the empty one goes back. 15 s. */
  const pour: Job = {
    id: 'pour', dur: 16, weight: 0, uses: ['pint-guest'],
    play(t) {
      const x = X([0, HOME], [0.8, -2.50], [8.2, -2.50], [9.9, -1.66], [12.2, -1.66], [13.9, HOME]);
      let p = inAisle(bar, t, x, 0.955, lean(), 0);
      const g = spare, s0 = underSpout(0, 0.55, 0.05), s1 = underSpout(0, 0.05, 0.012), tilt = track(t, [[4.4, 0], [6.4, 1]]);
      const shelf = under(bar), carry: V3 = [x(t) + 0.20, H(1.20), AISLE + 0.40], in0 = track(t, [[1.7, 0], [2.6, 1]]), out = track(t, [[7.5, 0], [8.2, 1]]), down = track(t, [[10.7, 0], [11.5, 1]]);
      const mixV = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
      let at = mixV(shelf, mixV(s0.at, s1.at, tilt), in0), up = mixV([0, 1, 0], mixV(s0.up, s1.up, tilt), in0); at[1] += 0.12 * Math.sin(Math.PI * in0) * (1 - in0);
      at = mixV(at, carry, out); up = mixV(up, [0, 1, 0], out); at = mixV(at, [COASTER[0], COASTER[1], COASTER[2]], down); at[1] += 0.05 * Math.sin(Math.PI * down);
      const fill = track(t, [[3.05, 0], [6.7, 1, (q) => q]]); g.level(fill); g.mesh.visible = t > 1.35; if (g.mesh.visible) put(g.mesh, at, up);
      const pull = track(t, [[2.5, 0], [2.95, 1, easeOut], [6.7, 1], [6.95, 0]]); handle(0, pull); stream(0, t > 2.95 && t < 6.85, at[1] - BAR + 0.02 + 0.10 * fill);
      const mid = (b: V3, u: V3 = [0, 1, 0]): V3 => [b[0] + u[0] * 0.065, b[1] + u[1] * 0.065, b[2] + u[2] * 0.065];
      const reach = track(t, [[9.7, 0], [10.4, 1], [11.9, 1], [12.5, 0]]);
      p = bow(p, reach);
      p = over(p, grab(bar, 'left', mid(at, up)), track(t, [[0.6, 0], [1.3, 1], [11.6, 1], [12.3, 0]]));
      // right hand: the handle, then the empty glass
      p = over(p, { ...grab(bar, 'right', handleTop(0, pull), { grip: 0.75, palm: [0.3, 0, 1], point: [0.9, 0.3, 0.2] }), rightElbow: [-1, -0.2, -0.2] }, track(t, [[1.9, 0], [2.5, 1], [6.95, 1], [7.6, 0]]));
      const lift = track(t, [[10.35, 0], [10.9, 1], [12.4, 1]]), home = track(t, [[13.9, 0], [14.8, 1]]), ex = under(bar, -0.24);
      if (t > 10.3) { const e = mixV(mixV(COASTER, [x(t) - 0.20, H(1.22), AISLE + 0.42], lift), ex, home); e[1] += 0.04 * Math.sin(Math.PI * lift); mine.level(level); if (t < 14.8) put(mine.mesh, e); else mine.mesh.visible = false; p = over(p, grab(bar, 'right', mid(e)), track(t, [[14.6, 1], [15.4, 0]])); }
      if (t > 9.6 && t <= 10.3) p = over(p, grab(bar, 'right', mid(COASTER)), track(t, [[9.6, 0], [10.3, 1]]));
      const k = Math.abs(bar.root.rotation.y) > 0.5 ? 0 : 1;
      p.look = [track(t, [[0.8, 0.1], [1.4, -0.1], [8, 0], [9.9, 0.35], [12, 0.45], [13, 0]]) , mix(0.1, track(t, [[0.8, 0.25], [1.3, 0.55], [2.4, 0.42], [6.9, 0.42], [8, 0.1], [10, 0.45], [11.6, 0.45], [12, 0.0]]), k), 0]; p.twist = 0;
      bar.pose(p);
    },
    done() { [mine, spare] = [spare, mine]; level = 1; stream(0, false, 0); handle(0, 0); spare.mesh.visible = false; if (guest.absent) waiting = 1; bus.emit('served', { who: 'customer', x: COASTER[0] }); },
  };

  const wipe: Job = {
    id: 'wipe', dur: 11, weight: 3,
    play(t) {
      const x = X([0, HOME], [2.2, HOME], [4.0, -2.05], [6.0, -2.05], [7.6, -2.72], [9.0, -2.72], [10.2, HOME]);
      let p = inAisle(bar, t, x, 0.955, lean({ lean: 0.16, bend: 0.3 }), 0); const k = gate(t, 0.9, 10.0, 0.5); bar.root.rotation.y *= 0.45;
      const w = t * 7.2 + 1.5 * Math.sin(t * 1.3), at: V3 = [x(t) - 0.14 + 0.13 * Math.sin(w), BAR + 0.045, -2.80 + 0.07 * Math.sin(w * 0.5) + 0.03 * Math.cos(w)];
      p = over(p, { rightHand: L(bar, at), rightPoint: [0.25, -0.1, 1], rightPalm: [0, -1, 0], rightGrip: 0.2 }, k);
      p.look = [track(t, [[0, 0.1], [1, -0.2], [3, 0.1], [4.6, -0.2], [5.4, 0.5], [6.4, 0.5], [7.4, 0]]), track(t, [[0.5, 0.3], [1.2, 0.5], [4.8, 0.45], [5.4, 0.05], [6.4, 0.05], [7.2, 0.5], [9.5, 0.45]]), 0.05];
      p.twist = 0.05 * Math.sin(w) * k; bar.pose(p); if (k > 0.35) ragIn(bar, 'R'); else rag.mesh.visible = false;
    },
    done() { rag.mesh.visible = false; },
  };

  /** Dries a glass, holds it up to the lamp, breathes on it, dries it again. */
  const polishing = (a: Actor, t: number, x: number, dur: number, base: ActorPose, g: THREE.Object3D, up: number, tall = 0.065): ActorPose => {
    const chest: V3 = [x + 0.03, H(1.24), a.root.position.z + 0.34], eye: V3 = [x + 0.20, H(1.20 + up), a.root.position.z + 0.40], shelf = under(a, 0.16);
    const take = track(t, [[0.8, 0], [1.6, 1], [dur - 1.7, 1], [dur - 0.9, 0]]), raise = track(t, [[4.6, 0], [5.4, 1], [6.9, 1], [7.4, 0.55], [7.9, 0.55], [8.4, 0]]);
    const at: V3 = [0, 1, 2].map((i) => mix(mix(shelf[i]!, chest[i]!, take), eye[i]!, raise)) as V3, rub = gate(t, 1.7, 4.5, 0.3) + gate(t, 8.4, dur - 1.8, 0.3), a0 = t * 9;
    g.visible = t > 0.95 && t < dur - 1.0; g.position.set(at[0], at[1], at[2]); g.rotation.set(0.35 * raise, 0, -0.25 * raise + 0.05 * Math.sin(a0) * rub);
    const mid: V3 = [at[0], at[1] + tall, at[2]]; let p = over(base, grab(a, 'left', mid), gate(t, 0.2, dur, 0.7));
    const r: V3 = [mid[0] - 0.045 + 0.012 * Math.cos(a0) * rub, mid[1] + 0.035 * Math.sin(a0) * rub + 0.01, mid[2] + 0.02 * Math.sin(a0 * 0.5) * rub];
    p = over(p, grab(a, 'right', r, { grip: 0.5, depth: 0.03 }), gate(t, 1.0, dur - 1.2, 0.6) * (1 - 0.75 * raise));
    p.look = [mix(0.06, 0.34, raise), track(t, [[0.4, 0.2], [1.2, 0.5], [4.6, 0.42], [5.3, -0.12], [6.9, -0.12], [7.4, 0.12], [8.4, 0.42], [dur - 1, 0.45], [dur, 0.2]]), 0.12 * raise]; p.jaw = 0.16 * gate(t, 7.3, 8.1, 0.2); p.bend = (p.bend ?? 0) - 0.10 * raise; p.shrug = 0.12 * rub;
    return p;
  };
  const polish: Job = { id: 'polish', dur: 12.5, weight: 2.5, play(t) { const x = X([0, HOME]); const p = polishing(bar, t, x(t), 12.5, inAisle(bar, t, x, 0.955, lean(), 0), glassD.mesh, 0.36); glassD.level(0); bar.pose(p); const g = gate(t, 1.2, 11.2, 0.4); if (g > 0.4) ragIn(bar, 'R', false); else rag.mesh.visible = false; }, done() { glassD.mesh.visible = false; rag.mesh.visible = false; } };

  /** Takes a bottle from the back bar, lets it turn once in the air, pours a short, drinks it himself when nobody looks. */
  const short: Job = {
    id: 'short', dur: 17, weight: 1.6,
    play(t) {
      const x = X([0, HOME], [1.2, -2.24], [15.6, -2.24], [16.6, HOME]), back = track(t, [[0.8, 0], [1.7, 1], [2.6, 1], [3.4, 0]]) + track(t, [[8.6, 0], [9.4, 1], [10.2, 1], [11.0, 0]]);
      let p = inAisle(bar, t, x, 0.965, lean({ bend: 0.12 }), Math.PI * back); const bx = x(t), bk = Math.PI * back;
      const shelf: V3 = [-2.20, H(1.342), -3.98], hand: V3 = [bx - 0.20 * Math.cos(bk), H(1.16), AISLE + 0.36 * Math.cos(bk) + 0.20 * Math.sin(bk) * 0];
      const out = track(t, [[1.9, 0], [2.5, 1], [9.5, 1], [10.1, 0]]), at: V3 = [0, 1, 2].map((i) => mix(shelf[i]!, hand[i]!, out)) as V3;
      const toss = clamp01((t - 3.9) / 0.62), fly = t > 3.9 && t < 4.52, up = fly ? ballistic(toss * 0.62, 3.04) : 0; at[1] += up + 0.05 * gate(t, 3.6, 4.7, 0.3) * (fly ? 0 : 1);
      const glass: V3 = [-2.36, BAR, -2.84], pr = track(t, [[5.0, 0], [5.6, 1], [7.0, 1], [7.5, 0]]); if (pr > 0) { at[0] = mix(at[0], glass[0] + 0.27, pr); at[1] = mix(at[1], BAR + 0.17, pr); at[2] = mix(at[2], glass[2] + 0.0, pr); }
      put(P.bottle, at); P.bottle.visible = t > 2.0 && t < 10.0; P.bottle.rotation.set(0, 0, toss * Math.PI * 2 * (t < 4.6 ? 1 : 0) + 1.72 * pr);
      if (pr > 0.9) { P.stream.visible = true; P.stream.position.set(glass[0], BAR + 0.15, glass[2]); P.stream.scale.set(0.8, 0.115, 0.8); } else P.stream.visible = false;
      const midB: V3 = [at[0] - Math.sin(P.bottle.rotation.z) * 0.12, (fly ? at[1] - up * 0.75 : at[1]) + 0.12 * Math.cos(fly ? 0 : P.bottle.rotation.z), at[2]];
      p = over(p, grab(bar, 'right', midB, { grip: fly ? 0.15 : 0.55, point: [0.25, 0.1 + 0.6 * pr, 1] }), track(t, [[1.3, 0], [1.9, 1], [10.0, 1], [10.6, 0]]));
      // the glass waits; a look left, a look right, gone
      const sip = track(t, [[12.6, 0], [13.3, 1], [14.3, 1], [15.0, 0]]), show = t > 4.6 && t < 16; if (show) { const m = bar.mouth(new THREE.Vector3()), tl = 0.2 * sip + 0.7 * gate(t, 13.2, 14.5, 0.3), g: V3 = [mix(glass[0], m.x, sip), mix(glass[1], m.y - 0.09 * Math.cos(tl), sip) + 0.02 * Math.sin(Math.PI * sip), mix(glass[2], m.z + 0.02 + 0.09 * Math.sin(tl), sip)]; put(P.tumbler, g, [0, Math.cos(tl), -Math.sin(tl)]); p = over(p, grab(bar, 'left', [g[0], g[1] + 0.02, g[2] + 0.01], { point: [-0.75, 0.15, 0.4], palm: [-0.4, 0, -0.9], elbow: [0.8, -1, 0.2] }), track(t, [[11.8, 0], [12.5, 1], [15.0, 1], [15.8, 0]])); P.tumbler.visible = t > 4.7 && (t < 12.0 || t > 0); if (t > 13.9) P.tumbler.scale.set(1, 1, 1); } else P.tumbler.visible = false;
      p.look = [track(t, [[3.4, 0], [4.8, 0], [5.2, -0.1], [7.3, 0], [8.2, 0.1], [11.2, 0], [11.5, 0.75], [11.9, 0.75], [12.2, -0.6], [12.6, -0.6], [12.9, 0], [15.6, 0], [16, 0.3]]), track(t, [[3.5, 0.1], [3.9, 0], [4.2, -0.35], [4.55, 0.1], [5.2, 0.5], [7.4, 0.5], [8, 0], [11.2, 0], [13.2, 0], [13.6, -0.38], [14.3, -0.38], [14.8, 0.1]]), 0]; p.bend = (p.bend ?? 0) - 0.12 * gate(t, 13.3, 14.6, 0.3); p.shrug = 0.5 * gate(t, 14.5, 15.3, 0.25);
      bar.pose(p);
    },
    done() { P.bottle.visible = P.tumbler.visible = P.stream.visible = false; },
  };

  const till: Job = {
    id: 'till', dur: 9, weight: 1.4,
    play(t) {
      const x = X([0, HOME], [1.0, -2.36], [7.8, -2.36], [8.6, HOME]), back = track(t, [[0.7, 0], [1.7, Math.PI], [6.6, Math.PI], [7.6, 0]]);
      let p = inAisle(bar, t, x, 0.965, lean({ bend: 0.08, lean: 0.04 }), back); const tap = Math.max(0, Math.sin(t * 8.5)) * gate(t, 2.2, 5.4, 0.2);
      const k = gate(t, 1.6, 6.6, 0.6); p = over(p, { rightHand: [-0.10 + 0.07 * Math.sin(t * 3.1), 1.26 + 0.03 * tap, 0.42], rightPoint: [0.1, -0.2, 1], rightPalm: [0, -1, 0], rightGrip: 0.55, leftHand: [0.22, 1.02, 0.36], leftPoint: [-0.3, 0, 1], leftPalm: [0, -1, 0] }, k);
      p.look = [track(t, [[1.7, 0], [5.6, 0], [6, 0.35], [6.6, 0.35], [7.2, 0]]), track(t, [[1.2, 0.1], [2, 0.42], [5.4, 0.42], [6, 0.1]]), 0.08 * gate(t, 4.6, 5.6)]; bar.pose(p);
    },
  };

  /** Elbows on the counter, a story for the man on the stool. Both of them are in it. */
  const chat: Job = {
    id: 'chat', dur: 17, weight: guest.absent ? 0 : 2.6, uses: ['customer'],
    play(t) {
      const x = X([0, HOME], [1.5, -2.16], [15.0, -2.16], [16.6, HOME]); const k = gate(t, 1.4, 15.0, 0.8);
      let p = inAisle(bar, t, x, mix(0.955, 0.90, k), lean(), 0.35 * k);
      const talk = gate(t, 2.4, 9.6, 0.5), size = track(t, [[5.0, 0.08], [6.2, 0.16], [7.4, 0.34], [8.6, 0.46], [9.2, 0.46]]); // the fish grows as he tells it
      const elbow: ActorPose = { hips: [0, 0.90, -0.05], lean: 0.30, bend: 0.30, leftHand: [0.14, 1.12, 0.46], rightHand: [-0.14, 1.12, 0.46], leftPoint: [-1, 0.1, 0.5], rightPoint: [1, 0.1, 0.5], leftPalm: [0, -1, 0], rightPalm: [0, -1, 0], leftGrip: 0.35, rightGrip: 0.4, leftElbow: [1, -0.6, 0], rightElbow: [-1, -0.6, 0] };
      p = blend(p, elbow, k * (1 - 0.7 * talk));
      const beat = 0.02 * Math.sin(t * 6.3) + 0.012 * Math.sin(t * 9.1);
      p = over(p, { leftHand: [size * 0.5 + 0.05, 1.27 + beat, 0.44], rightHand: [-size * 0.5 - 0.05, 1.27 + beat, 0.44], leftPoint: [0.05, 0.25, 1], rightPoint: [-0.05, 0.25, 1], leftPalm: [-1, 0, 0], rightPalm: [1, 0, 0], leftGrip: 0.12, rightGrip: 0.12 }, talk);
      p.look = [0.42 * k + 0.05 * Math.sin(t * 2.3), mix(0.2, 0.0, k) + 0.05 * Math.sin(t * 3.7) * talk + 0.10 * gate(t, 12.2, 14.2) * Math.sin(t * 9), 0.06 * k]; p.jaw = talk * 0.10 * Math.max(0, Math.sin(t * 11) * Math.sin(t * 2.7 + 1)) + 0.14 * gate(t, 12.2, 14.4, 0.3);
      p.shrug = 0.35 * gate(t, 9.8, 11.2, 0.3) + 0.12 * gate(t, 12.2, 14.2) * (0.5 + 0.5 * Math.sin(t * 17)); bar.pose(p);
      // he listens, nods, does not believe the last size, then the laugh gets both of them
      const s = seated(now), laugh = gate(t, 11.8, 14.6, 0.4), w = gate(t, 1.0, 16.4, 1.0);
      guest.pose(blend(s, { ...s, look: [-0.42 + 0.03 * Math.sin(t * 2), track(t, [[2, 0.02], [4.2, 0.12], [4.6, 0], [6.4, 0.1], [6.8, 0], [8.8, -0.02], [9.6, 0.18], [11, 0.18], [11.8, -0.06]]) + 0.06 * laugh * Math.sin(t * 9), track(t, [[8.7, 0], [9.6, 0.22], [11.2, 0.22], [11.8, 0]])], bend: 0.20 + 0.12 * laugh + 0.03 * laugh * Math.sin(t * 15), shrug: 0.30 * laugh * (0.6 + 0.4 * Math.sin(t * 15)), jaw: 0.15 * laugh, twist: -0.12 }, w));
      guestDone();
    },
  };

  /** Leans and watches: the television, then the game. */
  const watch: Job = {
    id: 'watch', dur: 9, weight: 1.5,
    play(t) { const x = X([0, HOME], [1.2, -2.30], [7.6, -2.30], [8.6, HOME]); let p = inAisle(bar, t, x, 0.95, lean(), 0.5 * gate(t, 1, 7.8, 0.8)); const k = gate(t, 0.8, 8.2, 0.7);
      p = over(p, { leftHand: [0.30, 1.12, 0.42], leftPoint: [-0.6, 0, 1], leftPalm: [0, -1, 0], rightHand: [-0.02, 1.40, 0.24], rightPoint: [0.4, 0.8, 0.2], rightPalm: [0, 0.2, -1], rightGrip: 0.6, rightElbow: [-0.7, -1, 0.3] }, k); // chin on hand
      p.look = [track(t, [[0.6, 0.2], [1.4, 0.62], [4.8, 0.62], [5.4, 0.05], [8, 0.05]]), track(t, [[0.6, 0.2], [1.4, -0.12], [4.8, -0.12], [5.4, 0.12], [8, 0.2]]), 0.08 * k + 0.05 * gate(t, 3.2, 4.4)]; p.shrug = 0.2 * gate(t, 3.0, 3.6, 0.2); bar.pose(p); },
  };

  // ------------------------------------------------ the man on the stool
  const BIG = new THREE.Vector3(1.6, 1.6, 1.6), nuts = P.nuts, nutHome = (i: number): V3 => { const a = i * 2.4, r = 0.044 * Math.sqrt((i % 13) / 13); return [P.bowl.position.x + r * Math.cos(a), BAR + 0.026 + (i > 12 ? 0.011 : 0) + 0.004 * Math.sin(i * 7), P.bowl.position.z + r * Math.sin(a)]; };
  const setNut = (i: number, p: V3 | null, spin = 0) => { M4.compose(p ? tmp.set(...p) : tmp.set(0, -9, 0), tq.setFromEuler(new THREE.Euler(spin, i, spin * 0.7)), i === 25 ? BIG : ONE); nuts.setMatrixAt(i, M4); nuts.instanceMatrix.needsUpdate = true; };
  for (let i = 0; i < 26; i++) setNut(i, nutHome(i), i);
  /** Glass standing at its place on the bar unless somebody has it. */
  let glassHeld = false;
  let waiting: number | null = null; // a glass somebody brought back, or the fresh pint in its place
  const guestDone = () => { if (guest.absent) { if (busy.by('pint-guest') === undefined) { mine.mesh.visible = waiting !== null; if (waiting !== null) { mine.level(waiting); put(mine.mesh, COASTER); } } return; } if (!glassHeld && busy.by('pint-guest') === undefined) { mine.level(level); put(mine.mesh, COASTER); } };
  /** k: 0 on the bar .. 1 at the lips; tilt 0..1. */
  const lifted = (base: ActorPose, k: number, tilt: number, toast = 0): ActorPose => {
    guest.pose(base); const m = guest.mouth(new THREE.Vector3()), ml = L(guest, [m.x, m.y, m.z]), c = L(guest, COASTER), a = 0.12 * k + (0.35 + 0.85 * (1 - level)) * tilt, up: V3 = [0, Math.cos(a), -Math.sin(a)];
    const lip: V3 = [ml[0] - 0.005, ml[1] - up[1] * 0.147 - 0.004, ml[2] + 0.02 - up[2] * 0.147], arc = Math.sin(Math.PI * clamp01(k)), g: V3 = [mix(c[0], lip[0], k) - 0.04 * arc, mix(c[1], lip[1], k) + 0.05 * arc, mix(c[2], lip[2], k) + 0.06 * arc];
    if (toast > 0) { g[0] += 0.20 * toast; g[1] += 0.10 * toast; g[2] += 0.20 * toast; }
    const mid: V3 = [g[0], g[1] + up[1] * 0.065, g[2] + up[2] * 0.065], point: V3 = [0.35, 0.12, 1], palm: V3 = [1, 0, 0.1];
    const p: ActorPose = { ...base, rightHand: guest.wristFor(mid, point, palm, 0.042), rightPoint: point, rightPalm: palm, rightGrip: 0.52, rightElbow: [-0.9, -0.7, -0.1] };
    const w = guest.root.localToWorld(new THREE.Vector3(...g)); mine.level(level); put(mine.mesh, w); mine.mesh.quaternion.copy(guest.root.quaternion).multiply(tq.setFromUnitVectors(UP, tmp.set(...up))); return p;
  };
  const sipFrom = { v: 1 };
  const sip: Job = {
    id: 'sip', dur: 6.4, weight: 5, uses: ['pint-guest'], can: () => level > 0.03,
    play(t) {
      if (t === 0) sipFrom.v = level; level = Math.max(0, sipFrom.v - 0.21 * track(t, [[1.9, 0], [3.7, 1]]));
      const k = track(t, [[0.7, 0], [1.7, 1], [3.9, 1], [5.0, 0]]), tilt = track(t, [[1.6, 0], [2.1, 1], [3.5, 1], [3.9, 0]]), s = seated(now), b: ActorPose = { ...s, look: [mix(s.look![0], -0.05, gate(t, 0.2, 5.4, 0.5)), track(t, [[0, 0.14], [0.6, 0.35], [1.6, 0.02], [2.1, -0.2], [3.5, -0.24], [4, 0.05], [6, 0.14]]), 0], bend: 0.18 - 0.08 * tilt };
      const w = track(t, [[0, 0], [0.7, 1], [5.0, 1], [5.8, 0]]), p = lifted(b, k, tilt); p.shrug = 0.35 * gate(t, 5.0, 6.0, 0.3); p.jaw = 0.12 * gate(t, 4.4, 5.6, 0.3); guest.pose(w >= 1 ? p : over(b, { rightHand: p.rightHand!, rightPoint: p.rightPoint!, rightPalm: p.rightPalm!, rightGrip: p.rightGrip!, rightElbow: p.rightElbow! }, w));
    },
    done() { if (level < 0.05) { level = 0; thirsty = 0; } },
  };
  let thirsty = -1;
  /** One nut up, and in. */
  const nibble: Job = { id: 'nibble', dur: 5.2, weight: 2.2, uses: ['nuts'], play(t) { nutToss(t, 0, true); }, done() { setNut(25, nutHome(25), 1); } };
  const nutToss = (t: number, wide: number, lands: boolean): void => {
    const s = seated(now), take: V3 = [P.bowl.position.x, BAR + 0.05, P.bowl.position.z], T0 = 1.5, T1 = 2.35; const k = gate(t, 0.1, 5.0, 0.6);
    let p: ActorPose = { ...s, bend: 0.20 - 0.16 * gate(t, 1.4, 2.7, 0.3), look: [mix(s.look![0], 0, k), track(t, [[0.2, 0.2], [0.7, 0.35], [1.4, 0.0], [1.9, -0.45], [2.3, -0.5], [2.9, 0.05]]), 0], jaw: 0.30 * gate(t, 1.6, 2.6, 0.15) + 0.05 * gate(t, 2.7, 4.6, 0.2) * (0.5 + 0.5 * Math.sin(t * 13)) };
    const hold = L(guest, take), out: V3 = [-0.10, 1.13, 0.40], h: V3 = [0, 1, 2].map((i) => mix(hold[i]!, out[i]!, track(t, [[0.8, 0], [1.3, 1]]))) as V3; h[1] += track(t, [[1.3, 0], [T0 - 0.08, -0.05], [T0 + 0.06, 0.10, easeOut], [2.2, 0]]);
    p = over(p, { rightHand: [h[0] - 0.03, h[1], h[2] - 0.13], rightPoint: [0.25, 0.3, 1], rightPalm: [0.3, mix(-1, 1, track(t, [[0.8, 0], [1.25, 1]])), 0.2], rightGrip: 0.5, rightElbow: [-0.8, -1, 0] }, gate(t, 0.1, 4.0, 0.6));
    guest.pose(p); const a = guest.world('finger2-3_R', new THREE.Vector3()), m = guest.mouth(new THREE.Vector3());
    if (t < 0.75) setNut(25, nutHome(25), 1); else if (t < T0) setNut(25, [a.x, a.y + 0.01, a.z], 1);
    else if (t < T1) { const u = (t - T0) / (T1 - T0), T = T1 - T0, v = (m.y - a.y) / T + 0.5 * 9.81 * T; setNut(25, [mix(a.x, m.x + wide, u), a.y + ballistic(u * T, v), mix(a.z, m.z, u)], t * 14); } else if (lands) setNut(25, null);
    guestDone();
  };
  const phone: Job = {
    id: 'phone', dur: 13, weight: 1.6,
    play(t) {
      const s = seated(now), k = gate(t, 0.3, 12.6, 0.9), at: V3 = [0.10, 1.10, 0.36], scroll = 0.012 * Math.max(0, Math.sin(t * 3.4));
      let p = over(s, { leftHand: guest.wristFor(at, [-0.4, 0.75, 0.6], [-0.3, 0.45, -0.9], 0.02), leftPoint: [-0.4, 0.75, 0.6], leftPalm: [-0.3, 0.45, -0.9], leftGrip: 0.35, leftElbow: [0.6, -1, 0.1] }, k);
      const show = gate(t, 8.4, 11.6, 0.5); p.look = [mix(s.look![0], 0.10, k) - 0.45 * show, mix(0.14, 0.46, k) - 0.4 * show, 0.05]; p.shrug = 0.22 * gate(t, 6.4, 7.8, 0.3) * (0.6 + 0.4 * Math.sin(t * 15)); p.jaw = 0.12 * gate(t, 6.4, 7.8, 0.3); p.bend = 0.24;
      guest.pose(p); const w = guest.world('finger3-2_L', new THREE.Vector3()); P.phone.visible = t > 0.9 && t < 12.2; if (P.phone.visible) { P.phone.position.copy(w).add(tmp.set(0.0, 0.02 + scroll * 0.2, -0.02)); P.phone.rotation.set(0, guest.root.rotation.y + Math.PI + 0.1, 0); P.phone.rotateX(-0.55); }
      guestDone();
    }, done() { P.phone.visible = false; },
  };
  /** Turns on the stool to see how the game goes. */
  const lookOver: Job = { id: 'game', dur: 7.5, weight: 3, play(t) { const s = seated(now), k = track(t, [[0.2, 0], [1.3, 1], [6.0, 1], [7.2, 0]]); guest.pose({ ...s, twist: 0.55 * k, turn: 0.18 * k, look: [mix(s.look![0], 0.85 + 0.05 * Math.sin(t * 1.9), k), mix(s.look![1], 0.12, k), 0.05 * k + 0.09 * gate(t, 3.0, 4.6, 0.5)], shrug: 0.25 * gate(t, 4.6, 5.4, 0.3) }); guestDone(); } };

  // ------------------------------------------------ reactions to the game, on top of whatever is going on
  let react: { kind: Cue; t: number } | null = null;
  const reactBar = (p: ActorPose): ActorPose => {
    if (!react) return p; const t = react.t - 0.35, k = gate(t, 0, react.kind === 'win' ? 3.6 : 2.4, 0.35); if (k <= 0) return p;
    if (react.kind === 'miss') return blend(p, { ...p, shrug: 0.7, look: [0.05 + 0.28 * Math.sin(t * 5.5) * gate(t, 0.8, 2.4), 0.25, 0.12], jaw: 0.05, rightHand: [-0.10, 1.60, 0.16], rightPoint: [0.8, 0.5, 0.1], rightPalm: [0, 0.1, -1], rightGrip: 0.12, rightElbow: [-1, -0.5, 0.2] }, k); // cannot look
    const c = 0.035 + 0.07 * Math.abs(Math.sin(t * 9)), y = react.kind === 'win' ? 1.62 : 1.36;
    return blend(p, { ...p, bend: 0.05, look: [0.2, 0.05, 0.05], leftHand: [c, y, 0.36], rightHand: [-c, y, 0.36], leftPoint: [-0.1, 0.8, 0.6], rightPoint: [0.1, 0.8, 0.6], leftPalm: [-1, 0, 0], rightPalm: [1, 0, 0], leftGrip: 0.08, rightGrip: 0.08, jaw: 0.10 }, k);
  };
  const reactGuest = (p: ActorPose): ActorPose => {
    if (!react) return p; const t = react.t - 0.6, k = gate(t, 0, 3.0, 0.5); if (k <= 0) return p; const turned: ActorPose = { ...p, twist: 0.5 * k, turn: 0.15 * k, look: [mix(p.look![0], 0.85, k), 0.1, 0.05] };
    if (react.kind === 'miss') return { ...turned, look: [mix(p.look![0], 0.8, k) + 0.18 * Math.sin(t * 6) * gate(t, 0.8, 2.8), 0.22, 0.1], shrug: 0.4 * k };
    if (level < 0.08 || busy.by('pint-guest') !== undefined) return { ...turned, jaw: 0.14 * k };
    glassHeld = true; const q = lifted(turned, gate(t, 0.2, 2.9, 0.6) * 0.8, 0, gate(t, 0.6, 2.4, 0.4)); return over({ ...turned, jaw: 0.14 * k }, { rightHand: q.rightHand!, rightPoint: q.rightPoint!, rightPalm: q.rightPalm!, rightGrip: q.rightGrip!, rightElbow: q.rightElbow! }, track(t, [[0, 0], [0.4, 1], [2.7, 1], [3.0, 0]]));
  };

  // ------------------------------------------------ gags of the two men
  const mel: { a: Actor | null; tower: number } = { a: null, tower: 3 };

  /** He shakes it as if his life hung on it. Out comes the drink; then comes the decoration. */
  const cocktail: Gag = {
    id: 'cocktail', duration: 21, side: -1, cues: ['twenty', 'win'], uses: ['bartender', 'coupe', 'counter-left'],
    play(t) {
      const at: V3 = [-2.24, BAR, -2.80], x = X([0, HOME], [0.8, -2.30], [19.4, -2.30], [20.6, HOME]); let p = inAisle(bar, t, x, 0.965, lean({ bend: 0.10, lean: 0.05 }), 0);
      // three rounds, each bigger; the last one takes the whole man
      const r1 = gate(t, 1.7, 3.0, 0.2), r2 = gate(t, 3.4, 5.0, 0.2), r3 = gate(t, 5.5, 8.3, 0.25), amp = 0.045 * r1 + 0.08 * r2 + 0.13 * r3, w = t * mix(24, 33, r3), sh = Math.sin(w), side = track(t, [[1.6, 0], [1.9, -1], [3.1, -1], [3.5, 1], [5.0, 1], [5.6, 0]]);
      const c: V3 = [side * 0.17 + 0.02 * r3 * Math.sin(w * 0.5), track(t, [[1.0, 1.18], [1.8, 1.48], [5.0, 1.50], [5.7, 1.34], [6.6, 1.58], [7.4, 1.30], [8.2, 1.70], [8.8, 1.24]]) + amp * 0.35 * sh, 0.30 + amp * sh];
      const pour = track(t, [[9.4, 0], [10.0, 1], [11.6, 1], [12.0, 0]]), wW = (q: V3): V3 => { const v = bar.root.localToWorld(new THREE.Vector3(...q)); return [v.x, v.y, v.z]; };
      const s0 = under(bar, -0.1), pick = track(t, [[0.7, 0], [1.4, 1]]), drop = track(t, [[12.2, 0], [12.9, 1]]), cw = wW(c), pw: V3 = [at[0] + 0.20, at[1] + 0.30, at[2] + 0.01]; const S: V3 = [0, 1, 2].map((i) => mix(mix(mix(s0[i]!, cw[i]!, pick), pw[i]!, pour), s0[i]!, drop)) as V3;
      P.shaker.visible = t > 0.75 && t < 12.85; P.shaker.position.set(...S); P.shaker.rotation.set(0.5 * r3 * sh + 0.35 * (r1 + r2) * sh, 0, side * -0.5 * (r1 + r2) + 2.05 * pour);
      const ax = -Math.sin(P.shaker.rotation.z), ay = Math.cos(P.shaker.rotation.z), lo: V3 = [S[0] + ax * 0.05, S[1] + ay * 0.05, S[2]], hi: V3 = [S[0] + ax * 0.16, S[1] + ay * 0.16, S[2]], h = gate(t, 0.2, 12.9, 0.6);
      p = over(p, grab(bar, 'left', lo, { grip: 0.5, depth: 0.05 }), gate(t, 1.0, 9.4, 0.4)); p = over(p, grab(bar, 'right', hi, { grip: 0.5, depth: 0.04 }), h);
      // coupe
      P.coupe.visible = t > 8.9 && t < 20.4; const away = track(t, [[19.4, 0], [20.2, 1]]); put(P.coupe, [at[0], at[1] - 0.30 * away * 0, at[2]]); P.coupe.visible = t > 8.9; P.coupe.scale.set(1, 1, 1);
      if (pour > 0.85 && t < 11.5) { P.stream.visible = true; P.stream.position.set(at[0], at[1] + 0.31, at[2]); P.stream.scale.set(0.8, t < 10.9 ? 0.18 : 0.02, 0.8); } else P.stream.visible = false;
      // one umbrella. He looks. Another. He looks. All of them.
      const T = [13.6, 15.2, 16.4, 16.75, 17.05, 17.3, 17.5, 17.7, 17.85], n = T.filter((q) => t > q).length; P.umbrellas.count = n;
      for (let i = 0; i < n; i++) { const a = i * 2.4, r = i === 0 ? 0.0 : 0.030, set = easeBack(clamp01((t - T[i]!) / 0.25)); M4.compose(tmp.set(at[0] + r * Math.cos(a), at[1] + 0.15 + 0.012 * (i % 3) + 0.05 * (1 - set), at[2] + r * Math.sin(a)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55 * Math.sin(a) * (i ? 1 : 0.4), a, -0.55 * Math.cos(a) * (i ? 1 : 0.4))), ONE); P.umbrellas.setMatrixAt(i, M4); } P.umbrellas.instanceMatrix.needsUpdate = true;
      const dab = t > 13 && t < 18.2 ? Math.max(...T.map((q) => Math.max(0, 1 - Math.abs(t - q) / 0.32))) : 0;
      if (t > 13) p = over(p, grab(bar, 'right', [at[0] - 0.01, at[1] + 0.20 + 0.14 * (1 - dab), at[2] - 0.05 * (1 - dab)], { grip: 0.6, point: [0.35, -0.55, 0.8], palm: [0.5, -0.6, 0.2], depth: 0.02, elbow: [-1, 0.1, -0.2] }), gate(t, 13, 18.4, 0.4));
      const proud = gate(t, 18.3, 20.0, 0.4); p = over(p, { leftHand: [0.30, 1.12, 0.42], rightHand: [-0.30, 1.12, 0.42], leftPoint: [0, 0, 1], rightPoint: [0, 0, 1], leftPalm: [0, -1, 0], rightPalm: [0, -1, 0] }, proud);
      p.look = [track(t, [[1, 0], [1.9, -0.25], [3.2, -0.25], [3.6, 0.3], [5, 0.3], [5.6, 0], [9.2, -0.05], [12.4, 0], [18.3, 0], [18.8, 0.35], [20, 0.35]]), track(t, [[0.8, 0.3], [1.6, 0.0], [5.5, 0], [6.5, -0.15], [8.4, -0.2], [9.2, 0.42], [12.2, 0.42], [13.8, 0.42], [14.2, 0.42], [16.2, 0.45], [18.1, 0.45], [18.6, -0.1], [20, -0.05]]), 0.18 * (gate(t, 14.2, 15.0, 0.25) - gate(t, 15.6, 16.2, 0.2)) + 0.10 * r3 * sh];
      p.jaw = 0.12 * r3; p.shrug = 0.5 * r3; p.tip = 0.04 * r3 * Math.sin(w * 0.5); p.bend = (p.bend ?? 0) + 0.08 * r3 * Math.sin(w * 0.5) - 0.14 * proud; bar.pose(p);
    },
    reset() { P.shaker.visible = P.stream.visible = false; P.coupe.visible = false; P.umbrellas.count = 0; bar.root.position.x = HOME; bar.root.rotation.y = 0; },
  };

  /** He misses his mouth. Twice. The third one is caught, just not by him. */
  const peanuts: Gag = {
    id: 'peanuts', duration: 19, side: -1, cues: ['miss'], uses: ['bartender', 'customer', 'nuts', 'pint-guest'],
    play(t) {
      const cyc = t < 5 ? t : t < 10 ? t - 5 : t < 15 ? t - 10 : 5, round = t < 5 ? 0 : t < 10 ? 1 : 2;
      const x = X([0, HOME], [1.4, -2.50], [17.4, -2.50], [18.6, HOME]); let b = inAisle(bar, t, x, 0.955, lean(), 0.25 * gate(t, 1, 17.6, 0.6));
      // he throws one-handed over his own head; the arc is honest, his aim is not
      nutToss(cyc, 0, false); const hand = guest.world('finger2-3_R', new THREE.Vector3()), T0 = 1.5; b.look = [track(t, [[0, 0.1], [3, 0.1]]), 0.45, 0];
      const forehead = new THREE.Vector3(), mouth = new THREE.Vector3(); const hit = [3.0, 7.35, 12.5];
      const up1 = gate(t, 2.95, 4.9, 0.25), up2 = gate(t, 7.45, 9.6, 0.2), open = gate(t, 12.05, 13.0, 0.15);
      b.look = [track(t, [[2.4, 0.05], [3.1, 0], [3.6, 0.0], [7.3, 0], [7.8, 0.62], [9.4, 0.62], [9.9, 0.05], [13.2, 0.05], [14.4, 0.62], [16.6, 0.62], [17.2, 0.1]]), track(t, [[1, 0.42], [2.95, 0.42], [3.06, 0.30, easeOut], [3.5, -0.55], [4.7, -0.55], [5.2, 0.42], [7.3, 0.42], [7.42, 0.28, easeOut], [7.9, 0.0], [9.4, 0.0], [10.0, 0.42], [11.9, 0.42], [12.2, -0.42, easeOut], [12.55, -0.42], [13.1, 0.36], [14.4, 0.02], [17, 0.02]]), 0.1 * up2]; // looks at the ceiling, then at him, then does not look at all
      b.jaw = 0.34 * open + 0.06 * gate(t, 13.0, 16.4, 0.2) * (0.5 + 0.5 * Math.sin(t * 12)); b.shrug = 0.3 * up1; const w = t * 6.5, k = gate(t, 0.6, 17.2, 0.6);
      b = over(b, { rightHand: L(bar, [x(t) - 0.14 + 0.09 * Math.sin(w) * (1 - Math.max(up1, up2, open)), BAR + 0.045, -2.82]), rightPoint: [0.25, -0.1, 1], rightPalm: [0, -1, 0], rightGrip: 0.2 }, k); bar.pose(b); if (k > 0.4) ragIn(bar, 'R'); else rag.mesh.visible = false;
      bar.mouth(mouth); forehead.copy(mouth).add(tmp.set(0.02, 0.13, 0.01));
      const goal = round === 2 ? mouth : forehead, th = 5 * round + T0, dur = hit[round]! - th; const u = (t - th) / dur;
      if (cyc < 0.75) setNut(25, nutHome(25), 1); else if (u < 0) setNut(25, [hand.x, hand.y + 0.01, hand.z], 1);
      else if (u < 1) { const v = (goal.y - hand0.y) / dur + 0.5 * 9.81 * dur; setNut(25, [mix(hand0.x, goal.x, u), hand0.y + ballistic(u * dur, v), mix(hand0.z, goal.z, u)], t * 14); }
      else if (round === 2) setNut(25, null); else { const f = t - hit[round]!, y = goal.y + ballistic(f, 0.9); setNut(25, y > BAR + 0.01 || true ? [goal.x + 0.35 * f, Math.max(y, BAR + 0.009), Math.min(goal.z + 0.5 * f, -2.62)] : null, Math.min(f, 0.6) * 20); if (f > 1.6) setNut(25, nutHome(25), 1); }
      if (u < 0) hand0.copy(hand);
      // the man on the stool: waits with his mouth open, then finds the bottles interesting
      if (cyc > 2.4 || t >= 15) { const s = seated(now), g1 = gate(t, 2.6, 5.0, 0.4), g2 = gate(t, 7.2, 10, 0.4), g3 = gate(t, 12.6, 18.4, 0.5), kk = Math.max(g1, g2, g3); guest.pose(blend(s, { ...s, twist: 0.1, look: [track(t, [[2.6, 0], [3.2, -0.35], [4.4, 0.7], [5, 0], [7.2, 0], [7.6, -0.3], [8.2, 0.9], [9.6, 0.9], [10, 0], [12.6, -0.35], [15.4, -0.35], [16, -0.2]]), track(t, [[3.2, -0.15], [4.4, -0.35], [5, 0], [7.4, -0.05], [8.2, 0.1], [9.6, 0.1], [12.6, 0], [14, 0.0], [15.0, 0.18], [15.5, -0.02], [16, 0.18], [16.5, 0]]), 0], jaw: 0.28 * gate(t, 2.4, 3.3, 0.15) + 0.2 * gate(t, 12.6, 14.4, 0.2), shrug: 0.5 * Math.max(gate(t, 3.0, 3.8, 0.2), gate(t, 7.4, 8.4, 0.2)) }, kk)); guestDone0(); }
    },
    reset() { setNut(25, nutHome(25), 1); rag.mesh.visible = false; bar.root.position.x = HOME; bar.root.rotation.y = 0; },
  };
  const hand0 = new THREE.Vector3(), guestDone0 = () => { mine.level(level); put(mine.mesh, COASTER); };

  /** The bell for a winner. He rings, and rings, and then it is only rope. */
  const bell: Gag = {
    id: 'bell', duration: 15, side: -1, cues: ['win'], uses: ['bartender', 'bell', 'customer', 'pint-guest'],
    play(t) {
      const x = X([0, HOME], [1.2, -2.68], [13.0, -2.68], [14.4, HOME]), off = 7.0, broke = t > off; let p = inAisle(bar, t, x, 0.97, lean({ bend: 0.05, lean: 0.03 }), -0.15 * gate(t, 1, 13, 0.5));
      const ring = gate(t, 1.9, off, 0.3) * mix(0.6, 1, clamp01((t - 2) / 4)), w = t * 7.6, pull = Math.max(0, Math.sin(w)) * ring, grabK = track(t, [[1.1, 0], [1.8, 1], [10.6, 1], [11.4, 0]]);
      P.bell.rotation.set(0, 0, 0.42 * Math.sin(w - 0.8) * ring + (broke ? 0.42 * Math.exp(-(t - off) * 1.3) * Math.sin((t - off) * 7) : 0)); 
      const swing: V3 = [BELL.x, H(BELL.h - 0.29) - 0.05 * pull, BELL.z]; const held: V3 = [x(t) - 0.18, track(t, [[off, H(1.70)], [off + 0.16, H(1.28), easeIn], [8.4, H(1.30)], [9.0, H(1.52)], [10.4, H(1.52)], [11.2, H(1.1)]]), AISLE + 0.34];
      const h: V3 = broke ? held : [swing[0] + 0.0, swing[1] - 0.02, swing[2]]; P.rope.position.set(broke ? h[0] : BELL.x, broke ? h[1] + 0.31 : H(BELL.h) - 0.05 * pull, broke ? h[2] : BELL.z); P.rope.rotation.set(0, 0, broke ? 0 : 0.06 * Math.sin(w) * ring); if (broke) { const k = track(t, [[off, 0], [off + 0.4, 1]]); P.rope.rotation.z = 2.6 * k; P.rope.position.y = h[1] + 0.31 * Math.cos(2.6 * k); P.rope.position.x = h[0] - 0.31 * Math.sin(2.6 * k) * -1 * -1; }
      P.rope.visible = t < 11.3 || t > 14.5;
      const stagger = gate(t, off, off + 0.9, 0.15); p = over(p, grab(bar, 'right', h, { grip: 0.8, point: [0.2, broke ? 0.2 : 0.9, 0.6], palm: [1, 0, 0.2], elbow: [-0.8, -0.6, 0.1] }), grabK);
      p = over(p, { leftHand: [0.30, 1.58 + 0.05 * Math.sin(w), 0.22], leftPoint: [0.1, 1, 0.1], leftPalm: [0, 0, 1], leftGrip: 0.95, leftElbow: [1, -0.5, 0] }, gate(t, 2.6, off, 0.4)); // the other fist cheers
      p.tip = -0.10 * stagger; p.shrug = 0.4 * stagger + 0.35 * gate(t, 11.2, 12.6, 0.3); p.jaw = 0.14 * ring; p.bend = (p.bend ?? 0) + 0.10 * pull;
      p.look = [track(t, [[0.8, 0], [1.6, -0.35], [2.6, 0.15], [6.8, 0.15], [7.3, -0.3], [8.4, -0.3], [9.0, -0.12], [10.4, -0.12], [11.0, 0.35], [13, 0.35]]), track(t, [[0.8, 0.2], [1.6, -0.4], [2.6, -0.05], [6.8, -0.05], [7.4, 0.3], [7.9, -0.5], [8.5, -0.5], [9.0, 0.2], [10.4, 0.2], [11, 0.0], [12.6, 0.1]]), 0.15 * gate(t, 9.2, 10.4, 0.3)]; bar.pose(p);
      const s = seated(now), k = gate(t, 2.2, 8.0, 0.8), turned: ActorPose = { ...s, twist: 0.45 * k, look: [mix(s.look![0], 0.8, k), mix(s.look![1], 0.05, k), 0], jaw: 0.14 * k }; glassHeld = true; if (level > 0.05) { const q = lifted(turned, 0.8 * gate(t, 2.8, 7.4, 0.6), 0, gate(t, 3.2, 6.8, 0.4) * (1 + 0.15 * Math.sin(w))); guest.pose(over(turned, { rightHand: q.rightHand!, rightPoint: q.rightPoint!, rightPalm: q.rightPalm!, rightGrip: q.rightGrip!, rightElbow: q.rightElbow! }, gate(t, 2.4, 7.9, 0.4))); } else { guest.pose(turned); guestDone0(); }
    },
    reset() { P.bell.rotation.set(0, 0, 0); P.rope.visible = true; P.rope.position.copy(P.bell.position); P.rope.rotation.set(0, 0, 0); bar.root.position.x = HOME; bar.root.rotation.y = 0; glassHeld = false; },
  };

  const mouse = mouseGag({
    kit, root, light: shared.light(-2.3, -2.7, 2.0), counter: BAR, home: HOME, stand: (t, x) => inAisle(bar, t, x, 0.955, lean(), 0), grab: (side, at, e) => grab(bar, side, at, e), over, pose: (p) => bar.pose(p), shelf: () => under(bar),
  });

  // ------------------------------------------------ Mel
  const shiftBar = new Shift('bartender', [wipe, polish, short, till, chat, watch, pour], shared, rnd, [2.2, 5.0]);
  const shiftGuest = new Shift('customer', [sip, nibble, phone, lookOver], shared, rndG, [2.0, 6.0]);
  let shiftMel: Shift | null = null;
  const hire = (a: Actor): Gag[] => { mel.a = a; const m = melAtWork(a); shiftMel = m.shift; melUpdate = m.update; return m.gags; };
  let melUpdate: (dt: number) => void = () => {};

  // stacked tumblers: one instanced mesh
  const tower = new THREE.InstancedMesh(P.empty.geometry, P.empty.material as THREE.Material, 14); tower.frustumCulled = false; tower.count = 0; root.add(tower);

  function melAtWork(m: Actor): { shift: Shift; update(dt: number): void; gags: Gag[] } {
    const HIP = 0.90, foamGlass = glassC;
    const one = new THREE.Mesh(P.empty.geometry, P.empty.material); one.visible = false; root.add(one);
    const idle = (o: ActorPose = {}): ActorPose => { const d = drift(now, 5, 0.06); return { hips: [0.02 * d, HIP, 0], lean: 0.06, bend: 0.10 + 0.01 * Math.sin(now * 1.6), tip: 0.03 * d, sway: -0.03 * d, look: [0.05 + 0.22 * drift(now, 9, 0.05), 0.12 + 0.06 * d, 0.05 * d], leftHand: [0.20, 1.11, 0.42], rightHand: [-0.20, 1.11, 0.42], leftPoint: [-0.35, -0.05, 1], rightPoint: [0.35, -0.05, 1], leftPalm: [0, -1, 0], rightPalm: [0, -1, 0], leftGrip: 0.3, rightGrip: 0.3, leftFoot: [0.11, 0, 0.02], rightFoot: [-0.11, 0, -0.03], ...o }; };
    const slot = (i: number, lean = 0): { at: V3; a: number } => { const h = i * TOWER.step, a = lean * (i / 10) ** 1.4; return { at: [TOWER.x + 0.004 * Math.sin(i * 2.1) + a * h * 0.6, BAR + h, TOWER.z + 0.004 * Math.cos(i * 1.7)], a }; };
    const stack = (n: number, lean = 0) => { tower.count = n; for (let i = 0; i < n; i++) { const s = slot(i, lean); M4.compose(tmp.set(...s.at), tq.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -s.a), ONE); tower.setMatrixAt(i, M4); } tower.instanceMatrix.needsUpdate = true; };
    const x0 = X([0, MEL]);
    /** Dries one and puts it on the tower, more carefully the higher it gets. */
    const drying: Job = {
      id: 'dry', dur: 15, weight: 4, uses: ['tower'], can: () => mel.tower < 10,
      play(t) {
        const p0 = inAisle(m, t, x0, HIP, idle(), 0), careful = mel.tower / 10; let p = polishing(m, Math.min(t, 10.2), MEL, 13.2, p0, one, 0.26, 0.045); one.scale.set(1, 1, 1);
        const s = slot(mel.tower, 0).at, k = track(t, [[10.2, 0], [11.4 + careful * 0.6, 1]]), chest: V3 = [one.position.x, one.position.y, one.position.z];
        if (t > 10.2) { const at: V3 = [mix(chest[0], s[0], k), mix(chest[1], s[1], k) + 0.10 * Math.sin(Math.PI * k), mix(chest[2], s[2], k)]; put(one, at); p = over({ ...p, ...{} }, grab(m, 'left', [at[0], at[1] + 0.05, at[2]]), track(t, [[12.4, 1], [13.4, 0]])); if (careful > 0.35) p = over(p, grab(m, 'right', [at[0] - 0.05, at[1] + 0.02, at[2] - 0.02], { grip: 0.2 }), gate(t, 10.8, 12.8, 0.5) * careful); p.look = [0.25 * k, 0.40 - 0.75 * careful * k, 0.12 * careful * gate(t, 11.6, 13.6, 0.4)]; p.shrug = 0.5 * careful * gate(t, 11.4, 13.2, 0.4); p.twist = 0.2 * k; }
        m.pose(p); if (gate(t, 1.0, 9.8, 0.3) > 0.5 && busy.free(['rag'], 'shift:mel')) { const w = m.world('finger3-1_R', new THREE.Vector3()); cloth2.position.copy(w).add(tmp.set(0.02, -0.03, 0.02)); cloth2.visible = true; } else cloth2.visible = false;
        if (t > 11.6 + careful * 0.6) one.visible = true;
      },
      done() { one.visible = false; cloth2.visible = false; mel.tower++; stack(mel.tower); },
    };
    const cloth2 = new THREE.Mesh(rag.mesh.geometry, rag.mesh.material); cloth2.visible = false; root.add(cloth2);
    /** Tries the finger shot she has just seen, on a bottle cap. */
    const flick: Job = { id: 'flick', dur: 7, weight: 2, play(t) { const k = gate(t, 0.5, 6.4, 0.6), snap = track(t, [[2.6, 0], [2.64, 1, easeOut], [3.4, 0], [4.6, 0], [4.64, 1, easeOut], [5.4, 0]]); let p = inAisle(m, t, x0, HIP, idle(), 0); p = over(bow(p, 0.35 * k), { rightHand: [-0.02, 1.13, 0.40], rightPoint: [0.1, -0.05, 1], rightPalm: [0.5, -0.8, 0], rightGrip: 0.75 - 0.6 * snap, rightElbow: [-1, -0.2, 0] }, k); p.look = [track(t, [[0.4, 0.05], [1.2, 0], [3.0, 0], [3.4, 0.1], [4.2, 0], [5.6, 0.1]]), track(t, [[0.4, 0.1], [1.2, 0.5], [2.6, 0.5], [3.1, 0.05], [3.8, 0.5], [4.6, 0.5], [5.2, 0.05]]), 0.12 * gate(t, 1.6, 2.6)]; p.shrug = 0.3 * gate(t, 5.0, 6.0, 0.3); m.pose(p); } };
    const peek: Job = { id: 'peek', dur: 7.5, weight: 2.4, play(t) { const k = gate(t, 0.3, 7.0, 0.8); let p = inAisle(m, t, x0, HIP, idle(), 0.12 * k); p.hips = [0.10 * k, HIP + 0.03 * k, 0]; p.tip = 0.14 * k; p.sway = 0.08 * k; p.look = [0.12 * k, 0.10 + 0.05 * Math.sin(t * 1.7), 0.10 * k]; const nod = gate(t, 4.4, 5.6, 0.3); p.look[1] += 0.10 * nod * Math.sin(t * 10); p = over(p, { rightHand: [-0.02, 1.38, 0.22], rightPoint: [0.6, 0.7, 0.1], rightPalm: [0, 0.2, -1], rightGrip: 0.55, rightElbow: [-0.6, -1, 0.3] }, gate(t, 2.0, 6.4, 0.5)); m.pose(p); } };
    const tvLook: Job = { id: 'tv', dur: 6, weight: 1.6, play(t) { const k = gate(t, 0.2, 5.8, 0.7); const p = inAisle(m, t, x0, HIP, idle(), 0.7 * k); p.look = [0.55 * k, -0.22 * k, 0.06 * k]; m.pose(p); } };
    /** Down behind the counter for more glasses: gone for a moment, then up again. */
    const crouch: Job = { id: 'crouch', dur: 7.5, weight: 1.6, play(t) { const k = track(t, [[0.4, 0], [1.5, 1], [4.6, 1], [5.8, 0]]); let p = inAisle(m, t, x0, HIP, idle(), 0); p = blend(p, { ...p, hips: [0, 0.42, -0.10], lean: 0.35, bend: 0.4, look: [0.3 * Math.sin(t * 2), 0.3, 0], leftHand: [0.2, 0.55, 0.3], rightHand: [-0.2, 0.55, 0.3] }, k); m.pose(p); } };

    // ---------------------------------------------- the running joke: Mel learns to pull a pint
    let lesson = 0;
    const S1 = SPOUTS[1]!, FG: V3 = [S1.x, BAR + 0.009, S1.z];
    const pull: Gag = {
      id: 'mel-pint', duration: 24, side: -1, cues: ['miss'], uses: ['mel', 'font-2'],
      play(t) { [foam, fountain, perfect][lesson % 3]!(t); },
      reset() { lesson++; handle(1, 0); P.handles[1].position.set(FONTS[1].x, BAR + 0.285, FONTS[1].z - 0.012); P.handles[1].rotation.set(0, 0, 0); foamGlass.mesh.visible = false; stream(1, false, 0); P.drops.count = 0; },
    };
    const atTap = (t: number, k: number, pullK: number, off: V3 | null = null): ActorPose => { let p = inAisle(m, t, x0, HIP, idle(), 0); return over(p, { ...grab(m, 'right', off ?? handleTop(1, pullK), { grip: 0.75, palm: [0.3, 0, 1], point: [0.9, 0.25, 0.25] }), rightElbow: [-1, -0.2, -0.1] }, k); };
    /** Lesson one: all head. It does not stop when she stops. */
    const foam = (t: number) => {
      const place = track(t, [[0.8, 0], [1.6, 1]]), pullK = track(t, [[2.2, 0], [2.6, 1, easeOut], [6.4, 1], [6.6, 0, easeOut]]), hd = track(t, [[2.7, 0], [4.6, 0.105, (q) => q], [6.6, 0.17], [8.0, 0.19], [13.5, 0.40], [14.8, 0.42], [15.3, 0.36], [24, 0.345]]), be = track(t, [[2.7, 0], [6.6, 0.022, (q) => q]]);
      const sh = under(m, 0.2), g: V3 = [0, 1, 2].map((i) => mix(sh[i]!, FG[i]!, place)) as V3; foamGlass.set(be, hd, 0.02 * Math.sin(t * 2.3) * clamp01((hd - 0.18) * 5) + 0.05 * gate(t, 12, 14.8, 1)); if (t > 0.9) put(foamGlass.mesh, g); else foamGlass.mesh.visible = false;
      handle(1, pullK); stream(1, t > 2.65 && t < 6.6 && be + hd < 0.12, be + hd + 0.02);
      let p = atTap(t, gate(t, 1.5, 7.2, 0.5), pullK); p = over(p, grab(m, 'left', [g[0], g[1] + 0.05, g[2]]), track(t, [[0.2, 0], [0.8, 1], [6.8, 1], [7.4, 0]]));
      const back = gate(t, 8.4, 14.4, 0.8), sipK = track(t, [[14.3, 0], [15.0, 1], [15.7, 1], [16.4, 0]]);
      p.look = [track(t, [[1, 0.05], [7.2, 0.05], [7.6, 0.35], [8.2, 0.35], [8.6, 0.08], [16.6, 0.08], [17.2, 0.1], [18.4, -0.9], [19.6, -0.9], [20.1, 0.1], [22, 0.1]]), track(t, [[1, 0.45], [5.0, 0.42], [6.4, 0.32], [7.2, 0.05], [8.2, 0.05], [8.7, 0.34], [13.4, 0.02], [14.2, 0.05], [15.0, 0.12], [16.6, 0], [22, 0.1]]), 0.14 * gate(t, 9.5, 13, 0.6)];
      p.bend = 0.10 - 0.12 * back; p.lean = 0.06 - 0.08 * back + 0.34 * sipK; p.shrug = 0.3 * back; p = over(p, { leftHand: [0.30, 1.30, 0.30], rightHand: [-0.30, 1.30, 0.30], leftPoint: [0.2, 0.9, 0.5], rightPoint: [-0.2, 0.9, 0.5], leftPalm: [0, 0, 1], rightPalm: [0, 0, 1], leftGrip: 0.1, rightGrip: 0.1 }, gate(t, 8.8, 13.6, 0.6)); // hands off, nobody touch it
      // she leans in for a careful sip off the top, wears the result, checks who saw, and puts it out of sight
      const wipeK = gate(t, 20.0, 21.2, 0.35); p = over(p, { rightHand: [-0.02, 1.43, 0.16], rightPoint: [1, 0.2, 0.2], rightPalm: [0, 0, -1], rightGrip: 0.3, rightElbow: [-1, 0, 0.3] }, wipeK);
      const hide = track(t, [[21.4, 0], [22.6, 1]]); if (t > 21) { p = over(p, grab(m, 'left', [mix(g[0], sh[0], hide), mix(g[1], sh[1] - 0.4, hide) + 0.05, mix(g[2], sh[2], hide)]), track(t, [[21, 0], [21.4, 1], [22.8, 1], [23.6, 0]])); if (hide > 0) { put(foamGlass.mesh, [mix(g[0], sh[0], hide), mix(g[1], sh[1] - 0.4, hide), mix(g[2], sh[2], hide)]); if (hide >= 1) foamGlass.mesh.visible = false; } }
      m.pose(p); if (t > 15.0 && t < 20.7) { const mo = m.mouth(new THREE.Vector3()); P.drops.count = 7; for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.0095; M4.compose(tmp.set(mo.x + a, mo.y + 0.018 - Math.abs(i - 3) * 0.0022, mo.z + 0.008 - Math.abs(a) * 0.35), tq.identity(), new THREE.Vector3(0.0085, 0.0075, 0.007)); P.drops.setMatrixAt(i, M4); } P.drops.instanceMatrix.needsUpdate = true; } else P.drops.count = 0;
    };
    /** Lesson two: nothing comes. Harder. Now she holds the handle and the tap has other plans. */
    const fountain = (t: number) => {
      const place = track(t, [[0.8, 0], [1.6, 1], [21.4, 1], [22.4, 0]]), tug = Math.max(gate(t, 2.2, 2.7, 0.12), gate(t, 3.1, 3.6, 0.12), gate(t, 4.1, 5.2, 0.15)), snapT = 5.2, on = t > snapT, jet = gate(t, 5.7, 17.4, 0.25), plug = gate(t, 8.4, 11.2, 0.25), cap = track(t, [[13.6, 0], [14.3, 1], [17.7, 1], [18.6, 0]]);
      const sh = under(m, 0.2); let g: V3 = [0, 1, 2].map((i) => mix(sh[i]!, FG[i]!, place)) as V3; foamGlass.level(0); let up: V3 = [0, 1, 0]; const top: V3 = [FONTS[1].x, BAR + 0.30, FONTS[1].z];
      if (cap > 0) { g = [mix(g[0], top[0], cap), mix(g[1], top[1] + 0.13, cap) + 0.12 * Math.sin(Math.PI * cap), mix(g[2], top[2], cap)]; up = [Math.sin(Math.PI * cap), Math.cos(Math.PI * cap), 0.02]; } if (t > 0.9 && t < 22.35) put(foamGlass.mesh, g, up); else foamGlass.mesh.visible = false;
      const hp: V3 = on ? [MEL - 0.20, track(t, [[snapT, BAR + 0.30], [5.45, BAR + 0.42, easeOut], [6.4, BAR + 0.30], [12, BAR + 0.12]]), AISLE + 0.36] : handleTop(1, tug * 0.8);
      if (on) { P.handles[1].position.set(hp[0] + 0.02, hp[1] - 0.11, hp[2]); P.handles[1].rotation.set(0, 0, 0.25); } else handle(1, tug * 0.8);
      let p = atTap(t, track(t, [[1.6, 0], [2.1, 1]]), 0, hp); p = over(p, grab(m, 'left', [g[0], g[1] + 0.05 * up[1], g[2]]), Math.max(track(t, [[0.2, 0], [0.8, 1], [5.2, 1], [5.6, 0]]), track(t, [[12.8, 0], [13.4, 1], [18.7, 1], [19.3, 0], [20.8, 0], [21.3, 1], [22.4, 1], [23.2, 0]])));
      p = over(p, { ...grab(m, 'left', [top[0], top[1] + 0.02, top[2]], { palm: [0, -1, 0.1], point: [0.2, 0, 1], grip: 0.1, depth: 0.02 }) }, gate(t, 7.9, 11.7, 0.4)); // flat hand on it: worse
      const wet = jet * (1 - 0.7 * cap); p.lean = 0.06 + 0.06 * tug - 0.10 * gate(t, 5.6, 7.6, 0.2); p.bend = 0.10 - 0.10 * tug * Math.sin(t * 22) * 0.3; p.shrug = 0.7 * gate(t, 5.7, 12.6, 0.3); p.look = [track(t, [[4, 0.05], [5.3, -0.25], [5.65, -0.25], [5.9, 0.35, easeOut], [7.4, 0.35], [8, 0.1], [11.4, -0.5], [12.4, -0.5], [13.2, 0.1], [15.2, 0.1], [16, -0.3], [17, 0.1], [19, 0.1], [20, -0.2], [22, 0.1]]), track(t, [[1.6, 0.4], [4, 0.35], [5.3, 0.35], [5.9, 0.0, easeOut], [7.6, 0.0], [8.4, 0.3], [11.4, 0.1], [13.4, 0.3], [15, 0.2], [19.2, 0.25], [20.4, 0.3], [22, 0]]), 0.15 * gate(t, 5.8, 8, 0.3)];
      m.pose(p); if (t > 19.2) { const back = track(t, [[19.2, 0], [20.4, 1]]); P.handles[1].position.set(mix(hp[0] + 0.02, FONTS[1].x, back), mix(hp[1] - 0.11, BAR + 0.285, back), mix(hp[2], FONTS[1].z - 0.012, back)); P.handles[1].rotation.set(0, 0, 0.25 * (1 - back)); m.pose(over(p, { ...grab(m, 'right', [P.handles[1].position.x, P.handles[1].position.y + 0.11, P.handles[1].position.z], { grip: 0.75, palm: [0.3, 0, 1], point: [0.9, 0.25, 0.25] }) }, track(t, [[22.2, 1], [23.2, 0]]))); }
      const N = wet > 0.02 ? 70 : 0; P.drops.count = N; for (let i = 0; i < N; i++) { const T = 0.75, ph = (t / T + i / 70 + 0.37 * Math.sin(i * 12.9)) % 1, age = ((ph + 1) % 1) * T, a = i * 2.399, side = plug > 0.5 ? 1 : 0, v = (side ? 0.5 : 2.55) * (0.85 + 0.15 * Math.sin(i * 5.1)) * (cap > 0.5 ? 0.25 : 1), out = side ? 1.35 : 0.22 + 0.12 * Math.sin(i * 3.7) + (cap > 0.5 ? 0.3 : 0); const y = top[1] + 0.01 + ballistic(age, v); const s = jet > 0.02 && y > BAR ? 0.0058 + 0.0026 * Math.sin(i * 7.7) : 0; M4.compose(tmp.set(top[0] + Math.cos(a) * out * age, y, top[2] + Math.sin(a) * out * age), tq.identity(), new THREE.Vector3(s, s * 1.5, s)); P.drops.setMatrixAt(i, M4); } P.drops.instanceMatrix.needsUpdate = true;
      const core = jet * (1 - plug) * (1 - cap); P.stream.visible = core > 0.05; if (core > 0.05) { P.stream.position.set(top[0], top[1], top[2]); P.stream.scale.set(1.8, -(0.24 + 0.03 * Math.sin(t * 31)) * core, 1.8); }
      if (t > 5.65 && t < 5.8) bus.emit('noise', { x: top[0], y: top[1], z: top[2], loud: 0.5 });
    };
    /** Lesson three: a perfect pint. She shows it to the whole room, and then he comes and drinks it. */
    const perfect = (t: number) => {
      const place = track(t, [[0.8, 0], [1.6, 1]]), pullK = track(t, [[2.2, 0], [2.6, 1, easeOut], [6.6, 1], [6.8, 0]]), fill = track(t, [[2.7, 0], [6.7, 1, (q) => q]]), sh = under(m, 0.2), show: V3 = [MEL + 0.12, H(1.66), AISLE + 0.34], up = track(t, [[8.6, 0], [9.6, 1]]), drain = track(t, [[17.2, 0], [19.6, 1]]);
      let g: V3 = [0, 1, 2].map((i) => mix(mix(sh[i]!, FG[i]!, place), show[i]!, up)) as V3; g[1] += 0.02 * Math.sin(t * 8) * gate(t, 10, 13.6, 0.4); const gone = track(t, [[14.6, 0], [15.4, 1]]);
      if (gone > 0) { const s: V3 = [MEL + 0.05, H(1.36), AISLE + 0.36]; g = [mix(g[0], s[0], gone), mix(g[1], s[1], gone), mix(g[2], s[2], gone)]; }
      const own = track(t, [[16.2, 0], [17.0, 1], [19.7, 1], [20.4, 0]]); if (own > 0) { const mo = m.mouth(new THREE.Vector3()), a = 0.3 + 1.05 * drain; g = [mix(g[0], mo.x, own), mix(g[1], mo.y - 0.147 * Math.cos(a), own), mix(g[2], mo.z + 0.02 + 0.147 * Math.sin(a), own)]; put(foamGlass.mesh, g, [0, mix(1, Math.cos(a), own), -Math.sin(a) * own]); } else if (t > 0.9) put(foamGlass.mesh, g);
      foamGlass.level(fill * (1 - drain)); handle(1, pullK); stream(1, t > 2.65 && t < 6.75, 0.02 + 0.11 * fill); if (t > 22.6) foamGlass.mesh.visible = false;
      let p = atTap(t, gate(t, 1.5, 7.4, 0.5), pullK); p = over(p, grab(m, 'left', [g[0], g[1] + 0.06, g[2]]), track(t, [[0.2, 0], [0.8, 1], [22.4, 1], [23.2, 0]]));
      const joy = gate(t, 9.6, 13.8, 0.4); p = over(p, { rightHand: [-0.30, 1.52 + 0.06 * Math.sin(t * 8), 0.16], rightPoint: [-0.1, 1, 0.1], rightPalm: [0, 0, 1], rightGrip: 0.95, rightElbow: [-1, -0.6, 0] }, joy);
      p.hips = [0, HIP + 0.02 * Math.abs(Math.sin(t * 8)) * joy, 0]; p.look = [track(t, [[1, 0.05], [7.4, 0.05], [8, 0.2], [9.6, 0.15], [10.6, -0.7], [12, -0.7], [12.8, 0.2], [14.4, 0.2], [15.0, -0.8], [15.8, 0.5], [16.4, 0.08], [21, 0.08]]), track(t, [[1, 0.45], [6.8, 0.42], [7.6, 0.45], [8.4, 0.45], [9.6, -0.05], [14, 0], [16.2, 0.05], [17.4, -0.18], [19.6, -0.35], [20.4, 0.05], [21.6, 0.3]]), 0]; p.jaw = 0.12 * joy + 0.12 * gate(t, 20.4, 21.4, 0.3); p.shrug = 0.5 * gate(t, 20.4, 21.6, 0.3); p.bend = 0.10 - 0.10 * own; m.pose(p);
    };

    /** The tower's last glass. */
    const topple: Gag = {
      id: 'mel-tower', duration: 17, side: -1, cues: ['miss', 'twenty'], uses: ['mel', 'tower', 'bartender'], ready: () => mel.tower >= 8,
      play(t) {
        const n = mel.tower, F0 = 8.6, wob = track(t, [[3.4, 0], [4.0, 0.16], [4.7, -0.14], [5.4, 0.20], [6.2, -0.20], [6.9, 0.06], [7.6, 0.02], [8.2, 0.10], [F0, 0.32, easeIn]]);
        const s = slot(n, 0).at, k = track(t, [[0.9, 0], [2.6, 1]]), chest: V3 = [MEL + 0.05, H(1.25), AISLE + 0.34], fall = t - F0; let p = inAisle(m, t, x0, HIP, idle(), 0);
        if (t < 3.2) { const at: V3 = [mix(chest[0], s[0], k), mix(chest[1], s[1], k) + 0.06 * Math.sin(Math.PI * k), mix(chest[2], s[2], k)]; put(one, at); p = over(p, grab(m, 'left', [at[0], at[1] + 0.05, at[2]]), 1); stack(n); } else { one.visible = false; if (fall < 0) stack(n + 1, wob); }
        // both hands follow it, never quite touching
        const mid = slot(Math.min(n, 7), wob).at, hug = gate(t, 3.6, 8.9, 0.3); p = over(p, { ...grab(m, 'left', [mid[0] + 0.10, mid[1] + 0.04, mid[2]], { grip: 0.1, palm: [-1, 0, 0], depth: 0.02 }), ...grab(m, 'right', [mid[0] - 0.10, mid[1] - 0.02, mid[2]], { grip: 0.1, palm: [1, 0, 0], depth: 0.02 }) }, hug);
        const relief = gate(t, 6.9, 8.3, 0.3); p.look = [track(t, [[1, 0.2], [2.6, 0.28], [6.9, 0.28], [7.3, -0.6], [8.5, -0.6], [8.75, 0.4, easeOut], [10.6, 0.5], [11.4, -0.7], [12.6, -0.7], [13.2, 0]]), track(t, [[1, 0.3], [2.6, -0.15], [7, -0.1], [7.4, 0], [8.8, 0.1], [9.6, 0.5], [11.4, 0.1], [13.4, 0.2]]), 0]; p.shrug = 0.5 * hug * (1 - relief) + 0.8 * gate(t, 8.75, 11, 0.12); p.twist = 0.18 * gate(t, 1.6, 8.8, 0.6);
        if (relief > 0) p = over(p, { rightHand: [-0.30, 1.40, 0.28], rightPoint: [-0.2, 0.9, 0.4], rightPalm: [0, 0, 1], rightGrip: 0.1 }, relief); // see? nothing to it
        const sink = track(t, [[12.8, 0], [15.4, 1], [15.8, 1], [17, 0]]); p = blend(p, { ...p, hips: [0, 0.42, -0.10], lean: 0.1, bend: 0.2, look: [0, -0.1, 0], leftHand: [0.2, 0.75, 0.3], rightHand: [-0.2, 0.75, 0.3] }, sink); m.pose(p);
        if (fall >= 0) { // over the end of the counter, one after another
          let left = 0; for (let i = 0; i <= n; i++) { const a = slot(i, 0.32), h = i / Math.max(1, n), vx = 0.55 + 1.15 * h, f = Math.max(0, fall - 0.10 * (1 - h)), y = a.at[1] + ballistic(f, 0.35 * h), out = a.at[0] + vx * f; const land = out < -0.60 ? BAR : FLOOR; const yy = Math.max(land + 0.02, y); if (fall < 1.2) { M4.compose(tmp.set(out, yy, a.at[2] + 0.2 * Math.sin(i * 3) * f), tq.setFromEuler(new THREE.Euler(f * (3 + i), 0, -f * (5 + 4 * h))), ONE); tower.setMatrixAt(left++, M4); } } tower.count = left; tower.instanceMatrix.needsUpdate = true;
          if (fall > 0.40 && fall < 0.46) bus.emit('noise', { x: -0.4, y: FLOOR, z: -2.9, loud: 1 });
        }
        // the barman does not even turn round at first
        const b = resting(now), turn = track(t, [[9.1, 0], [9.5, 1, easeOut], [12.6, 1], [13.4, 0]]), slow = gate(t, 11.0, 13.0, 0.4); bar.root.position.x = HOME; bar.root.rotation.y = 0.35 * turn; bar.pose(blend(b, { ...b, look: [0.85, 0.05 + 0.25 * slow, 0.05], shrug: 0.6 * gate(t, 9.1, 9.8, 0.1), rightHand: [-0.06, 1.60, 0.17], rightPoint: [0.8, 0.5, 0.1], rightPalm: [0, 0.1, -1], rightGrip: 0.15, rightElbow: [-1, -0.5, 0.2] }, 0)); bar.pose(blend(b, { ...b, look: [0.85, 0.05 + 0.3 * slow, 0.05], shrug: 0.6 * gate(t, 9.1, 9.8, 0.1) }, turn));
      },
      reset() { one.visible = false; mel.tower = 0; stack(0); bar.root.rotation.y = 0; },
    };

    /** The towel goes over the shoulder. Not over his. */
    const toss: Gag = {
      id: 'towel', duration: 14.5, side: -1, cues: ['miss'], uses: ['bartender', 'mel'],
      play(t) {
        const T0 = 2.35, T1 = 3.05, x = X([0, HOME]); let p = inAisle(bar, t, x, 0.965, lean({ bend: 0.1 }), 0); towelHeld = true;
        const sh = bar.world('shoulder01_L', new THREE.Vector3()), wind = track(t, [[0.4, 0], [1.0, 1], [1.7, 1], [2.05, 1.15], [T0 + 0.12, 2, easeIn], [3.2, 2], [4, 3]]);
        const pathH: V3[] = [[0.20, 1.12, 0.42], [-0.06, 1.18, 0.40], [0.26, 1.55, 0.12], [0.33, 1.12, 0.44]], i0 = Math.min(2, Math.floor(wind)), hp: V3 = [0, 1, 2].map((q) => mix(pathH[i0]![q]!, pathH[i0 + 1]![q]!, wind - i0)) as V3;
        p = over(p, { rightHand: [Math.min(hp[0], 0.18), hp[1], hp[2]], rightPoint: [0.5, 0.3, 0.7], rightPalm: [0.6, -0.4, 0.2], rightGrip: 0.7, rightElbow: [-0.6, -0.6, 0.5] }, gate(t, 0.3, 4.0, 0.4));
        p.look = [track(t, [[1, 0], [2.3, 0], [4.6, 0.0], [9.4, 0], [9.9, 0.75], [12.2, 0.75], [12.8, 0]]), track(t, [[0.4, 0.2], [1, 0.45], [2, 0.42], [2.6, 0.1], [4.4, 0.1], [5, 0.35], [9.4, 0.35], [9.9, 0.05], [12.4, 0.1]]), 0.14 * gate(t, 10.4, 12.0, 0.3)]; p.twist = 0.18 * gate(t, 2.1, 3.4, 0.3);
        // pats a shoulder that has nothing on it
        p = over(p, { rightHand: bar.local(sh.x, sh.y + 0.05, sh.z + 0.05).map((v, i) => (i === 0 ? v - 0.12 : v)) as V3, rightPoint: [1, 0.1, -0.1], rightPalm: [0, -1, 0], rightGrip: 0.2, rightElbow: [-0.5, -0.6, 0.6] }, gate(t, 7.6, 9.6, 0.5)); bar.pose(p);
        // Mel, who was only drying a glass
        let q = polishing(m, clamp01((t + 1.2) / 4.2) * 4.0 + 0.0, MEL, 12.5, inAisle(m, t, x0, HIP, idle(), 0), one, 0.26, 0.045); const hit = gate(t, T1, T1 + 0.5, 0.12), free = track(t, [[10.4, 0], [11.4, 1]]); q.look = [0.05 + 0.10 * Math.sin(t * 1.4) * gate(t, 4.4, 9), 0.36 - 0.36 * gate(t, 3.2, 5.0, 0.2) - 0.1 * hit, 0.10 * Math.sin(t * 1.1) * gate(t, 5, 9)]; q.shrug = 0.7 * hit;
        const wob = Math.sin(t * 9) * gate(t, 5.2, 9.8, 0.4); one.visible = true; q.rightHand = [q.rightHand![0] + 0.0, q.rightHand![1] + 0.03 * wob, q.rightHand![2]];
        const off = gate(t, 10.2, 12.2, 0.5); q = over(q, { rightHand: [-0.10, mix(1.52, 1.20, free), 0.18 + 0.2 * free], rightPoint: [0.6, 0.6, 0.2], rightPalm: [0.4, 0, -0.9], rightGrip: 0.6, rightElbow: [-1, -0.3, 0.2] }, off); { const l = q.look!; q.look = [mix(l[0], -0.85, gate(t, 11.0, 13.4, 0.5)), l[1], l[2] ?? 0]; } m.pose(q);
        const hand = bar.world('finger3-2_R', new THREE.Vector3()), head = m.world('head', new THREE.Vector3()).add(tmp.set(0, 0.062, 0.018)); towel.mesh.visible = true;
        if (t < T0) { const pick = track(t, [[0.5, 0], [1.0, 1]]); towel.mesh.position.set(mix(sh.x - 0.02, hand.x, pick), mix(sh.y + 0.045, hand.y - 0.01, pick), mix(sh.z, hand.z, pick)); towel.mesh.quaternion.identity(); towel.shape(clothMix(clothHung(0.15, 0.52, 0.052, 0.52), clothHung(0.09, 0.42, 0.012, 0.65), pick)); hand0.copy(hand); }
        else if (t < T1) { const u = (t - T0) / (T1 - T0), T = T1 - T0, v = (head.y - hand0.y) / T + 0.5 * 9.81 * T; towel.mesh.position.set(mix(hand0.x, head.x, u), hand0.y + ballistic(u * T, v), mix(hand0.z, head.z, u)); towel.mesh.rotation.set(u * 2, u * 3, -u * 6.28); towel.shape(clothMix(clothHung(0.09, 0.42, 0.012, 0.65), clothOnHead(0.108), u * u)); }
        else if (t < 10.7) { towel.mesh.position.copy(head); towel.mesh.quaternion.copy(m.root.quaternion); towel.mesh.rotateZ(-(q.look![2] ?? 0)); towel.shape(clothOnHead(0.108 + 0.003 * Math.sin(t * 5))); }
        else { const h2 = m.world('finger3-2_R', new THREE.Vector3()), k = track(t, [[10.7, 0], [11.3, 1]]); towel.mesh.position.lerpVectors(head, h2, k); towel.mesh.quaternion.identity(); towel.shape(clothMix(clothOnHead(0.108), clothHung(0.09, 0.42, 0.012, 0.6), k)); if (t > 12.6) { const r = track(t, [[12.6, 0], [13.3, 1]]); const u = clamp01((t - 12.6) / 0.6); towel.mesh.position.set(mix(h2.x, sh.x - 0.02, u), mix(h2.y, sh.y + 0.045, u) + 0.55 * Math.sin(Math.PI * u), mix(h2.z, sh.z, u)); towel.shape(clothMix(clothHung(0.09, 0.42, 0.012, 0.6), clothHung(0.15, 0.52, 0.052, 0.52), r)); } }
      },
      reset() { towelHeld = false; towel.shape(clothHung(0.15, 0.52, 0.052, 0.52)); one.visible = false; bar.root.rotation.y = 0; },
    };

    /** The picture is only there while she holds the set. */
    const aerial: Gag = {
      id: 'mel-tv', duration: 27, side: -1, uses: ['mel', 'tv'], cues: ['miss'],
      play(t) {
        const spot = { x: -0.60, z: -3.60 }, go = track(t, [[2.2, 0], [3.6, 1], [23.6, 1], [25.2, 0]]), v = Math.abs(track(t + 0.05, [[2.2, 0], [3.6, 1], [23.6, 1], [25.2, 0]]) - go) / 0.05, k = smooth(v * 1.6), turn = track(t, [[2.0, 0], [2.8, 1], [24.0, 1], [25.0, 0]]);
        m.root.position.set(mix(MEL, spot.x, go), FLOOR, mix(AISLE, spot.z, go)); m.root.rotation.y = 1.95 * turn - (t > 23.6 ? 3.4 * gate(t, 23.8, 25.0, 0.5) : 0);
        let p = blend(idle(), walk(go * 0.9, k, HIP), k);
        // touch: picture. let go: snow. touch: picture. She sees how the evening will go.
        const touch = Math.max(gate(t, 4.6, 5.3, 0.12), gate(t, 6.8, 9.2, 0.25), gate(t, 10.6, 21.4, 0.3)), slap = gate(t, 4.3, 5.3, 0.25), side: V3 = [-0.475, H(1.93), -4.00], away: V3 = [-0.52, H(1.62), -3.90];
        const hp: V3 = [0, 1, 2].map((i) => mix(away[i]!, side[i]!, Math.max(touch, slap * 0.8))) as V3; p = over(p, { leftHand: m.wristFor(L(m, hp), [0.25, 0.85, 0.3], [0.6, 0, 0.7], 0.015), leftPoint: [0.25, 0.85, 0.3], leftPalm: [0.6, 0, 0.7], leftGrip: 0.15, leftElbow: [0.8, -0.8, -0.1] }, gate(t, 3.6, 22.2, 0.6));
        // arm goes to sleep, she changes feet, she rests her head on it
        const long = gate(t, 11.5, 21.2, 1), dr = Math.sin((t - 11) * 1.1); p.tip = 0.05 * long * dr; p.sway = -0.05 * long * dr; p.shrug = 0.3 * gate(t, 9.0, 10.2, 0.3) + 0.5 * gate(t, 15.0, 16.4, 0.4);
        p.look = [track(t, [[0.4, 0], [1.0, 0.55], [2.4, 0.4], [3.6, 0.15], [5.2, 0.15], [5.7, -0.75], [6.3, 0.15], [8.0, 0.15], [8.5, -0.8], [9.4, 0.2], [10.8, 0.2], [11.8, -0.9], [14.6, -0.9], [15.4, 0.1], [17.0, 0.1], [17.6, -0.9], [20.6, -0.9], [21.0, 0.2], [22.6, 0.2], [23.4, -0.2]]), track(t, [[0.4, 0.1], [1.0, -0.2], [3.6, -0.25], [5.7, 0.05], [6.3, -0.2], [8.5, 0.05], [9.3, -0.2], [11.8, 0.1], [15, -0.15], [17, 0.35], [20.6, 0.2], [21.0, -0.3], [22.6, -0.2], [23.4, 0.3]]), 0.22 * gate(t, 17.4, 20.8, 0.6)]; m.pose(p);
        // the last straw: she lets go for good, and the picture stays. It is somebody's fireplace.
        const want = t < 0.9 ? null : t < 4.55 ? 'snow' : t < 5.3 ? 'match' : t < 6.85 ? 'snow' : t < 9.15 ? 'match' : t < 10.65 ? 'snow' : t < 21.0 ? 'match' : t < 21.35 ? 'snow' : 'fire'; if (want && tv.channel() !== want) tv.show(want, 30);
      },
      reset() { m.root.rotation.y = 0; m.root.position.set(MEL, FLOOR, AISLE); tv.show('fire', 9); },
    };

    const shift = new Shift('mel', [drying, flick, peek, tvLook, crouch], shared, rndM, [1.2, 4.0]); shift.rest = 4; let age = 0;
    stack(mel.tower);
    return {
      shift, gags: [pull, topple, toss, aerial],
      update(dt) { age += dt; if (shift.update(dt)) { if (!shift.job) { let p = inAisle(m, 0, x0, HIP, idle(), 0); if (age < 2.2) p = blend({ ...p, hips: [0, 0.42, -0.1], lean: 0.3, bend: 0.4, leftHand: [0.2, 0.6, 0.3], rightHand: [-0.2, 0.6, 0.3] }, p, smooth((age - 0.6) / 1.5)); m.pose(react ? reactMel(p) : p); } } },
    };
  }
  const reactMel = (p: ActorPose): ActorPose => { const t = react!.t - 0.2, k = gate(t, 0, 2.6, 0.3); if (k <= 0) return p; if (react!.kind === 'miss') return blend(p, { ...p, leftHand: [0.07, 1.42, 0.17], rightHand: [-0.07, 1.42, 0.17], leftPoint: [-0.2, 1, 0], rightPoint: [0.2, 1, 0], leftPalm: [0, 0, -1], rightPalm: [0, 0, -1], leftGrip: 0.1, rightGrip: 0.1, look: [0.05, 0.1, 0], shrug: 0.4 }, k); const y = 1.62 + 0.05 * Math.sin(t * 12); return blend(p, { ...p, hips: [0, 0.90 + 0.05 * Math.abs(Math.sin(t * 7)), 0], leftHand: [0.28, y, 0.1], rightHand: [-0.28, y, 0.1], leftPoint: [0.1, 1, 0], rightPoint: [-0.1, 1, 0], leftPalm: [0, 0, 1], rightPalm: [0, 0, 1], leftGrip: 0.9, rightGrip: 0.9, look: [0.05, -0.05, 0], jaw: 0.14 }, k); };

  // ------------------------------------------------ who hears what
  bus.on('noise', (e) => { if (e.loud > 0.4 && !react) startled = 0; }); let startled = -1;
  bus.on('order', (e) => { orders.push(e); }); const orders: { who: string; x: number }[] = [];
  root.userData['shifts'] = { bar: shiftBar, guest: shiftGuest, get mel() { return shiftMel; } };

  shared.counter = { put(l) { waiting = level = l; }, pour() { if (waiting !== null && waiting < 0.9) shiftBar.ask('pour'); }, take() { waiting = null; }, get full() { return waiting === 1 && busy.by('pint-guest') === undefined; } };
  return {
    gags: guest.absent ? [cocktail, mouse] : [cocktail, peanuts, bell, mouse], hire,
    cue(kind) { react = { kind, t: 0 }; },
    resetCustomer() { glassHeld = false; }, resetBartender() { bar.root.position.set(HOME, FLOOR, AISLE); bar.root.rotation.y = 0; },
    update(dt, t, aiming) {
      now = t; calm += ((aiming ? 1 : 0) - calm) * Math.min(1, dt * 1.5); const slow = dt * (1 - 0.35 * calm);
      if (react && (react.t += dt) > 4.5) { react = null; glassHeld = false; } if (startled >= 0 && (startled += dt) > 1.8) startled = -1;
      if (thirsty >= 0) { thirsty += dt; if (thirsty > 2) { shiftBar.ask('pour'); if (busy.by('pint-guest') === 'shift:bartender') thirsty = -1; } }
      if (shiftBar.update(slow) && !shiftBar.job) { const p = reactBar(resting(now)); if (startled >= 0) { const k = gate(startled, 0.1, 1.7, 0.2); p.look = [mix(p.look![0], 0.8, k), 0.05, 0]; p.shrug = 0.4 * k; } bar.root.position.set(HOME, FLOOR, AISLE); bar.root.rotation.y = 0; bar.pose(p); }
      if (guest.absent) guestDone(); else if (shiftGuest.update(slow)) { if (!shiftGuest.job) { glassHeld = false; guest.pose(reactGuest(seated(now))); guestDone(); } }
      else if (busy.by('customer') !== 'shift:bartender' && !busy.by('customer')?.startsWith('gag:')) guestDone();
      melUpdate(slow); towelOnShoulder();
      if (shiftMel && orders.length && !shiftBar.job) { const o = orders.shift()!; bus.emit('served', o); }
    },
  };
}
