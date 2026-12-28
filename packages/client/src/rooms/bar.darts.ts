/** The darts corner: he throws three, walks up, pulls them out, walks back. Nana watches, with a drink and a spare dart in her hat. */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import { FLOOR } from './kit.ts';
import { clamp01, easeIn, easeOut, mix, smooth, track, type Cue, type Gag } from './gags.ts';
import { blend, type Actor, type ActorPose } from './people.ts';
import { drift, gate, walk } from './crowd.ts';
import type { BarShared } from './bar.shared.ts';
import { Shift, type Job } from './bar.counter.ts';
import { Parts } from './bar.props.ts';

type V3 = [number, number, number];
const H = (h: number) => FLOOR + h, FACE = 3.118, BULL: V3 = [FACE, H(1.73), 3.38], X0 = 0.98, Z0 = 3.38;
const NANA = { x: 1.92, z: 2.58, yaw: -Math.PI / 2 - 0.55 };
const rng = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

export interface Lane { join(nana: Actor): Gag[]; update(dt: number, t: number): void; cue(kind: Cue): void }

export function dartsCorner(ctx: RoomCtx, shared: BarShared, o: { idle(t: number): ActorPose; throwing(t: number, draw: number): ActorPose; dart: THREE.Object3D; inHand(spin?: number): void; aim(pos: THREE.Vector3, dir: THREE.Vector3): void }): Lane {
  const { kit, root } = ctx, { darter: man } = shared.actors, { bus } = shared, rnd = rng(911);
  let now = 0, nana: Actor | null = null, shiftNana: Shift | null = null;
  const three = [0, 1, 2, 3].map(() => { const d = kit.copy(o.dart); d.visible = false; root.add(d); return d; }), hatDart = three[3]!;
  const FWD = new THREE.Vector3(0, 0, -1), v = new THREE.Vector3(), IN = new THREE.Vector3(1, -0.10, 0);
  const point = (d: THREE.Object3D, p: V3 | THREE.Vector3, dir: THREE.Vector3) => { if (Array.isArray(p)) d.position.set(...p); else d.position.copy(p); d.quaternion.setFromUnitVectors(FWD, v.copy(dir).normalize()); d.visible = true; };
  const SPOTS: V3[] = [[FACE, H(1.80), 3.34], [FACE, H(1.66), 3.45], [FACE, H(1.75), 3.27], [FACE, H(1.60), 3.36], [FACE, H(1.86), 3.42], [FACE, H(1.70), 3.40]];
  let set = 0;

  // ------------------------------------------------ him
  const home = () => { man.root.position.set(X0, FLOOR, Z0); man.root.rotation.y = Math.PI / 2; };
  /** One throw starting at t = 0, let go at 1.9 s. */
  const REL = 1.9, FLY = 0.24, draws = (t: number) => track(t, [[0, 0], [0.4, 0.7], [0.8, 0.15], [1.2, 0.8], [1.7, 1], [REL, -0.9, easeIn], [2.5, -0.9], [3.2, 0]]);
  const hand = new THREE.Vector3();
  const grip = () => { man.world('finger2-2_R', hand); hand.lerp(man.world('finger1-3_R', v), 0.5); hand.x += 0.05; hand.y += 0.01; return hand; };
  const flight = (d: THREE.Object3D, t: number, to: V3) => { // from the hand to the board, a shallow arc, then it quivers
    const u = clamp01(t / FLY); if (u < 1) { const p: V3 = [mix(hand.x, to[0], u), mix(hand.y, to[1], u) + 0.05 * Math.sin(Math.PI * u), mix(hand.z, to[2], u)]; point(d, p, new THREE.Vector3(1, 0.10 - 0.25 * u, (to[2] - hand.z) * 0.4)); } else { const q = Math.exp(-(t - FLY) * 9) * Math.sin((t - FLY) * 70) * 0.10; point(d, to, new THREE.Vector3(IN.x, IN.y + q, 0)); }
  };
  const EACH = 3.6, WALK = 3 * EACH;
  const round: Job = {
    id: 'round', dur: WALK + 10.5, weight: 5, uses: ['dart'],
    play(t) {
      o.dart.visible = false; const i = Math.min(2, Math.floor(t / EACH)), s = t - i * EACH;
      if (t < WALK) {
        home(); const d = draws(s), k = i === 0 ? smooth(t / 0.6) : 1; let p = blend(o.idle(now), o.throwing(now, d), k); const seen = gate(s, 2.5, 3.5, 0.3); p = { ...p, look: [p.look![0], p.look![1] + 0.10 * seen * Math.sin(s * 9), (p.look![2] ?? 0) + 0.06 * seen] };
        if (i === 2) p = blend(p, o.idle(now), track(t, [[WALK - 0.8, 0], [WALK, 1]])); man.pose(p); if (s < REL) grip();
        for (let q = 0; q < 3; q++) { const d2 = three[q]!, to = SPOTS[(set * 3 + q) % 6]!; if (q < i) point(d2, to, IN); else if (q === i) { if (s < REL) point(d2, hand, new THREE.Vector3(1, 0.12, 0.02)); else flight(d2, s - REL, to); } else d2.visible = false; }
        return;
      }
      // up to the board, one, two, three, and back
      const w = t - WALK, X = (q: number) => track(q, [[0.1, X0], [2.8, 2.56], [5.8, 2.56], [8.6, X0]]), sp = Math.abs(X(w + 0.08) - X(w - 0.08)) / 0.16, k = smooth(sp / 0.4), x = X(w);
      man.root.position.set(x, FLOOR, Z0); man.root.rotation.y = track(w, [[5.6, Math.PI / 2], [6.4, Math.PI * 1.5], [8.5, Math.PI * 1.5], [9.6, Math.PI * 2.5]]);
      const n = Math.min(2, Math.floor((w - 3.0) / 0.85)), u = (w - 3.0) / 0.85 - n, to = SPOTS[(set * 3 + Math.max(0, n)) % 6]!; const atB = gate(w, 2.7, 5.8, 0.4);
      const reach: V3 = man.local(to[0] - 0.12 - 0.10 * smooth((u - 0.55) * 3), to[1], to[2] + 0.02); let p = blend({ ...o.idle(now), rightGrip: 0.55 }, walk((x + (w > 5 ? 9 : 0)) / 1.25, k, 0.985), k); p.look = [0, 0.05, 0];
      p = blend(p, { ...p, rightHand: reach, rightPoint: [0, 0.1, 1], rightPalm: [0.9, -0.3, 0], rightGrip: 0.55, rightElbow: [-0.8, -0.8, 0], look: [-0.05, -0.02 + 0.1 * (1.73 - (to[1] - FLOOR)), 0], leftHand: [0.10, 1.08, 0.24], leftPoint: [-0.8, 0.2, 0.5], leftPalm: [0, 0.6, -0.6] }, atB);
      p = blend(p, o.idle(now), track(w, [[9.4, 0], [10.3, 1]])); man.pose(p);
      const lh = man.world('finger3-1_L', new THREE.Vector3()), rh = man.world('finger2-2_R', new THREE.Vector3());
      for (let q = 0; q < 3; q++) { const d2 = three[q]!; if (w < 3.0 + q * 0.85 + 0.45) point(d2, SPOTS[(set * 3 + q) % 6]!, IN); else if (w < 3.0 + (q + 1) * 0.85) point(d2, [rh.x + 0.05, rh.y, rh.z], IN); else { const a = man.root.rotation.y; point(d2, [lh.x + 0.02 * q * 0.5, lh.y + 0.012 * q, lh.z], new THREE.Vector3(Math.sin(a), 0.2, Math.cos(a))); if (w > 9.2) d2.visible = false; } }
      if (w > 9.2) { o.inHand(); o.dart.visible = true; }
    },
    done() { set = (set + 1) % 2; for (const d of three.slice(0, 3)) d.visible = false; o.dart.visible = true; home(); },
  };
  const shiftMan = new Shift('darter', [round], shared, rnd, [3, 7]);

  // ------------------------------------------------ Nana
  const cup = new THREE.Mesh(kit.keep(new Parts().lathe([[0, 0.006], [0.022, 0.006], [0.026, 0.035], [0, 0.035]], [0.75, 0.22, 0.02, 1]).lathe([[0, 0], [0.024, 0], [0.030, 0.075], [0.0285, 0.075], [0.022, 0.008]], [0.95, 0.97, 0.96, 0.25]).lathe([[0.0285, 0.0745], [0.030, 0.0765]], [1, 1, 1, 0.8]).geometry()), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.1, side: THREE.DoubleSide }));
  kit.ambient(cup, shared.light(1.9, 2.6, 2.2), 1); cup.visible = false; root.add(cup);
  const HIP = 0.83;
  const stands = (e: ActorPose = {}): ActorPose => { const d = drift(now, 13, 0.05); return { hips: [0.02 * d, HIP - 0.005 * Math.abs(d), 0], tip: 0.03 * d, sway: -0.03 * d, bend: 0.16 + 0.01 * Math.sin(now * 1.5), lean: 0.03, look: [0.25 * drift(now, 21, 0.045), 0.05 + 0.04 * d, 0.05 * d], leftFoot: [0.12, 0, 0.02], rightFoot: [-0.12, 0, -0.04], leftKnee: [0.25, 0, 1], rightKnee: [-0.25, 0, 1], leftHand: [0.12, 1.00, 0.27], leftPoint: [-0.7, 0.15, 0.7], leftPalm: [-0.7, 0, -0.7], leftGrip: 0.5, leftElbow: [0.7, -1, -0.2], rightHand: [-0.17, 0.92, 0.20], rightPoint: [0.8, 0, 0.5], rightPalm: [0, -0.3, -1], rightGrip: 0.45, rightElbow: [-0.9, -1, -0.3], ...e }; };
  /** Glass and hat dart follow the body. sip 0..1 */
  const pose = (n: Actor, p: ActorPose, sip = 0, dartHere = true) => {
    let tilt = 0.05; if (sip > 0) { n.pose(p); const m = n.mouth(new THREE.Vector3()), l = n.local(m.x, m.y, m.z), a = 0.9 * sip; tilt = a; p = blend(p, { ...p, leftHand: n.wristFor([l[0] + 0.005, l[1] - 0.045 * Math.cos(a), l[2] + 0.025 + 0.045 * Math.sin(a)], [-0.75, 0.2, 0.3], [-0.3, 0, -0.95], 0.03, 0.075), leftPoint: [-0.75, 0.2, 0.3], leftPalm: [-0.3, 0, -0.95], leftElbow: [0.8, -0.8, 0.2] }, smooth(sip * 1.6)); }
    n.pose(p); const w = n.world('finger3-1_L', new THREE.Vector3()).lerp(n.world('finger1-3_L', v), 0.5); cup.visible = true; const f = n.root.rotation.y; cup.position.set(w.x, w.y - 0.03, w.z); cup.rotation.set(0, f, 0); cup.rotateX(-tilt);
    if (dartHere) { const h = n.world('head', new THREE.Vector3()), q = n.bones['head']!.getWorldQuaternion(new THREE.Quaternion()); point(hatDart, h.add(new THREE.Vector3(-0.088, 0.165, 0.045).applyQuaternion(q)), new THREE.Vector3(0.35, -0.25, 1).applyQuaternion(q)); }
  };
  const put = () => { nana!.root.position.set(NANA.x, FLOOR, NANA.z); nana!.root.rotation.y = NANA.yaw; };
  const sip: Job = { id: 'sip', dur: 5.5, weight: 3, play(t) { pose(nana!, stands({ look: [0.1, track(t, [[0, 0.05], [1.2, 0.1], [2, -0.12], [3.2, -0.15], [4, 0.05]]), 0], shrug: 0.25 * gate(t, 3.8, 4.8, 0.3) }), track(t, [[0.4, 0], [1.4, 0.75], [1.9, 1], [2.9, 1], [4.0, 0]])); } };
  const game: Job = { id: 'game', dur: 8, weight: 3, play(t) { const k = gate(t, 0.2, 7.8, 0.8); const p = stands(); p.look = [0.75 * k + 0.05 * Math.sin(t * 2), 0.18, 0.08 * k + 0.10 * gate(t, 3, 4.6, 0.5)]; p.twist = 0.25 * k; p.shrug = 0.3 * gate(t, 5, 5.8, 0.3); pose(nana!, p); } };
  /** Watches him with her head on one side. It is not how she would do it. */
  const tut: Job = { id: 'tut', dur: 7, weight: 3, play(t) { const k = gate(t, 0.2, 6.8, 0.7), p = stands(); p.look = [-0.45 * k + 0.13 * Math.sin(t * 6.5) * gate(t, 2.2, 4.4, 0.4), 0.0, -0.16 * k]; p.twist = -0.2 * k; p.shrug = 0.35 * gate(t, 4.8, 5.8, 0.3); pose(nana!, p); } };

  const back = (p: ActorPose, k: number, e: ActorPose) => blend(p, { ...p, ...e }, k);
  /** He aims for a week and hits the wall. She does not even look. */
  const bull: Gag = {
    id: 'nana-bull', duration: 20, side: 1, cues: ['twenty', 'miss'], uses: ['darter', 'nana', 'dart'],
    play(t) {
      const n = nana!, T = 4.6, MISS: V3 = [3.236, H(1.22), 3.03], T2 = 11.1, d3 = three[0]!; home(); o.dart.visible = false;
      const draw = t < T ? track(t, [[0.4, 0], [0.9, 0.7], [1.3, 0.1], [1.8, 0.8], [2.2, 0.1], [2.7, 0.9], [3.1, 0.2], [3.7, 1], [4.4, 1], [T, -0.9, easeIn]]) : -0.9;
      const sag = track(t, [[5.0, 0], [5.8, 1], [10.9, 1], [11.6, 0.4]]), stare = track(t, [[11.35, 0], [11.6, 1, easeOut], [18.6, 1], [19.6, 0]]);
      let p = blend(o.idle(now), o.throwing(now, draw), smooth(t / 0.4)); if (t > T) p = blend(p, { ...o.idle(now), bend: 0.22, look: [-0.35, 0.35, 0.1], shrug: 0, rightHand: [-0.20, 0.92, 0.12], rightPoint: [0, -1, 0.3], rightPalm: [1, 0, 0] }, sag); if (t < T) { man.pose(p); grip(); }
      // the board; her; the board; his own hand
      p = blend(p, { ...o.idle(now), bend: 0.0, jaw: 0.13 * gate(t, 11.5, 14, 0.2), look: [track(t, [[11.4, -0.3], [12.8, -0.3], [13.4, 0.85], [14.8, 0.85], [15.3, -0.3], [16.0, -0.3], [16.5, 0], [18, 0], [18.4, 0.7]]), track(t, [[11.4, 0], [15.9, 0], [16.5, 0.55], [17.9, 0.55], [18.4, 0.1]]), 0], rightHand: [-0.16, track(t, [[15.9, 0.95], [16.6, 1.24], [18, 1.24], [18.8, 0.95]]), 0.30], rightPoint: [0.2, 0.3, 1], rightPalm: [0, 1, 0], rightGrip: 0.1 }, stare); man.pose(p);
      if (t < T) point(d3, hand, new THREE.Vector3(1, 0.12, 0.02)); else { const u = clamp01((t - T) / 0.27); point(d3, [mix(hand.x, MISS[0], u), mix(hand.y, MISS[1], u), mix(hand.z, MISS[2], u)], u < 1 ? new THREE.Vector3(1, -0.2, -0.15) : new THREE.Vector3(1, -0.05 + 0.12 * Math.exp(-(t - T) * 5) * Math.sin((t - T) * 60) - 0.5 * track(t, [[7, 0], [8.6, 1]]), -0.1)); }
      // Nana: a sigh, a hand to the hat, and out of the wrist, still looking at you
      const q = stands(), sigh = gate(t, 5.4, 7.0, 0.5), hat = gate(t, 7.2, 9.4, 0.5), arm = gate(t, 8.9, 12.0, 0.45), snap = track(t, [[10.5, 0], [10.95, 1], [T2, -1, easeIn], [12, 0]]); put();
      q.look = [track(t, [[0.4, 0], [1.2, -0.45], [5.4, -0.45], [6.0, 0.1], [6.8, 0.1], [7.4, 0.62], [18.2, 0.62], [19.4, 0.1]]), track(t, [[5.4, 0.02], [5.9, -0.22], [6.6, -0.22], [7.2, 0.10], [18, 0.1]]), -0.08 * gate(t, 1, 5.2, 0.5)]; q.shrug = 0.5 * sigh; q.twist = 0.16 * gate(t, 7.2, 18, 0.6);
      n.pose(q); const h = n.world('head', new THREE.Vector3()), at = n.local(h.x, h.y, h.z);
      let r = back(q, hat, { rightHand: [at[0] - 0.20, at[1] + 0.14, at[2] + 0.02], rightPoint: [0.8, 0.45, 0.35], rightPalm: [0.4, -0.2, -0.8], rightGrip: 0.55, rightElbow: [-1, 0.1, 0.1] });
      // the board is behind her right shoulder
      const toB = n.local(...BULL), len = Math.hypot(toB[0], toB[2]), dir: V3 = [toB[0] / len, 0, toB[2] / len]; r = back(r, arm, { rightHand: [-0.20 + dir[0] * (0.20 - 0.14 * snap), 1.30 + 0.05 * snap, 0.06 + dir[2] * (0.20 - 0.14 * snap)], rightPoint: [dir[0], 0.35 + 0.5 * snap, dir[2]], rightPalm: [0.2, 0.1, 0.9], rightGrip: 0.5 - 0.35 * Math.max(0, -snap), rightElbow: [-0.5, -1, 0.2] });
      pose(n, r, track(t, [[13.4, 0], [14.2, 0.75], [14.8, 1], [15.8, 1], [16.8, 0]]), t < 8.2);
      if (t >= 8.2) { if (t < T2) { n.world('finger2-2_R', hand2).lerp(n.world('finger1-3_R', v), 0.5); point(hatDart, hand2, new THREE.Vector3(1, 0.1, 0.55)); } else { const u = clamp01((t - T2) / 0.2); point(hatDart, [mix(hand2.x, BULL[0], u), mix(hand2.y, BULL[1], u) + 0.03 * Math.sin(Math.PI * u), mix(hand2.z, BULL[2], u)], u < 1 ? new THREE.Vector3(1, 0, 0.5) : new THREE.Vector3(1, -0.08 + 0.12 * Math.exp(-(t - T2 - 0.2) * 7) * Math.sin((t - T2) * 70), 0.12)); } }
    },
    reset() { three[0]!.visible = false; o.dart.visible = true; home(); hatDart.visible = true; },
  };
  const hand2 = new THREE.Vector3();

  /** Somebody won something. That is enough for a dance. */
  const dance: Gag = {
    id: 'nana-dance', duration: 14, side: 1, cues: ['win', 'twenty'], uses: ['darter', 'nana', 'dart'],
    play(t) {
      const n = nana!, k = gate(t, 0.5, 13.2, 0.7), b = t * 1.9 * Math.PI, s = Math.sin(b / 2) * k, up = Math.abs(Math.sin(b / 2)); put(); home(); n.root.rotation.y = NANA.yaw - 0.45 * k + 0.25 * Math.sin(b / 8) * k + track(t, [[7.0, 0], [8.6, Math.PI * 2]]);
      const spin = gate(t, 7.0, 8.6, 0.2), q = stands(); const p = blend(q, { ...q, hips: [0.07 * s, HIP - 0.035 + 0.02 * up, 0], tip: 0.10 * s, sway: -0.22 * s, twist: 0.12 * Math.sin(b / 2 + 0.6), bend: 0.06, look: [0.15 * s, -0.04, 0.12 * s], leftFoot: [0.13, 0.05 * Math.max(0, -Math.sin(b / 2)) + 0.02 * spin * up, 0.02], rightFoot: [-0.13, 0.05 * Math.max(0, Math.sin(b / 2)) + 0.02 * spin * up, 0], leftHand: [0.26 + 0.05 * s, 1.22 + 0.04 * up, 0.24], leftPoint: [-0.4, 0.4, 0.8], leftPalm: [-0.9, 0, -0.2], rightHand: [-0.27 + 0.05 * s, 1.26 + 0.05 * (1 - up), 0.22], rightPoint: [-0.1, 0.8, 0.5], rightPalm: [0.4, 0, 0.9], rightGrip: 0.4, jaw: 0.08 }, k); pose(n, p);
      // he tries, two beats behind and mostly from the knees
      const m = gate(t, 3.6, 12.6, 0.6), c = (t - 0.35) * 1.9 * Math.PI, z = Math.sin(c / 2), stiff = o.idle(now); man.root.rotation.y = Math.PI / 2 + 0.55 * gate(t, 1.4, 13.0, 0.8);
      const look: ActorPose = { ...stiff, look: [track(t, [[1, -0.2], [1.8, 0.45], [12.6, 0.45], [13.4, 0]]), 0.12, 0] }; man.pose(blend(blend(stiff, look, gate(t, 0.8, 13.6, 0.6)), { ...look, hips: [0.03 * z, 0.955 + 0.02 * Math.abs(z), 0], sway: 0.04 * z, bend: 0.05, shrug: 0.25 + 0.2 * z, leftHand: [0.24, 1.08 + 0.05 * z, 0.30], leftPoint: [0, 0.2, 1], leftPalm: [-1, 0, 0], leftGrip: 0.85, rightHand: [-0.24, 1.08 - 0.05 * z, 0.30], rightPoint: [0, 0.2, 1], rightPalm: [1, 0, 0], rightGrip: 0.85, leftElbow: [0.7, -0.9, -0.5], rightElbow: [-0.7, -0.9, -0.5] }, m)); o.dart.visible = m < 0.4; if (o.dart.visible) o.inHand();
    },
    reset() { o.dart.visible = true; put(); home(); },
  };

  let react: { kind: Cue; t: number } | null = null; bus.on('cue', (e) => { react = { kind: e.kind, t: 0 }; });
  root.userData['lane'] = { man: shiftMan, get nana() { return shiftNana; } };
  return {
    cue() {},
    join(a) { nana = a; put(); shiftNana = new Shift('nana', [sip, game, tut], shared, rng(37), [1.5, 5]); return [bull, dance]; },
    update(dt, t) {
      now = t; if (react && (react.t += dt) > 3) react = null;
      if (shiftMan.update(dt) && !shiftMan.job) { home(); man.pose(o.idle(now)); o.dart.visible = true; o.inHand(); }
      if (nana && shiftNana!.update(dt) && !shiftNana!.job) { let p = stands(); if (react) { const k = gate(react.t, 0.2, 2.8, 0.4); p = blend(p, { ...p, look: [0.7, 0.1 + (react.kind === 'miss' ? 0.15 : -0.1), 0.1], twist: 0.2, shrug: react.kind === 'miss' ? 0.5 : 0.1, ...(react.kind === 'miss' ? {} : { rightHand: [-0.22, 1.30 + 0.04 * Math.sin(react.t * 12), 0.18] as V3, rightPoint: [0, 1, 0.1] as V3, rightPalm: [0, 0, 1] as V3, rightGrip: 0.95 }) }, k); } pose(nana, p); }
    },
  };
}
