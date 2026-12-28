/** The cat's own day on the counter: strolls, sits and washes, watches the garden, sleeps in a loaf. And the sparrows he watches. */
import * as THREE from 'three';
import type { AmbientCube, Kit } from './kit.ts';
import { ballistic, clamp01, easeIn, easeOut, mix, smooth, track, type Busy, type Gag } from './gags.ts';
import { during, seeded, wander } from './life.ts';
import { Parts } from './bar.props.ts';

const PI = Math.PI;
export interface CatShape { x: number; y: number; z: number; yaw: number; /** Walking: cycles done, and how much. */ ph?: number; go?: number; sit?: number; loaf?: number; crouch?: number; headYaw?: number; headPitch?: number; tilt?: number; /** Right paw up to the mouth. */ wash?: number; rear?: number; tail?: number; roll?: number; pitch?: number }

/** Every joint from a few numbers. */
export class CatRig {
  readonly bone: Record<string, THREE.Object3D> = {}; private home: Record<string, THREE.Vector3> = {};
  constructor(readonly root: THREE.Object3D) { root.traverse((o) => { if ((o as THREE.Bone).isBone) { this.bone[o.name] = o; this.home[o.name] = o.position.clone(); } }); }
  pose(c: CatShape, t: number): void {
    const { sit = 0, loaf = 0, go = 0, ph = 0, crouch = 0, wash = 0, rear = 0, tail = 0.2 } = c, B = (n: string, x: number, y = 0, z = 0) => this.bone[n]?.rotation.set(x, y, z), br = 0.012 * Math.sin(t * 2.6);
    this.root.position.set(c.x, c.y, c.z); this.root.rotation.set(c.pitch ?? 0, c.yaw, c.roll ?? 0, 'YXZ');
    const up = 0.62 * sit + 0.95 * rear, low = 0.128 * sit + 0.155 * loaf + 0.045 * crouch + 0.02 * rear; this.bone['hips']!.position.copy(this.home['hips']!); this.bone['hips']!.position.y -= low; this.bone['hips']!.position.z += 0.045 * sit;
    const leg = (o: number) => { const a = (ph + o) * PI * 2; return [-Math.sin(a) * 0.45 * go, Math.max(0, Math.cos(a)) * 0.6 * go] as const; }, [al, fl] = leg(0), [ar, fr] = leg(0.5), [tl, sl] = leg(0.55), [tr, sr] = leg(0.05), s = Math.sin(ph * PI * 2) * go;
    B('hips', -up + 0.06 * crouch, 0.07 * s, 0.03 * s); B('spine', br + 0.10 * sit + 0.12 * loaf, -0.09 * s); B('chest', -br + 0.08 * sit + 0.05 * crouch, -0.04 * s);
    const hp = c.headPitch ?? 0.1, hy = c.headYaw ?? 0, lift = 0.40 * sit + 0.55 * rear - 0.10 * loaf; B('neck', lift * 0.55 + hp * 0.45 + 0.30 * wash - 0.2 * go * 0.3, hy * 0.4); B('head', lift * 0.45 + hp * 0.55 + 0.25 * wash, hy * 0.6, c.tilt ?? 0);
    const arm = up - 0.20 * sit + crouch * 0.25 + loaf * 1.15; B('armL', arm + al - 1.2 * rear, 0, 0); B('foreL', fl - 2.15 * loaf - 0.45 * crouch + 0.2 * rear); B('pawL', -fl * 0.4 + 1.0 * loaf + 0.2 * crouch);
    B('armR', arm + ar - 1.30 * wash - 1.2 * rear, 0, 0.10 * wash); B('foreR', fr - 2.15 * loaf - 0.45 * crouch - 1.15 * wash + 0.2 * rear); B('pawR', -fr * 0.4 + 1.0 * loaf + 0.2 * crouch + 1.0 * wash);
    const th = -0.72 * sit - 1.15 * loaf - 0.80 * crouch + 0.95 * rear * 0.6, sh = 1.75 * sit + 2.2 * loaf + 1.65 * crouch; for (const [n, a, b] of [['L', tl, sl], ['R', tr, sr]] as const) { B(`thigh${n}`, th + a); B(`shin${n}`, sh * 0.72 + b); }
    ['tail1', 'tail2', 'tail3', 'tail4'].forEach((n, i) => B(n, 0.10 * Math.sin(t * 0.9 - i * 0.7) + (i ? 0.10 : 0.55) * sit + (i ? 0.15 : 1.25) * loaf - (i === 0 ? 0.2 * crouch : 0), (0.14 + 0.35 * tail) * Math.sin(t * (1.1 + 2.4 * tail) - i * 0.9) + 0.35 * (sit + loaf) * (i ? 1 : 0.4)));
  }
}
export const blendCat = (a: CatShape, b: CatShape, k: number): CatShape => { const o: Record<string, number> = {}; for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = (a as unknown as Record<string, number>)[n], y = (b as unknown as Record<string, number>)[n]; o[n] = mix(x ?? (n === 'headPitch' ? 0.1 : n === 'tail' ? 0.2 : 0), y ?? (n === 'headPitch' ? 0.1 : n === 'tail' ? 0.2 : 0), k); } return o as unknown as CatShape; };

/** A sparrow. */
export class Sparrow {
  readonly root = Object.assign(new THREE.Group(), { name: 'sparrow' }); private head: THREE.Mesh; private wings: THREE.Mesh[];
  constructor(kit: Kit, parent: THREE.Object3D, cube: AmbientCube, geo: SparrowParts) {
    const body = new THREE.Mesh(geo.body, geo.mat); this.head = new THREE.Mesh(geo.head, geo.mat); this.head.position.set(0, 0.052, 0.026); this.wings = [1, -1].map((s) => { const w = new THREE.Mesh(geo.wing, geo.mat); w.position.set(s * 0.018, 0.044, 0.004); w.scale.x = s; return w; }); this.root.add(body, this.head, ...this.wings); kit.ambient(this.root, cube, 0.2); this.root.scale.setScalar(1.3); this.root.visible = false; parent.add(this.root);
  }
  /** fly 0..1 = wings open and beating. */
  pose(x: number, y: number, z: number, yaw: number, t: number, o: { fly?: number; look?: number; nod?: number; tilt?: number; pitch?: number } = {}): void {
    const f = o.fly ?? 0; this.root.visible = true; this.root.position.set(x, y, z); this.root.rotation.set((o.pitch ?? 0) - 0.25 * f, yaw, 0, 'YXZ'); this.head.rotation.set(o.nod ?? 0, o.look ?? 0, o.tilt ?? 0, 'YXZ');
    const b = Math.sin(t * 62); this.wings.forEach((w, i) => { const s = i ? -1 : 1; w.rotation.set(0.15 * (1 - f), s * (f * 1.35 - 0.05), s * (0.15 + f * (0.15 + 0.95 * b) - (1 - f) * 1.35), 'ZYX'); });
  }
}
export interface SparrowParts { body: THREE.BufferGeometry; head: THREE.BufferGeometry; wing: THREE.BufferGeometry; mat: THREE.Material }
export function sparrowParts(kit: Kit): SparrowParts {
  type C = [number, number, number, number]; const brown: C = [0.20, 0.105, 0.05, 1], grey: C = [0.42, 0.37, 0.31, 1], dark: C = [0.035, 0.022, 0.016, 1], ball = (p: Parts, r: [number, number, number], a: [number, number, number], c: C, rx = 0) => p.add(new THREE.SphereGeometry(1, 14, 10), c, new THREE.Matrix4().makeTranslation(...a).multiply(new THREE.Matrix4().makeRotationX(rx)).scale(new THREE.Vector3(...r)));
  const b = new Parts(); ball(b, [0.023, 0.024, 0.038], [0, 0.034, 0], grey, -0.45); ball(b, [0.021, 0.018, 0.036], [0, 0.043, -0.006], brown, -0.45); ball(b, [0.010, 0.003, 0.030], [0, 0.026, -0.052], dark, -0.15); for (const s of [-1, 1]) b.tube([[s * 0.008, 0.016, 0.004], [s * 0.009, 0.007, 0.001], [s * 0.009, 0.001, 0.006]], 0.0014, [0.35, 0.18, 0.12, 1], 5);
  const h = new Parts(); ball(h, [0.0155, 0.0145, 0.016], [0, 0.004, 0], grey); ball(h, [0.0150, 0.0095, 0.0155], [0, 0.0105, -0.001], brown); ball(h, [0.0065, 0.0060, 0.006], [0, -0.002, 0.0115], dark); h.add(new THREE.ConeGeometry(0.0042, 0.012, 8), dark, new THREE.Matrix4().makeTranslation(0, 0.003, 0.0205).multiply(new THREE.Matrix4().makeRotationX(PI / 2))); for (const s of [-1, 1]) ball(h, [0.0022, 0.0026, 0.0026], [s * 0.0125, 0.0065, 0.0085], [0.004, 0.004, 0.004, 1]);
  const w = new Parts(); ball(w, [0.034, 0.0032, 0.019], [0.033, 0, -0.003], brown); ball(w, [0.026, 0.0022, 0.014], [0.052, -0.0008, -0.013], dark); ball(w, [0.012, 0.0036, 0.005], [0.026, 0.0005, 0.007], [0.62, 0.55, 0.45, 1]);
  return { body: kit.keep(b.geometry()), head: kit.keep(h.geometry()), wing: kit.keep(w.geometry()), mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }) };
}

export interface CatLife { gags: Gag[]; update(dt: number, t: number, calm: boolean): void; /** True while he is somewhere else than by the mug. */ away(): boolean; flinch(): void; show(on: boolean): void; head(): THREE.Vector3 }

/** The cat's life. `home` = where he stands beside the mug; standing there he is posed by the room. */
export function catLife(kit: Kit, root: THREE.Object3D, model: THREE.Object3D, busy: Busy, at: { home: THREE.Vector3; yaw: number; top: number }, outdoor: AmbientCube): CatLife {
  model.name = 'kitchen-cat'; const rig = new CatRig(model), rnd = seeded(23), geo = sparrowParts(kit), birds = [0, 1].map(() => new Sparrow(kit, root, outdoor, geo)); const SILL = { y: at.top + 0.20, z: -3.035 };
  const HOME: CatShape = { x: at.home.x, y: at.top, z: at.home.z, yaw: at.yaw }, WIN: CatShape = { x: -1.36, y: at.top, z: -2.62, yaw: PI - 0.12, sit: 1 };
  let now = 0, act: { dur: number; play(u: number): CatShape } | null = null, u = 0, rest = 4, last = '', on = true, jump = -9;
  /** Walks a line at cat pace: turn, go, turn. */
  const go = (a: CatShape, b: CatShape, q: number): CatShape => { const L = Math.hypot(b.x - a.x, b.z - a.z), dir = Math.atan2(b.x - a.x, b.z - a.z), near = (x: number, y: number) => x + ((((y - x) % (2 * PI)) + 3 * PI) % (2 * PI)) - PI, k = smooth((q - 0.18) / 0.64), y1 = near(a.yaw, dir), y2 = near(y1, b.yaw), yaw = mix(mix(a.yaw, y1, smooth(q / 0.24)), y2, smooth((q - 0.76) / 0.24)); const sp = during(q, 0.02, 0.98, 0.14); return { x: mix(a.x, b.x, k), y: at.top, z: mix(a.z, b.z, k), yaw, ph: (L * k + 0.12 * Math.abs(yaw - a.yaw)) / 0.30, go: sp, tail: 0.3, headPitch: 0.05 }; };
  const walkTime = (a: CatShape, b: CatShape) => 1.6 + Math.hypot(b.x - a.x, b.z - a.z) / 0.30;
  /** Goes to a place, is something there for a while, comes back. */
  const trip = (there: CatShape, stay: number, be: (v: number) => CatShape): { dur: number; play(u: number): CatShape } => { const flat: CatShape = { ...there, sit: 0, loaf: 0 }, w1 = walkTime(HOME, there), w2 = walkTime(there, HOME); return { dur: w1 + stay + w2, play(q) { if (q < w1) return go(HOME, flat, q / w1); q -= w1; if (q < stay) return blendCat(flat, be(q), during(q, 0, stay, 0.9)); return go(flat, HOME, (q - stay) / w2); } }; };
  const garden = () => trip(WIN, 16, (v) => ({ ...WIN, headYaw: 0.55 * wander(now, 3, 0.22), headPitch: -0.08 + 0.10 * wander(now, 5, 0.2), tail: 0.35 + 0.5 * during(v, 6, 12, 1), tilt: 0.10 * wander(now, 6, 0.2) }));
  const wash = () => { const S: CatShape = { x: -1.78, y: at.top, z: -2.52, yaw: 0.55 }; return trip(S, 14, (v) => { const k = during(v, 1.2, 12.6, 0.6), pause = during(v, 6.0, 8.0, 0.3), l = Math.sin(v * 7.2); return { ...S, sit: 1, wash: k * (1 - pause) * (0.92 + 0.08 * l), headPitch: 0.10 + (0.16 + 0.10 * l) * k * (1 - pause) - 0.05 * pause, headYaw: -0.22 * k * (1 - pause) + 0.30 * pause, tilt: 0.12 * k * (1 - pause) * Math.sin(v * 1.3), tail: 0.05 }; }); };
  const loaf = () => { const S: CatShape = { x: -1.14, y: at.top, z: -2.50, yaw: 0.25 }; return trip(S, 24, (v) => { const doze = during(v, 5, 21, 2); return { ...S, loaf: 1, headPitch: 0.12 + 0.30 * doze + 0.03 * Math.sin(now * 1.5), headYaw: 0.35 * wander(now, 8, 0.1) * (1 - doze), tail: 0.02 }; }); };
  const pie = () => { const S: CatShape = { x: -1.06, y: at.top, z: -2.47, yaw: 1.45 }; return trip(S, 7, (v) => ({ ...S, crouch: 0.35, headPitch: 0.30 + 0.12 * Math.sin(v * 6) * during(v, 1, 3, 0.3) - 0.35 * during(v, 3.4, 5.4, 0.4), headYaw: -0.75 * during(v, 3.4, 5.4, 0.4), tail: 0.6 })); };

  // ---- sparrows on the sill: come, hop, peck, go
  const flock = birds.map((b, i) => ({ b, t: 0, wait: 3 + 9 * i, x: 0, gone: 0, seed: i + 1, x1: 0 })), OUT = (i: number, x: number) => new THREE.Vector3(x + (i ? 1.1 : -1.3), SILL.y + 0.75, -3.95), v = new THREE.Vector3();
  let sillBusy = false;
  const land = (f: (typeof flock)[number], i: number, stay: number): void => { // f.t seconds since take-off out there
    const IN = 1.1, from = OUT(i, f.x), q = f.t; const hops = Math.floor(Math.max(0, q - IN) / 1.7), h = clamp01(((q - IN) - hops * 1.7) / 0.16), hx = (n: number) => f.x + 0.10 * Math.sin(n * 2.4 + f.seed * 3) * (n ? 1 : 0), x = mix(hx(Math.max(0, hops - 1)), hx(hops), smooth(h)), y = SILL.y + 0.018 * Math.sin(PI * h) * (hops ? 1 : 0);
    if (q < IN) { const k = easeOut(q / IN); v.lerpVectors(from, new THREE.Vector3(f.x, SILL.y, SILL.z), k); v.y += 0.12 * Math.sin(PI * k); f.b.pose(v.x, v.y, v.z, Math.atan2(f.x - from.x, SILL.z - from.z), now, { fly: 1 - smooth((q - IN + 0.15) / 0.15) }); }
    else if (q < stay) { const p = (now * 0.9 + f.seed * 5) % 4, peck = p < 0.9 ? Math.max(0, Math.sin(p * 21)) : 0; f.b.pose(x, y, SILL.z, 0.6 * Math.sin(hops * 1.9 + f.seed) + (f.seed % 2 ? 0.2 : -0.3), now, { look: 0.8 * Math.sign(Math.sin(now * 1.7 + f.seed * 4)) * smooth(Math.abs(Math.sin(now * 1.7 + f.seed * 4)) * 5 - 1), nod: 0.9 * peck, pitch: 0.45 * peck, tilt: 0.25 * Math.sin(now * 0.8 + f.seed) }); }
    else { const k = easeIn((q - stay) / 1.0), to = OUT(1 - i, f.x); v.lerpVectors(new THREE.Vector3(x, SILL.y, SILL.z), to, k); f.b.pose(v.x, v.y + 0.1 * Math.sin(PI * k), v.z, Math.atan2(to.x - f.x, to.z - SILL.z), now, { fly: 1 }); }
  };
  const birdsLive = (dt: number) => flock.forEach((f, i) => { if (sillBusy) return; if (f.wait > 0) { f.wait -= dt; f.b.root.visible = false; if (f.wait <= 0) { f.t = 0; f.x = -1.72 + 0.62 * rnd() + (i ? 0.16 : 0); f.gone = 8 + 12 * rnd(); } return; } f.t += dt; land(f, i, f.gone); if (f.t > f.gone + 1) { f.wait = 5 + 14 * rnd(); f.b.root.visible = false; } });

  /** The hunter. The glass. The bird. */
  const hunt: Gag = {
    id: 'cat-bird', duration: 21, side: -1, cues: ['miss'], uses: ['cat', 'sill', 'lane'], ready: () => !act,
    play(t) {
      sillBusy = true; for (const f of flock.slice(1)) f.b.root.visible = false; const bird = birds[0]!, BX = -1.36, P: CatShape = { x: -1.36, y: at.top, z: -2.50, yaw: PI, crouch: 0 }, w = walkTime(HOME, P);
      // sparrow: lands behind the glass, pecks, stays. It has seen cats.
      const T = 9.0, inn = 2.6; if (t < inn) bird.root.visible = false; else if (t < inn + 1) { const k = easeOut(t - inn); bird.pose(BX - 1.3 * (1 - k), SILL.y + 0.7 * (1 - k), SILL.z - 0.9 * (1 - k), 1.1, now, { fly: 1 - smooth((t - inn - 0.85) / 0.15) }); }
      else if (t < 19.2) { const flap = during(t, T + 0.02, T + 0.35, 0.08), peck = during(t, 11.6, 13.0, 0.1) * Math.max(0, Math.sin((t - 11.6) * 14)); const yaw = track(t, [[3.6, 0.9], [4.2, -0.5], [6.2, -0.5], [6.4, 0.4], [T + 0.3, 0.4], [T + 0.7, 0], [13.6, 0], [14.0, PI], [19, PI]]); bird.pose(BX, SILL.y + 0.006 * flap, SILL.z, yaw, now, { fly: 0.5 * flap, look: 0.6 * Math.sign(Math.sin(now * 1.9)) * (1 - peck) * (t > 11.4 && t < 13.2 ? 0 : 1), nod: 0.8 * peck - 0.2 * during(t, T + 0.4, 11.4, 0.3), pitch: 0.35 * peck, tilt: 0.45 * during(t, T + 0.8, 11.2, 0.3) }); }
      else { const k = easeIn((t - 19.2) / 1.0); bird.pose(BX + 1.4 * k, SILL.y + 0.8 * k, SILL.z - 0.9 * k, 1.9, now, { fly: 1 }); if (t > 20.3) bird.root.visible = false; }
      // cat
      let c: CatShape; const wig = during(t, 6.2, T - 0.25, 0.4) * Math.sin(t * 19);
      if (t < w) c = go(HOME, P, t / w); else if (t < T) { c = { ...P, crouch: 1.0 * smooth((t - w) / 0.8), headPitch: -0.20, headYaw: 0.03 * wig, tail: 0.7 + 0.3 * wig, z: P.z + 0.03 * smooth((t - 6) / 2), roll: 0.045 * wig, yaw: PI + 0.05 * wig }; }
      else {
        const f = t - T, HIT = 0.26, leap = clamp01(f / HIT), stick = track(t, [[T + HIT, 0], [T + HIT + 0.35, 0.0], [T + 2.1, 1, easeIn]]);
        if (f < HIT) c = { ...P, z: mix(P.z, -2.60, leap), y: at.top + 0.15 * easeOut(leap), rear: leap, headPitch: -0.3, tail: 1, crouch: 0.6 * (1 - leap) };
        else if (t < T + 2.3) c = { ...P, z: -2.60 + 0.03 * stick, y: at.top + 0.15 * (1 - stick), rear: 1 - 0.35 * stick, headPitch: -0.55 + 0.4 * stick, tail: 0.1, pitch: -0.10 * (1 - stick), tilt: 0.25 * (1 - stick) };
        else { // nothing happened. There was a spot on this shoulder
          const S: CatShape = { ...P, z: -2.57, sit: 1 }, a = blendCat({ ...P, z: -2.57, rear: 0.65, headPitch: -0.15 }, S, smooth((t - T - 2.3) / 0.9)), k = during(t, 13.4, 17.2, 0.5), l = Math.sin(t * 8), side = during(t, 12.0, 13.4, 0.4) + during(t, 17.0, 18.2, 0.4); c = { ...a, headYaw: 1.0 * k - 0.95 * side, headPitch: (a.headPitch ?? 0) * (1 - k) + (0.42 + 0.12 * l) * k + 0.06, tilt: -0.25 * k, tail: 0.15 };
          if (t > 18.0) c = go({ ...P, z: -2.57 }, HOME, (t - 18.0) / 3.0); }
      }
      rig.pose(c, now);
    },
    reset() { sillBusy = false; for (const f of flock) { f.wait = 6 + 8 * rnd(); f.b.root.visible = false; } },
  };

  const all = { garden, wash, loaf, pie };
  root.userData['cat'] = { go(n: keyof typeof all, v: number) { busy.claim('life:cat', ['cat']); act = all[n](); u = v; } };
  return {
    gags: [hunt], away: () => !!act, flinch() { jump = now; }, show(v) { on = v; model.visible = v; if (!v) for (const b of birds) b.root.visible = false; },
    head: () => rig.bone['head']!.getWorldPosition(new THREE.Vector3()),
    update(dt, t, calm) {
      now = t; if (!on) return; birdsLive(dt);
      if (act) { u += dt * (calm ? 0.85 : 1); const c = act.play(Math.min(u, act.dur)); const j = t - jump; if (j < 0.6) { c.y += Math.max(0, ballistic(j, 1.0)); c.crouch = 0.5; c.tail = 1; } rig.pose(c, t); if (u >= act.dur) { act = null; busy.release('life:cat'); rest = 4 + 7 * rnd(); } return; }
      if (busy.by('cat') || busy.wanted.has('cat')) { rest = Math.max(rest, 1.5); return; } rest -= dt; if (rest > 0) return;
      const names = (Object.keys(all) as (keyof typeof all)[]).filter((n) => n !== last), n = names[Math.floor(rnd() * names.length)]!; last = n; if (busy.claim('life:cat', ['cat'])) { act = all[n](); u = 0; }
    },
  };
}
