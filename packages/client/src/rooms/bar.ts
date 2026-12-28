/**
 * Neighbourhood bar at night. Scenery: tools/blender/rooms-a/barscene.py, projected.
 * -z half: bar with bartender and customer, sleeper by the wet window. +z half: darts, window, jukebox.
 */
import * as THREE from 'three';
import type { BuiltRoom, RoomCtx } from './index.ts';
import { FLOOR, type AmbientCube } from './kit.ts';
import { ballistic, easeBack, easeIn, easeOut, smooth, track, type Gag } from './gags.ts';
import { blend, loadActor, type Actor, type ActorPose } from './people.ts';
import { rainWindow } from './glass.ts';
import { Busy } from './gags.ts';
import { counter } from './bar.counter.ts';
import { dartsCorner } from './bar.darts.ts';
import { makeTv } from './bar.tv.ts';
import { Bus, PLAN, type BarPart, type BarShared } from './bar.shared.ts';

/** The rest of the bar. Any of these may be missing. */
const PARTS = import.meta.glob(['./bar.street.ts', './bar.floor.ts']) as Record<string, () => Promise<{ build(ctx: RoomCtx, shared: BarShared): Promise<BarPart> }>>;

const DIR = 'models/rooms/bar', COMMON = 'models/rooms/common';
const H = (h: number) => FLOOR + h;
const BAR = H(1.07);

export async function build(ctx: RoomCtx): Promise<BuiltRoom> {
  const { root, kit } = ctx, low = kit.high ? '' : '-low';
  const cubes = (await (await fetch(`${import.meta.env.BASE_URL}${DIR}/probes.json`)).json()) as Record<string, AmbientCube>;
  const person = async (n: string, x: number, z: number, yaw: number) => {
    // half a stop over the measured light, so the jokes read from across the room
    // half a stop over the measured light, so the jokes read from across the room; the customer sits in his own
    // shadow under the wall lamp, so he also gets a warm lift on the sides that face the room
    const lift = n === 'customer' ? [0.20, 0.28, 0.06, 0, 0.30, 0] : [0, 0, 0, 0, 0, 0];
    const up = n === 'bartender' ? 2.3 : 1.6, cube = cubes[n]!.map((c, i) => [c[0] * up + lift[i]!, c[1] * up + lift[i]! * 0.72, c[2] * up + lift[i]! * 0.46]) as AmbientCube;
    const a = await loadActor(kit, n, cube);
    a.root.position.set(x, FLOOR, z); a.root.rotation.y = yaw; root.add(a.root); return a;
  };
  const prop = async (path: string, cube?: AmbientCube) => { const o = (await kit.glb(path)).scene; if (cube) kit.ambient(o, cube, 1); return o; };

  const nearGlow = { value: new THREE.Color(1, 1, 1) }, farGlow = { value: new THREE.Color(1, 1, 1) };
  const [scene, environment, table, lamp, bartender, customer, sleeper, darter, pint, dart, picture, w0, w1] = await Promise.all([
    kit.projected(root, `${DIR}/room${low}.glb`, DIR, { glare: { near: nearGlow, far: farGlow } }),
    kit.environment(`${DIR}/env.hdr`),
    kit.tableSet({ table: `${DIR}/table${low}.glb`, chair: `${DIR}/chair${low}.glb` }),
    prop(`${COMMON}/pendant.glb`),
    person('bartender', -2.42, -3.34, 0),
    person('customer', -0.99, -1.92, Math.PI + 1.65),
    person('sleeper', 1.75, -3.0, 0),
    person('darter', 0.98, 3.38, Math.PI / 2),
    prop(`${COMMON}/pint.glb`, cubes['bartender']),
    prop(`${COMMON}/dart.glb`, cubes['darter']),
    prop(`${DIR}/framed-boat.glb`, cubes['darter']),
    rainWindow(kit, { x0: 0.42, x1: 2.92, y0: H(0.98), y1: H(2.32), z: -4.21, image: `${DIR}/street.webp`, offset: 0.45, glare: `${DIR}/near-glare.webp`, glow: nearGlow }),
    rainWindow(kit, { x0: -0.75, x1: -2.75, y0: H(0.98), y1: H(2.32), z: 4.21, image: `${DIR}/street.webp`, offset: 0.8, glare: `${DIR}/far-glare.webp`, glow: farGlow }),
  ]);
  dart.scale.setScalar(1.5); // a touch over life size, or it vanishes at this distance
  root.add(table, w0.mesh, w1.mesh, pint, dart, picture);
  const key = kit.keyLight({ color: 0xffc48c, candela: 6.2, position: [0, 1.02, 0], angle: 1.02, penumbra: 0.55, radius: 7 });
  root.add(key);
  lamp.position.y = 1.0; lamp.traverse((o) => { o.castShadow = false; }); root.add(lamp);
  const nearNeon = { setScalar(v: number) { (scene.get('near-neon')?.material.uniforms['gain']?.value as THREE.Color | undefined)?.setScalar(0.03 + v); nearGlow.value.setScalar(v); } };
  const farNeon = { setScalar(v: number) { (scene.get('far-neon')?.material.uniforms['gain']?.value as THREE.Color | undefined)?.setScalar(v); farGlow.value.setScalar(v); } };

  // ---------------------------------------------------------------- idle life: pure functions of time
  let now = 0;
  const breathe = (t: number, rate = 0.25, d = 0) => Math.sin((t + d) * Math.PI * 2 * rate);
  const PINT0: [number, number, number] = [-2.16, BAR, -2.56];
  const DARTPOS = new THREE.Vector3(), Q = new THREE.Quaternion(), FWD = new THREE.Vector3(0, 0, -1), TMP = new THREE.Vector3();

  const idleBartender = (t: number): ActorPose => {
    const w = t * 0.9, wipe = smooth((Math.sin(t * 0.21) + 0.35) * 3); // spells of wiping, spells of leaning
    const y = 1.115;
    return {
      hips: [0.02 * Math.sin(t * 0.4), 0.955, 0], lean: 0.10, bend: 0.22 + 0.012 * breathe(t), sway: 0.03 * Math.sin(t * 0.4),
      look: [0.28 * Math.sin(t * 0.17) + 0.18, 0.24 + 0.05 * Math.sin(t * 0.33), 0.03],
      rightHand: [-0.20 + 0.10 * Math.sin(w * 3) * wipe, y, 0.50 + 0.05 * Math.cos(w * 3) * wipe], rightPoint: [0.35, -0.1, 1], rightPalm: [0, -1, 0], rightGrip: 0.3,
      leftHand: [0.33, y, 0.44], leftPoint: [-0.25, -0.1, 1], leftPalm: [0, -1, 0], leftGrip: 0.35,
      leftFoot: [0.13, 0, 0.02], rightFoot: [-0.14, 0, -0.05],
    };
  };
  // he sits half turned toward the bartender, so his face shows; hands are given where they rest on the bar
  customer.root.updateMatrixWorld(true);
  const onBar = (x: number, z: number, h = 0.045) => customer.local(x, BAR + h, z);
  const seatedBar: ActorPose = {
    hips: [0, 0.835, 0], lean: 0.03, bend: 0.20, look: [0, 0.18, 0],
    leftHand: [0.17, 0.93, 0.36], rightHand: onBar(-1.30, -2.34), leftPoint: [-0.35, -0.35, 1], rightPoint: [-0.1, 0, 1], leftPalm: [0, -1, 0], rightPalm: [0, -1, 0], leftGrip: 0.4, rightGrip: 0.45,
    leftElbow: [0.9, -0.5, 0], rightElbow: [-0.9, -0.35, -0.5],
    leftFoot: [0.15, 0.28, 0.27], rightFoot: [-0.15, 0.28, 0.25], leftKnee: [0.35, 0.2, 1], rightKnee: [-0.35, 0.2, 1],
  };
  const idleCustomer = (t: number): ActorPose => ({ ...seatedBar, bend: 0.20 + 0.010 * breathe(t, 0.23, 1), look: [-0.35 - 0.5 * smooth(Math.sin(t * 0.13) * 2) + 0.06 * Math.sin(t * 0.7), 0.14 + 0.04 * Math.sin(t * 0.41), 0.04] });
  /** tip: + = toward his left (screen right). wake: 0 asleep .. 1 upright and startled. */
  const sleep = (t: number, tip = 0, wake = 0, nod = 0): ActorPose => ({
    hips: [0, 0.545, 0.02], lean: -0.05 + 0.02 * breathe(t, 0.2), tip: tip * 0.55, bend: 0.20 + 0.02 * breathe(t, 0.2) - wake * 0.22, sway: tip * 0.6,
    look: [0.12 * (1 - wake), (0.62 + 0.035 * breathe(t, 0.2, 0.4)) * (1 - wake) - 0.12 * wake + nod, 0.16 * (1 - wake) + tip * 0.75],
    leftHand: [0.13 + tip * 0.10, 0.60 + 0.03 * tip, 0.27], rightHand: [-0.12 + tip * 0.10, 0.61, 0.27], leftPoint: [-0.75, -0.25, 0.7], rightPoint: [0.75, -0.25, 0.7], leftPalm: [0, -1, 0.1], rightPalm: [0, -1, 0.1], leftGrip: 0.4, rightGrip: 0.4,
    leftElbow: [1, -0.6, -0.2], rightElbow: [-1, -0.6, -0.2],
    leftFoot: [0.17, 0, 0.42], rightFoot: [-0.16, 0, 0.47], leftKnee: [0.25, 1, 0.5], rightKnee: [-0.25, 1, 0.5],
  });
  const stand: ActorPose = { hips: [0, 0.99, 0], leftFoot: [0.11, 0, -0.16], rightFoot: [-0.10, 0, 0.17], leftKnee: [0.4, 0, 1], rightKnee: [0, 0, 1], leftHand: [0.30, 1.02, 0.16], leftGrip: 0.45, leftPoint: [-0.3, -0.5, 1], leftPalm: [-1, 0, 0] };
  /** draw: 0 = arm ready in front of the eye, 1 = drawn back to the cheek, -0.9 = thrown through. */
  const throwing = (t: number, draw: number): ActorPose => ({
    ...stand, hips: [0, 0.985, 0.02 + 0.015 * Math.sin(t * 0.8)], lean: 0.08, turn: 0.42, bend: 0.03, look: [-0.40, 0.04, -0.03],
    rightHand: [-0.17, 1.60 - 0.05 * Math.max(0, draw) + 0.02 * Math.min(0, draw), 0.42 - 0.20 * draw], rightElbow: [-0.45, -1, 0.15], rightPoint: [0, 0.75 - 0.9 * Math.max(0, -draw), 0.65], rightPalm: [0.55, 0.2, 0.8], rightGrip: 0.5 - 0.35 * Math.max(0, -draw),
  });
  const idleDarter = (t: number): ActorPose => {
    const k = smooth((Math.sin(t * 0.23) + 0.1) * 3), rest: ActorPose = { ...stand, hips: [0.02 * Math.sin(t * 0.5), 0.99, 0], turn: 0.3, bend: 0.05 + 0.01 * breathe(t, 0.25, 2), look: [-0.25 + 0.1 * Math.sin(t * 0.3), 0.10, 0.05], rightHand: [-0.17, 1.20, 0.30], rightElbow: [-0.5, -1, -0.1], rightPoint: [0.5, 0.4, 1], rightPalm: [0.8, -0.3, 0.2], rightGrip: 0.55 };
    return blend(rest, throwing(t, 0.35 + 0.35 * Math.sin(t * 3.2)), k);
  };
  const setDart = (pos: THREE.Vector3, dir: THREE.Vector3) => { dart.position.copy(pos); dart.quaternion.copy(Q.setFromUnitVectors(FWD, TMP.copy(dir).normalize())); };
  const dartInHand = (spin = 0) => {
    darter.world('finger2-2_R', DARTPOS); const tip = darter.world('finger1-3_R', new THREE.Vector3()); DARTPOS.lerp(tip, 0.5).add(new THREE.Vector3(0.05, 0.01, 0));
    setDart(DARTPOS, new THREE.Vector3(1, 0.12 + spin, 0.02));
  };
  const setPicture = (a: number, y = 0) => { // hangs from one nail once the other lets go
    const c = Math.cos(a), s = Math.sin(a), px = 0.17, py = 0.16; // nail relative to the centre, as seen from the room
    const cx = px - (px * c - py * s), cy = py - (px * s + py * c);
    picture.position.set(1.90 - cx, H(1.68) + cy + y, 4.235); picture.rotation.set(0, Math.PI, a);
  };

  const rest = (which: 'all' | 'bar' | 'sleeper' | 'darts' | 'picture' = 'all') => {
    if (which === 'all' || which === 'bar') { if (which === 'bar') { bartender.pose(idleBartender(now)); customer.pose(idleCustomer(now)); } pint.position.set(...PINT0); pint.rotation.set(0, 0, 0); pint.visible = true; }
    if (which === 'all' || which === 'sleeper') sleeper.pose(sleep(now));
    if (which === 'darts') { darter.pose(idleDarter(now)); dartInHand(); }
    if (which === 'all' || which === 'picture') setPicture(0);
  };

  // ---------------------------------------------------------------- the jokes
  /** The perfect slide, except nobody stops it. */
  const slide: Gag = {
    id: 'pint-slide', duration: 10.4, side: -1, cues: ['miss', 'twenty'],
    play(t) {
      const inHand = track(t, [[0, 0], [0.7, 1], [2.0, 1], [2.35, 0]]);
      const run = Math.max(0, t - 1.62), v0 = 1.62, a = 0.32, x = PINT0[0] + track(t, [[0.8, 0], [1.4, -0.13], [1.62, 0, easeIn]]) + v0 * run - 0.5 * a * run * run;
      const edge = -0.585, tEdge = 1.62 + (v0 - Math.sqrt(v0 * v0 - 2 * a * (edge - PINT0[0]))) / a, off = t - tEdge;
      const fresh = t > 7.0;
      if (fresh) {
        const up = track(t, [[7.2, -0.30], [8.0, 0.06, easeOut], [8.5, 0]]);
        pint.visible = t > 7.2; pint.rotation.set(0, 0, 0); pint.position.set(PINT0[0], BAR + up, track(t, [[8.0, -3.0], [8.5, PINT0[2]]]));
      } else if (off < 0) { pint.visible = true; pint.position.set(x, BAR, PINT0[2]); pint.rotation.set(0, 0, 0); }
      else { const vx = v0 - a * (tEdge - 1.62); pint.position.set(edge + vx * off, BAR + ballistic(off, 0), PINT0[2]); pint.rotation.set(0, 0, -off * 5.5); pint.visible = pint.position.y > FLOOR + 0.02; }
      // bartender: sets it, shoves it, follows through, watches it go, then finds the ceiling very interesting
      const hx = fresh ? PINT0[0] : Math.min(x, PINT0[0] + 0.22);
      const hold = bartender.local(hx - 0.045, BAR + 0.06 + (fresh ? track(t, [[7.2, -0.30], [8.0, 0.06, easeOut], [8.5, 0]]) : 0), fresh ? pint.position.z : PINT0[2]);
      const b: ActorPose = {
        ...idleBartender(now), leftHand: hold, leftPoint: [0.25, 0.0, 1], leftPalm: [-1, 0, 0], leftGrip: 0.55, twist: track(t, [[0.8, 0], [1.4, -0.25], [1.75, 0.22], [2.6, 0.1]]),
        look: [track(t, [[0, 0.2], [0.8, 0], [1.6, 0], [2.7, 0.75], [4.4, 0.75], [4.7, -0.35], [6.6, -0.5], [7.2, 0], [9.6, 0]]), track(t, [[0, 0.3], [3.0, 0.25], [3.3, 0.45, easeOut], [4.4, 0.35], [4.8, -0.45], [6.6, -0.5], [7.2, 0.4], [9.6, 0.3]]), 0],
        shrug: track(t, [[3.15, 0], [3.35, 0.9, easeOut], [4.3, 0.55], [4.8, 0.1], [7, 0]]),
      };
      const grab = track(t, [[0, 0], [0.7, 1], [1.95, 1], [2.6, 0], [7.0, 0], [7.2, 1], [8.8, 1], [9.4, 0]]);
      bartender.pose(blend(idleBartender(now), b, Math.max(grab, track(t, [[0, 0], [0.7, 1], [9.4, 1], [10.4, 0]]) * 0.999)));
      if (grab < 1) { const mid = blend({ ...b, leftHand: idleBartender(now).leftHand!, leftPalm: [0, -1, 0] }, b, grab); bartender.pose(blend(idleBartender(now), mid, track(t, [[0, 0], [0.7, 1], [9.4, 1], [10.4, 0]]))); }
      // customer: hand comes out a beat late, closes on air, stays there; then the slow head turn
      const reachK = track(t, [[2.30, 0], [2.62, 1, easeOut], [6.4, 1], [7.3, 0]]);
      const c: ActorPose = {
        ...idleCustomer(now), twist: track(t, [[2.3, 0], [2.8, -0.6, easeOut], [3.9, -0.6], [4.6, -0.25], [5.8, 0]]), rightHand: onBar(-1.02, -2.50, 0.07), rightPoint: [-1, 0, 0.25], rightPalm: [0.2, 0, 1], rightGrip: track(t, [[2.55, 0.1], [2.72, 0.75, easeOut]]),
        look: [track(t, [[1.3, -0.95], [1.9, -0.95], [2.75, -1.25, easeOut], [3.9, -1.25], [4.4, -1.0], [4.9, -1.0], [5.8, -0.72], [7.2, -0.72], [7.8, -0.4]]), track(t, [[1.3, 0.05], [2.6, 0.3], [3.2, 0.35], [4.3, 0.42], [4.9, 0.42], [5.8, 0.02], [8, 0.2]]), track(t, [[5.8, 0], [6.3, 0.16], [7.2, 0.16], [7.8, 0]])],
      };
      const ck = track(t, [[0.6, 0], [1.3, 1], [8.0, 1], [9.4, 0]]);
      customer.pose(blend(idleCustomer(now), { ...c, ...(reachK < 1 ? blend({ rightHand: seatedBar.rightHand!, rightPoint: seatedBar.rightPoint!, rightPalm: seatedBar.rightPalm! }, { rightHand: c.rightHand!, rightPoint: c.rightPoint!, rightPalm: c.rightPalm! }, reachK) : {}) }, ck));
    },
    reset() { rest('bar'); },
  };

  /** He tips. He keeps tipping. He is fine. */
  const doze: Gag = {
    id: 'sleeper', duration: 10.5, side: -1, cues: ['miss'],
    play(t) {
      const tip = track(t, [[0, 0], [1.4, 0.22], [1.9, 0.20], [4.0, 0.60], [4.9, 0.66], [5.05, 0.72], [5.38, -0.24, easeOut], [5.8, 0.10], [6.2, -0.03], [6.6, 0], [7.6, 0], [9.2, 0.12], [10.5, 0]]);
      const wake = track(t, [[5.0, 0], [5.28, 1, easeOut], [6.3, 0.95], [7.5, 0]]);
      const nod = track(t, [[7.3, 0], [7.6, 0.18, easeIn], [8.0, 0]]);
      sleeper.pose(sleep(now, tip, wake, nod));
    },
    reset() { rest('sleeper'); },
  };

  /** The sign flickers. He slaps it. It is fixed. It is not fixed. */
  const sign: Gag = {
    id: 'neon', duration: 10, side: -1, cues: ['win', 'twenty'],
    play(t) {
      const n = (x: number) => { const s = Math.sin(x * 91.7) * 43758.5; return s - Math.floor(s); };
      const flick = n(Math.floor(t * 14)) > 0.45 ? 1 : 0.12;
      const g = t < 3.55 ? (t < 0.2 ? 1 : flick) : t < 5.9 ? 1.25 : t < 6.02 ? 0.4 : t < 8.6 ? 0.02 : t < 8.8 ? flick : 1;
      nearNeon.setScalar(g);
      const turn = track(t, [[1.6, 0], [2.6, Math.PI * 0.86], [4.2, Math.PI * 0.86], [5.2, 0]]), reachK = track(t, [[2.4, 0], [3.1, 0.75], [3.35, 0.55], [3.52, 1, easeIn], [3.75, 0.9], [4.4, 0]]);
      const base = idleBartender(now);
      const hands: ActorPose = { leftHand: [0.22, 1.0, 0.18], leftPoint: [0, -1, 0.3], leftPalm: [-1, 0, 0], rightHand: [-0.22 - 0.02 * reachK, 1.0 + 0.72 * reachK, 0.16 + 0.32 * reachK], rightPoint: [0, 1, 0.5], rightPalm: [0, 0, 1], rightGrip: 0.1 };
      const p: ActorPose = {
        ...base, lean: 0.02, bend: 0.03, ...hands, hips: [0, 0.965, 0],
        look: [track(t, [[0.5, 0], [1.1, -0.9], [1.7, -0.9], [2.4, 0], [5.0, 0], [6.1, 0], [6.35, 0.0]]), track(t, [[0.5, 0.2], [1.1, -0.35], [2.4, -0.3], [4.2, -0.25], [5.0, 0], [6.05, 0], [6.9, 0.55], [8.7, 0.55], [9.0, -0.05], [9.6, 0.1]]), 0],
        shrug: track(t, [[5.9, 0], [6.1, 0.8, easeOut], [6.8, 0]]),
      };
      const k = track(t, [[0.4, 0], [1.4, 1], [9.2, 1], [10, 0]]);
      bartender.pose(blend(base, p, k)); bartender.root.rotation.y = turn;
    },
    reset() { nearNeon.setScalar(1); bartender.root.rotation.y = 0; rest('bar'); },
  };

  /** Three careful aims, one throw, straight up. */
  const BEAM = new THREE.Vector3(1.78, H(2.03), 3.38);
  const darts: Gag = {
    id: 'dart-ceiling', duration: 12, side: 1, cues: ['miss'],
    play(t) {
      const T = 2.6;
      const draw = t < T ? track(t, [[0.4, 0], [0.8, 0.8], [1.15, 0.1], [1.5, 0.85], [1.85, 0.1], [2.2, 1], [2.45, 1], [T, -0.9, easeIn]]) : -0.9;
      const up = track(t, [[2.95, 0], [3.6, 0.15], [4.3, 1], [6.3, 1], [6.9, 0.05], [7.7, 0.05], [8.2, 1], [9.2, 1], [9.5, 0.2]]); // look at it, look at the hand, look at it again
      const flinch = track(t, [[9.25, 0], [9.42, 1, easeOut], [10.2, 0.6], [11, 0]]);
      const thr = throwing(now, draw);
      const stare: ActorPose = {
        ...stand, turn: 0.25, lean: -0.03 * up, bend: 0.05 - 0.28 * up, look: [-0.12, 0.45 - 1.15 * up, 0.05],
        rightHand: [-0.17, track(t, [[3, 1.5], [4.2, 1.02], [6.3, 1.02], [6.9, 1.34], [7.7, 1.34], [8.4, 1.0]]), track(t, [[3, 0.55], [4.2, 0.16], [6.3, 0.16], [6.9, 0.34], [7.7, 0.34], [8.4, 0.16]])], rightElbow: [-0.6, -1, -0.2],
        rightPoint: [0.2, track(t, [[6.3, -1], [6.9, 0.5], [7.7, 0.5], [8.4, -1]]), 0.6], rightPalm: [0.3, track(t, [[6.3, 0], [6.9, 1], [7.7, 1], [8.4, 0]]), -0.5], rightGrip: 0.2,
      };
      if (flinch > 0) { stare.shrug = flinch; stare.lean = 0.12 * flinch; stare.bend = 0.05 + 0.25 * flinch; stare.look = [0.3 * flinch, 0.45, 0.1 * flinch]; }
      const pose = blend(blend(idleDarter(now), thr, smooth(t / 0.4)), stare, track(t, [[T + 0.35, 0], [T + 1.1, 1]]));
      darter.pose(blend(pose, idleDarter(now), track(t, [[11, 0], [12, 1]])));
      const fl = (t - T) / 0.16, fall = t - 9.25;
      if (t < T) dartInHand(draw < 0 ? 0.9 : 0);
      else if (fl < 1) { const a = darter.world('finger2-3_R', new THREE.Vector3()); const p = a.lerp(BEAM, Math.max(0, fl)); setDart(p, new THREE.Vector3(0.62, 0.78, 0)); }
      else if (fall < 0) { const q = Math.exp(-(t - T - 0.16) * 5) * Math.sin((t - T) * 60) * 0.10; const sag = track(t, [[8.6, 0], [9.25, 0.55, easeIn]]); setDart(BEAM, new THREE.Vector3(0.45 + q - sag * 0.4, 1, 0.05)); }
      else { const y = BEAM.y + ballistic(fall, 0); const f = FLOOR + 0.004; if (y > f) setDart(TMP.set(BEAM.x, y, BEAM.z).clone(), new THREE.Vector3(0.1, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), fall * 3)); else setDart(new THREE.Vector3(BEAM.x + 0.03, f, BEAM.z), new THREE.Vector3(0.9, 0, 0.4)); }
    },
    reset() { rest('darts'); },
  };

  /** The picture waits until he has looked away. */
  const crooked: Gag = {
    id: 'crooked-picture', duration: 11, side: 1, cues: ['twenty', 'win'],
    play(t) {
      const big = t < 6.4 ? 0 : 1.22 * (1 - Math.exp(-(t - 6.4) * 1.5) * Math.cos((t - 6.4) * 7.2)) * (t < 9.9 ? 1 : 0);
      const a = track(t, [[0.4, 0], [0.55, 0.07, easeOut], [2.0, 0.07], [2.15, 0.16, easeOut], [3.2, 0.16], [3.5, 0, easeBack]]) * (t < 6.4 ? 1 : 0) + (t < 9.9 ? big : 1.22 * (1 - easeBack((t - 9.9) / 0.35)));
      setPicture(a);
      const lookK = track(t, [[2.3, 0], [3.0, 1], [5.2, 1], [5.9, 0], [7.4, 0], [8.0, 1], [9.0, 1], [9.5, 0], [10.2, 0]]);
      const base = idleDarter(now);
      darter.pose(blend(base, { ...base, turn: 0.1, twist: -0.35, look: [-0.75, -0.10, track(t, [[3.8, 0], [4.4, 0.22], [5.2, 0.22], [5.8, 0], [8.2, 0], [8.6, -0.18]])], rightHand: [-0.19, 1.15, 0.28], shrug: track(t, [[8.3, 0], [8.5, 0.5], [9.2, 0]]) }, lookK)); dartInHand();
    },
    reset() { rest('picture'); rest('darts'); },
  };

  slide.uses = ['bartender', 'customer', 'pint', 'counter']; doze.uses = ['sleeper']; sign.uses = ['bartender', 'neon']; darts.uses = ['darter']; crooked.uses = ['darter', 'picture'];

  // ---------------------------------------------------------------- the rest of the room, once it is on screen
  const busy = new Busy(), bus = new Bus(), parts: BarPart[] = [];
  const SPOTS: [string, number, number][] = [['bartender', -2.4, -3.4], ['customer', -1.04, -1.93], ['sleeper', 1.75, -2.8], ['darter', 1.0, 3.2], ['table', 0, 1.0]];
  const light = (x: number, z: number, up = 1): AmbientCube => {
    const w = SPOTS.map(([n, a, b]) => [n, 1 / ((x - a) ** 2 + (z - b) ** 2 + 0.05) ** 1.5] as const), sum = w.reduce((a, [, k]) => a + k, 0);
    return [0, 1, 2, 3, 4, 5].map((i) => [0, 1, 2].map((c) => w.reduce((a, [n, k]) => a + cubes[n]![i]![c]! * k, 0) / sum * 1.6 * up)) as AmbientCube;
  };
  const shared: BarShared = {
    light, busy, bus, plan: PLAN, actors: { bartender, customer, sleeper, darter },
    async person(name, x, z, yaw, up = 1) { const a = await loadActor(kit, name, light(x, z, up)); a.root.position.set(x, FLOOR, z); a.root.rotation.y = yaw; root.add(a.root); return a; },
  };

  const tv = makeTv(kit, [-0.13, H(2.02), -4.05], 0.03, light(0.3, -3.6, 1.2)); root.add(tv.mesh);
  const work = counter(ctx, shared, idleCustomer, idleBartender, tv);

  const lane = dartsCorner(ctx, shared, { idle: idleDarter, throwing, dart, inHand: dartInHand, aim: setDart });

  rest(); rest('bar'); rest('darts');
  nearNeon.setScalar(1); farNeon.setScalar(1);
  return {
    environment, background: new THREE.Color(0x050302), exposure: 1,
    gags: [slide, doze, sign, darts, crooked, ...work.gags], busy,
    cue(kind) { bus.emit('cue', { kind }); work.cue(kind); lane.cue(kind); if (kind === 'twenty') tv.show('replay', 9); },
    async later(alive) {
      const gags: Gag[] = [];
      const mel = await shared.person('mel', -0.92, -3.34, 0, 1.45); if (!alive()) return []; gags.push(...work.hire(mel));
      const nana = await shared.person('nana', 1.92, 2.58, -Math.PI / 2 - 0.55, 1.9); if (!alive()) return gags; gags.push(...lane.join(nana));
      await Promise.all(Object.entries(PARTS).map(async ([name, load]) => {
        try { const p = await (await load()).build(ctx, shared); if (!alive()) { p.dispose?.(); return; } p.update?.(0, now, true); parts.push(p); gags.push(...p.gags); } catch (e) { console.warn(name, e); }
      }));
      return gags;
    },
    dispose() { for (const p of parts) p.dispose?.(); },
    update(dt, t, calm) {
      now = t; for (const p of parts) p.update?.(dt, t, calm); w0.tick(t); w1.tick(t);
      rest(); tv.update(dt); work.update(dt, t, calm); lane.update(dt * (calm ? 0.8 : 1), t);
      const hum = 1 + 0.02 * Math.sin(t * 13.1) + 0.015 * Math.sin(t * 31.7); nearNeon.setScalar(hum); farNeon.setScalar(2 - hum);
    },
  };
}
