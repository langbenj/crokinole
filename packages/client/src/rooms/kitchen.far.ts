/** The stove side: a pot that will not be told, a kettle, and Grandma who has had enough. Then, once in a long while, a dance. */
import * as THREE from 'three';
import { FLOOR, type AmbientCube, type Kit } from './kit.ts';
import { ballistic, clamp01, mix, smooth, track, type Gag } from './gags.ts';
import type { ActorPose } from './people.ts';
import { during, planWalk, standing, type Face, type Frame, type Person, type Place } from './life.ts';
import { Parts } from './bar.props.ts';
import { Puffs } from './kitchen.props.ts';
import { grab, lerp3, over, type V3 } from './hands.ts';
import { GRAN, PIP } from './kitchen.cook.ts';
import type { Garden } from './kitchen.garden.ts';

const PI = Math.PI, H = (h: number) => FLOOR + h, POT = { x: -1.08, y: H(1.086), z: 2.46 }, SPOUT: V3 = [-0.885, H(1.10), 2.71];
export interface Stove { gags: Gag[]; update(dt: number, t: number): void; show(on: boolean): void }

export function stove(kit: Kit, root: THREE.Object3D, cube: AmbientCube, gran: Person, idle: () => ActorPose, fork: (on: boolean) => void): Stove {
  const steelM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.7 }), lid = new THREE.Mesh(kit.keep(new Parts().lathe([[0.118, -0.008], [0.121, 0], [0.118, 0.004], [0.08, 0.017], [0.02, 0.024], [0, 0.0245]], [0.78, 0.79, 0.80, 1], undefined, 40).lathe([[0.007, 0.022], [0.008, 0.034], [0.018, 0.038], [0.019, 0.046], [0.012, 0.052], [0, 0.053]], [0.03, 0.03, 0.03, 1], undefined, 18).geometry()), steelM); kit.ambient(lid, cube, 1.4); lid.visible = false; root.add(lid);
  const puffs = new Puffs(kit, root, 34, 0xf4f4f0); let now = 0, on = false, fury = 0.35, busy = false;
  const setLid = (up = 0, tilt = 0, dx = 0, dz = 0, spin = 0) => { lid.position.set(POT.x + dx, POT.y + up, POT.z + dz); lid.rotation.set(tilt * Math.sin(now * 3), spin, tilt * Math.cos(now * 3), 'YXZ'); };
  const rattle = (k: number) => { const s = Math.sin(now * 41) * Math.sin(now * 7.3 + 1), hop = Math.max(0, s) * k; setLid(0.012 * hop, 0.05 * hop); };
  const HOME: Place = { x: 1.30, z: 2.02, yaw: -PI / 2 }, AT: Place = { x: -0.60, z: 2.10, yaw: -0.72 }, there = planWalk({ from: HOME, to: AT, via: [[0.85, 1.62], [0.1, 1.62]], speed: 0.95 }), back = planWalk({ from: AT, to: HOME, via: [[0.1, 1.62], [0.85, 1.62]], speed: 0.8 });

  /** Lid. Look. Lid. Finger. Lid. Hand. ... Lid. */
  const pot: Gag = {
    id: 'pot-lid', duration: 27, side: 1, cues: ['miss', 'twenty'], uses: ['grandma', 'pot'],
    play(t) {
      busy = true; const a = gran.actor, W = 1.8 + there.duration, stand = () => { a.root.position.set(AT.x, FLOOR, AT.z); a.root.rotation.y = AT.yaw; return standing(gran, now); }; fork(t < 1.4 || t > W + 10.5 + back.duration);
      const HIT = W + 4.2, FLY = W + 7.6, CATCH = FLY + 0.78, D = W + 10.4; let f: Frame, face: Face = {}; let mood = 1;
      if (t < 1.8) { const p = idle(); f = { ...HOME, pose: { ...p, look: [-0.75 * smooth((t - 0.5) / 0.5), 0.05, 0], twist: -0.2 * smooth((t - 0.5) / 0.5) } }; face = { oh: 0.3 * during(t, 0.6, 1.8, 0.3) }; }
      else if (t < W) f = gran.gait(there.at(t - 1.8)); else if (t < D) {
        let p = stand(); const finger = during(t, W + 0.5, W + 2.2, 0.3), press = track(t, [[HIT - 0.35, 0], [HIT, 1, (q) => q * q], [HIT + 1.7, 1], [HIT + 2.6, 0]]), grabK = track(t, [[FLY + 0.35, 0], [CATCH, 1], [CATCH + 1.5, 1], [CATCH + 2.0, 0]]), proud = during(t, HIT + 2.3, FLY + 0.2, 0.4);
        p.look = [track(t, [[W + 2.0, -0.05], [W + 2.6, 0.95], [W + 3.3, 0.95], [W + 3.6, -0.05], [HIT + 2.0, -0.05], [HIT + 2.6, -1.15], [FLY + 1.0, -1.15], [CATCH + 0.5, -1.15], [CATCH + 1.0, -0.05]]), track(t, [[W + 2.0, 0.34], [W + 2.6, 0.1], [W + 3.3, 0.1], [W + 3.6, 0.36], [HIT + 2.0, 0.36], [HIT + 2.6, 0.02], [CATCH + 0.6, 0.02], [CATCH + 1.1, 0.36]]), 0.12 * finger];
        p.twist = -0.35 * during(t, HIT + 2.3, CATCH + 0.8, 0.5); p.lean = 0.05 + 0.08 * finger + 0.12 * press; p = over(p, { ...grab(a, 'right', [POT.x - 0.02, POT.y + 0.16 + 0.03 * Math.sin(t * 11), POT.z - 0.20], { point: [0.1, 0.8, 0.6], palm: [0.9, 0.1, 0], grip: 0.75, depth: 0.0 }) }, finger);
        p = over(p, grab(a, 'right', [POT.x, POT.y + 0.075 + 0.10 * (1 - press), POT.z - 0.01], { point: [0.1, -0.15, 1], palm: [0, -1, 0], grip: 0.2, depth: 0.012 }), smooth(press * 1.4));
        // she does not look. She does not need to
        const up = t > FLY ? Math.max(0, ballistic(Math.min(t, CATCH) - FLY, 4.35)) : 0, down = track(t, [[CATCH + 0.7, 0], [CATCH + 1.4, 1]]); const held: V3 = [POT.x - 0.03, POT.y + ballistic(CATCH - FLY, 4.35), POT.z - 0.12]; if (t > CATCH) { const q = lerp3(held, [POT.x, POT.y, POT.z], down); setLid(q[1] - POT.y, 0, q[0] - POT.x, q[2] - POT.z); p = over(p, grab(a, 'right', [q[0], q[1] + 0.045, q[2]], { point: [0.1, -0.05, 1], palm: [0, -1, 0], grip: 0.6, depth: 0.012 }), 1 - smooth((t - CATCH - 1.5) / 0.4)); } else p = over(p, grab(a, 'right', [held[0], held[1] + 0.045, held[2]], { point: [0.1, 0.1, 1], palm: [0, -1, 0], grip: 0.35, depth: 0.012 }), grabK);
        if (t > FLY && t <= CATCH) { const k = (t - FLY) / (CATCH - FLY); setLid(up, 0, -0.03 * k, -0.12 * k, k * 6.28); }
        mood = t < W + 1.3 ? 1 + 0.6 * smooth((t - W) / 1) : t < W + 2.5 ? 0 : t < HIT ? 1.8 : t < FLY - 0.9 ? 0 : t < FLY ? 0.5 : 0; if (t <= FLY) { if (t > W + 2.6 && t < HIT - 0.04) { const h = (t - W - 2.6) % 0.52; setLid(Math.max(0, ballistic(h, 1.15 + 0.35 * clamp01((t - W - 2.6) / 1.4))), 0.10); } else rattle(mood); }
        face = { smile: proud + during(t, CATCH + 0.4, D, 0.4), oh: 0.3 * finger, sad: 0.4 * press }; f = { ...AT, pose: p };
      } else if (t < D + back.duration) f = gran.gait(back.at(t - D)); else f = { ...HOME, pose: idle() };
      if (t < W) rattle(1.2); if (t >= D) rattle(0.15); fury = t < W + 1.3 ? 0.9 : mood > 0.2 ? 1 : 0.25; if (t > FLY && t < FLY + 1.2) fury = 1.6; f.y = FLOOR; gran.show({ ...f, face }, now);
    },
    reset() { busy = false; fork(true); fury = 0.3; },
  };
  return {
    gags: [pot], show(v) { on = v; lid.visible = v; puffs.show(v); },
    update(_dt, t) {
      now = t; if (!on) return; if (!busy) { const k = 0.35 + 0.65 * smooth(Math.sin(t * 0.31) * 2) * smooth(Math.sin(t * 0.83 + 1) * 2 + 0.5); fury += (0.3 + 0.5 * k - fury) * 0.05; rattle(k); }
      for (let i = 0; i < 34; i++) { const kettle = i < 12, q = (t * (kettle ? 0.42 : 0.30) + i * 0.0831 * 1.7) % 1, a = i * 2.4; if (kettle) puffs.set(i, SPOUT[0] - 0.05 - 0.16 * q + 0.02 * Math.sin(t + i), SPOUT[1] + 0.02 + 0.30 * q, SPOUT[2] - 0.02 + 0.03 * Math.sin(a), 0.03 + 0.13 * q, 0.16 * Math.sin(PI * q)); else puffs.set(i, POT.x + 0.10 * Math.cos(a) * (0.9 + 0.4 * q) + 0.04 * Math.sin(t * 0.8 + i) * q, POT.y + 0.02 + 0.52 * q * (0.7 + 0.5 * fury), POT.z + 0.09 * Math.sin(a) - 0.03 * q, 0.05 + 0.20 * q, 0.17 * fury * Math.sin(PI * q)); } puffs.show(true);
    },
  };
}

/** He comes in with earth on his boots, takes off nothing but his hat's shadow, and asks her to dance. Every time, she says yes. */
export function dance(gran: Person, pip: Person, yard: Garden, light: (k: number) => void, stir: { rest(t: number): ActorPose }): Gag {
  const D = { x: -1.06, z: -1.72 }, opa = yard.opa, IN: Place = { x: -2.45, z: -0.45, yaw: PI }, R = 0.235, BEAT = 1.45, STEP = 0.24, TH0 = 0.9;
  const spotOf = (who: 1 | -1, th: number): Place => ({ x: D.x + who * R * Math.sin(th), z: D.z + who * R * Math.cos(th), yaw: th + (who > 0 ? PI : 0) }), O0 = spotOf(-1, TH0), G0 = spotOf(1, TH0);
  const oIn = planWalk({ from: IN, to: { ...O0 }, via: [[-2.15, -1.45]], speed: 0.8 }), T0 = Math.max(oIn.duration, 2.4 + 5.2) + 1.6, N = 22, T1 = T0 + N / BEAT, THN = TH0 + N * STEP, O1 = spotOf(-1, THN), G1 = spotOf(1, THN);
  const gIn = planWalk({ from: GRAN, to: { ...G0 }, via: [[0.62, -2.06], [-0.3, -2.0]], speed: 0.62 }), gOut = planWalk({ from: G1, to: GRAN, via: [[-0.3, -2.0], [0.62, -2.06]], speed: 0.62 }), oOut = planWalk({ from: O1, to: { x: -2.5, z: -0.3 }, via: [[-2.1, -1.4]], speed: 0.85 });
  const T2 = T1 + 3.0, DUR = T2 + Math.max(gOut.duration, oOut.duration) + 0.3;
  /** Turning together, a step to every beat; a foot on the floor stays there. */
  const turning = (me: Person, who: 1 | -1, t: number): Frame => {
    const b = Math.min(N, Math.max(0, (t - T0) * BEAT)), n = Math.floor(b), q = smooth((b - n) * 1.25), th = TH0 + STEP * Math.min(N, n + q), pl = spotOf(who, th), s = standing(me, now(), {}), sw = Math.sin(b * PI) * 0.035;
    const foot = (left: boolean): V3 => { const mine = (n % 2 === 0) === left, k0 = mine ? n - 1 : n, at = (j: number): V3 => { const p = spotOf(who, TH0 + STEP * Math.max(0, Math.min(N, j))), w = (left ? 1 : -1) * 0.085; return [p.x + Math.cos(p.yaw) * w, 0, p.z - Math.sin(p.yaw) * w]; }; const a = at(k0), c = mine ? at(n + 1) : a, e = mine && b < N && b > 0 ? q : 0, w: V3 = [mix(a[0], c[0], e), 0.035 * Math.sin(PI * e), mix(a[2], c[2], e)], l = me.own(w[0], 0, w[2], pl); return [l[0], w[1], l[2]]; };
    const p: ActorPose = { ...s, hips: [sw, me.hip - 0.02, 0], tip: sw * 1.2, sway: -sw, leftFoot: foot(true), rightFoot: foot(false), look: [0, 0.05, 0], lean: 0.02, bend: 0.04, turn: 0, twist: 0 }; return { ...pl, y: FLOOR, pose: p };
  };
  let clock = 0; const now = () => clock;
  const hands = (g: Frame, o: Frame, k: number): void => { // his left holds her right, out to the side; the other two find a shoulder and a back
    if (k <= 0) return; const G = gran.actor, O = opa.actor; G.root.position.set(g.x, FLOOR, g.z); G.root.rotation.y = g.yaw; O.root.position.set(o.x, FLOOR, o.z); O.root.rotation.y = o.yaw; const side = o.yaw, m: V3 = [(g.x + o.x) / 2 + Math.cos(side) * 0.40, H(1.17), (g.z + o.z) / 2 - Math.sin(side) * 0.40];
    o.pose = over(o.pose, { ...grab(O, 'left', m, { point: [0.75, 0.25, 0.5], palm: [-0.3, 0.7, 0.4], grip: 0.4, depth: 0.02, elbow: [0.7, -0.8, -0.2] }), ...grab(O, 'right', [g.x - Math.sin(g.yaw) * 0.13 - Math.cos(side) * 0.05, H(1.04), g.z - Math.cos(g.yaw) * 0.13 + Math.sin(side) * 0.05], { point: [0.75, 0.05, 0.55], palm: [0.35, 0, -0.9], grip: 0.2, depth: 0.02, elbow: [-1, -0.6, 0.1] }) }, k);
    g.pose = over(g.pose, { ...grab(G, 'right', m, { point: [-0.75, 0.25, 0.5], palm: [0.2, -0.8, 0.2], grip: 0.45, depth: 0.02, elbow: [-0.7, -0.9, -0.2] }), ...grab(G, 'left', [o.x + Math.cos(o.yaw) * -0.17, H(1.44), o.z + Math.sin(o.yaw) * 0.17], { point: [-0.15, 0.25, 1], palm: [0, -1, 0.1], grip: 0.3, depth: 0.02, elbow: [0.8, -0.5, 0] }) }, k);
  };
  return {
    id: 'dance', duration: DUR, side: -1, rare: true, uses: ['grandma', 'pip', 'opa', 'lane', 'bowl', 'tray'],
    play(t) {
      if (t === 0) { yard.putAway(); light(1); } gran.held = pip.held = opa.held = true; clock = t + 100; let o: Frame, g: Frame, of: Face = {}, gf: Face = {};
      if (t < T0) o = opa.gait(oIn.at(t)); else if (t < T2) o = turning(opa, -1, t); else o = opa.gait(oOut.at(t - T2)); o.y = FLOOR;
      const gs = 2.4; if (t < gs) { gran.actor.root.position.set(GRAN.x, FLOOR, GRAN.z); const p = standing(gran, clock); g = { ...GRAN, pose: { ...p, look: [-0.85 * smooth((t - 0.8) / 0.6), 0.02, 0], ...(during(t, 1.2, 2.5, 0.3) > 0 ? over({ leftHand: p.leftHand!, rightHand: p.rightHand!, leftPoint: [0, -1, 0.2], rightPoint: [0, -1, 0.2] }, { leftHand: [0.06, 0.80, 0.24 + 0.03 * Math.sin(t * 14)], rightHand: [-0.06, 0.80, 0.24 - 0.03 * Math.sin(t * 14)], leftPoint: [-0.4, -0.7, 0.5], rightPoint: [0.4, -0.7, 0.5] }, during(t, 1.2, 2.5, 0.3)) : {}) } }; } else if (t < T0) g = gran.gait(gIn.at(t - gs)); else if (t < T2) g = turning(gran, 1, t); else g = gran.gait(gOut.at(t - T2)); g.y = FLOOR;
      const near = during(t, T0 - 1.2, T2 - 1.4, 0.9); hands(g, o, near * (t >= T0 - 1.25 ? 1 : 0)); const close = during(t, T0 + 5, T1 - 0.5, 1.5); if (t >= T0 - 1 && t < T2) { g.pose.look = [0.25 * close, -0.18 + 0.22 * close, 0.32 * close]; o.pose.look = [0.10 * close, 0.22 + 0.05 * close, -0.22 * close]; of = gf = { smile: 1, blink: close > 0.5 ? 1 : 0 }; }
      if (t > T1 + 0.2 && t < T2) { const bow = during(t, T1 + 1.5, T2 - 0.1, 0.5); o.pose.lean = 0.30 * bow; o.pose.bend = 0.04 + 0.25 * bow; o.pose.look = [0, 0.1 - 0.2 * bow, 0]; g.pose.lean = 0.06 * bow; gf = { smile: 1, laugh: 0.5 * bow }; }
      if (t < T0) of = { smile: 0.8 }; gran.show({ ...g, face: { ...gf, smile: Math.max(gf.smile ?? 0, t > gs ? 0.8 : 0.2), oh: 0.4 * during(t, 0.9, 1.8, 0.3) } }, clock); opa.show({ ...o, face: of }, clock);
      // Pip cannot watch this. Pip watches through his fingers
      const p0 = stir.rest(clock), cover = Math.max(during(t, T0 + 3.0, T1 - 1.0, 0.4)), peek = during(t, T0 + 6.5, T0 + 9.5, 0.3), A = pip.actor; let p: ActorPose = { ...p0, look: [track(t, [[0.5, 0], [1.2, -0.8], [2.6, 0], [T0, 0], [T0 + 1, 0.75], [T2 + 2, 0.75], [T2 + 4, 0]]) * 1.0, 0.05, 0.12 * peek], twist: 0.35 * during(t, T0, T2 + 3, 0.8) }; A.root.position.set(PIP.x, A.root.position.y, PIP.z); A.root.rotation.y = PIP.yaw; A.pose(p); const m = A.mouth(new THREE.Vector3()), yw = PIP.yaw + (p.look![0] + p.twist!) * 0.9, ex: V3 = [m.x + Math.sin(yw) * 0.045, m.y + 0.065, m.z + Math.cos(yw) * 0.045];
      const c = (s: 1 | -1): V3 => [ex[0] + Math.cos(yw) * 0.035 * s * (1 + 1.3 * peek), ex[1], ex[2] - Math.sin(yw) * 0.035 * s * (1 + 1.3 * peek)]; p = over(p, { ...grab(A, 'left', c(1), { point: [-0.5, 0.85, 0.1], palm: [0.55, 0, -0.8], grip: 0.12, depth: 0.012, along: 0.09, elbow: [0.9, -0.7, 0.2] }), ...grab(A, 'right', c(-1), { point: [0.5, 0.85, 0.1], palm: [0.55, 0, -0.8], grip: 0.12, depth: 0.012, along: 0.09, elbow: [-0.9, -0.7, 0.2] }) }, cover);
      pip.show({ ...PIP, y: A.root.position.y, pose: p, face: { smile: 0.8 * during(t, T0 + 6, T2 + 3, 0.6), oh: 0.6 * during(t, T0 + 1.5, T0 + 3.4, 0.3) } }, clock);
    },
    reset() { light(0); yard.home(); gran.stop(); pip.stop(); gran.place = { ...GRAN }; pip.place = { ...PIP }; gran.held = pip.held = false; },
  };
}
