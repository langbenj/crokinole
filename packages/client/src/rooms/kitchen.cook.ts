/**
 * Baking morning, on the side the player sees. Grandma kneads, rolls, cuts, bakes and starts again; between that she tastes,
 * wipes her brow, looks in on the game. Pip stands on his stool, stirs, licks the spoon, flies a paper plane round the kitchen.
 */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import { FLOOR, type AmbientCube } from './kit.ts';
import { clamp01, easeOut, smooth, track, type Busy, type Cue, type Gag } from './gags.ts';
import { blend, type Actor, type ActorPose } from './people.ts';
import { Person, during, laughing, planWalk, rebase, seeded, standing, wander, type Face, type Frame, type Place } from './life.ts';
import { BOWL, COOKIES, DOUGH, STOOL, TABLE, TRAY, kitchenProps, type KitchenProps } from './kitchen.props.ts';
import { grab, lerp3, over, type V3 } from './hands.ts';

const PI = Math.PI, H = (h: number) => FLOOR + h, TT = H(TABLE.top);
export const GRAN: Place = { x: 1.30, z: -2.03, yaw: 0 }, PIP: Place = { x: STOOL.x - 0.02, z: STOOL.z, yaw: PI / 2 - 0.12 }, STEP: Place = { x: 0.50, z: -1.20, yaw: PI / 2 };
type Look = { p: ActorPose; f?: Face };
interface Task { id: string; dur: number; weight: number; can?(): boolean; play(u: number, t: number): Look; after?(u: number): void; done?(): void }

export interface Cook { gran: Person; pip: Person; props: KitchenProps; gags: Gag[]; update(dt: number, t: number, calm: boolean): void; cue(k: Cue): void; show(on: boolean): void; white: Record<string, (k: number) => void> }

export function cook(ctx: RoomCtx, cube: AmbientCube, busy: Busy, grandma: Actor, pipActor: Actor, catLook: () => THREE.Vector3, catFlinch: () => void): Cook {
  const { kit, root } = ctx; grandma.root.position.y = FLOOR; pipActor.root.position.y = H(STOOL.h);
  const K = kitchenProps(kit, root, cube), gran = new Person(grandma, GRAN, 3), pip = new Person(pipActor, PIP, 8), rnd = seeded(91);
  const tmp = new THREE.Vector3(); let now = 0, on = true;
  const sp = { x: STOOL.x, y: STOOL.h };
  /** Flour on somebody: the whole figure goes chalky. */
  const chalk = (a: Actor) => { const ms: THREE.MeshStandardMaterial[] = []; a.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) ms.push(m.material as THREE.MeshStandardMaterial); }); return (k: number) => { for (const m of ms) { m.emissive.setRGB(0.135 * k, 0.128 * k, 0.112 * k); m.color.setScalar(1 + 0.25 * k); } }; };
  const white = { gran: chalk(grandma), pip: chalk(pipActor) };

  // ------------------------------------------------ the things on the table
  let stage = 0, flat = 0, push = 0; // 0 ball, 1 rolled, 2 cut, 3 on the tray raw, 4 baked
  const spot = (i: number): V3 => { const r = i ? 0.108 : 0, a = i * 0.898; return [DOUGH[0] + r * Math.cos(a) * 1.05, TT + 0.008, DOUGH[2] + r * Math.sin(a) * 0.92]; };
  const tray = { x: TRAY[0], y: TT, z: TRAY[2], yaw: 0 }, slot = (i: number): V3 => { const lx = ((i % 4) - 1.5) * 0.070, lz = (i < 4 ? -0.5 : 0.5) * 0.092, c = Math.cos(tray.yaw), s = Math.sin(tray.yaw); return [tray.x + lx * c + lz * s, tray.y + 0.0095, tray.z - lx * s + lz * c]; };
  /** Where each cookie is: none, on the table, on the tray, or somewhere special for this frame. */
  const where: ('none' | 'table' | 'tray')[] = Array.from({ length: COOKIES }, () => 'none'), special = new Map<number, V3>(); let baked = 0, trayIn: Person | null = null;
  const left = () => where.filter((w) => w === 'tray').length;
  const held = { spoon: null as null | (() => void), pin: null as null | (() => void), cutter: null as null | (() => void) };
  const spoonRest = () => { K.spoon.position.set(BOWL[0] + 0.05, TT + 0.045, BOWL[2] - 0.02); K.spoon.rotation.set(0.25, 0, -0.75); };
  const things = () => {
    K.dough.shape(flat, push); K.dough.mesh.visible = stage < 2; 
    if (trayIn) { const a = trayIn.actor, l = a.world('finger3-1_L', new THREE.Vector3()), r = a.world('finger3-1_R', tmp); tray.x = (l.x + r.x) / 2; tray.y = (l.y + r.y) / 2 + 0.012; tray.z = (l.z + r.z) / 2; tray.yaw = a.root.rotation.y; }
    K.tray.position.set(tray.x, tray.y, tray.z); K.tray.rotation.y = tray.yaw;
    for (let i = 0; i < COOKIES; i++) K.setCookie(i, special.get(i) ?? (where[i] === 'none' ? null : where[i] === 'table' ? spot(i) : slot(i)), where[i] === 'table' ? 0 : baked);
    if (held.spoon) held.spoon(); else spoonRest(); if (held.pin) held.pin(); else { K.pin.position.set(1.30, TT + 0.0245, -1.80); K.pin.rotation.set(0, 0, PI / 2); } if (held.cutter) held.cutter(); else { K.cutter.position.set(1.12, TT, -1.75); K.cutter.rotation.set(0, 0.6, 0); }
  };
  const clear = () => { held.spoon = held.pin = held.cutter = null; push = 0; special.clear(); };

  // ------------------------------------------------ grandma
  const G = grandma, work = (t: number, o: ActorPose = {}): ActorPose => { G.root.position.set(GRAN.x, FLOOR, GRAN.z); G.root.rotation.y = GRAN.yaw; const s = standing(gran, t); return { ...s, lean: 0.10, bend: 0.20, look: [0.06 * wander(t, 5, 0.2), 0.36, 0], ...o }; };
  const flatHand = (side: 'left' | 'right', at: V3, inward = 0.3): ActorPose => { const k = side === 'left' ? 1 : -1; return grab(G, side, at, { point: [-inward * k, -0.12, 1], palm: [0, -1, 0], grip: 0.18, depth: 0.018, along: 0.07, elbow: [0.9 * k, -0.7, -0.2] }); };
  const onTable = (p: ActorPose): ActorPose => ({ ...p, ...flatHand('left', [1.52, TT + 0.004, -1.78], 0.35), ...flatHand('right', [1.08, TT + 0.004, -1.80], 0.35) });
  gran.stands = (t) => { const p = onTable(work(t, { lean: 0.06, bend: 0.14 })); p.look = [0.15 + 0.4 * wander(t, 31, 0.10), 0.14 + 0.10 * wander(t, 32, 0.1), 0.05 * wander(t, 33, 0.1)]; return p; };

  const knead: Task = {
    id: 'knead', dur: 13, weight: 0, can: () => stage === 0,
    play(u, t) {
      const k = during(u, 0.2, 12.8, 0.7), w = u * 3.6, s = Math.sin(w), fold = during(u, 6.0, 7.6, 0.4); push = s * 0.9 * k * (1 - fold); flat = 0.12 * k + 0.10 * Math.max(0, s) * k;
      let p = work(t); const z = DOUGH[2] + 0.050 * s * (1 - fold), y = TT + 0.075 - 0.018 * Math.max(0, s) + 0.10 * fold * Math.sin(u * 5); p.lean = 0.13 + 0.07 * s * k; p.bend = 0.24 + 0.05 * s * k; p.shrug = 0.10 * Math.max(0, s) * k;
      p = over(onTable(p), { ...flatHand('left', [DOUGH[0] + 0.045, y, z], 0.45), ...flatHand('right', [DOUGH[0] - 0.045, y, z], 0.45) }, k); const up = during(u, 8.8, 10.8, 0.5); p.look = [mix(0, -0.75, up), mix(0.40, 0.22, up), 0.06 * up]; if (up > 0.1 && u < 9.2) pip.look(null); return { p, f: { smile: 0.25 + 0.6 * up } };
    }, done() { flat = 0.12; },
  };
  const roll: Task = {
    id: 'roll', dur: 12, weight: 0, can: () => stage === 0 && kneaded > 0,
    play(u, t) {
      const k = during(u, 1.0, 11.0, 0.5), w = u * 2.5, s = Math.sin(w), z = DOUGH[2] + 0.115 * s * k; flat = mix(0.12, 1, smooth((u - 1.2) / 8.5)); let p = work(t); p.lean = 0.12 + 0.09 * s * k; p.bend = 0.22 + 0.03 * s;
      const at: V3 = lerp3([1.30, TT + 0.0245, -1.80], [DOUGH[0], TT + 0.0245 + mix(0.05, 0.010, flat), z], during(u, 0.5, 11.6, 0.6)); held.pin = () => { K.pin.position.set(...at); K.pin.rotation.set(-(at[2] - DOUGH[2]) / 0.025, 0, PI / 2, 'ZXY'); K.pin.rotation.set(0, 0, PI / 2); K.pin.rotateY((at[2] - DOUGH[2]) / 0.025); };
      const pinHand = (side: 'left' | 'right') => grab(G, side, [at[0] + (side === 'left' ? 0.185 : -0.185), at[1] + 0.004, at[2]], { point: [side === 'left' ? -0.15 : 0.15, -0.35, 1], palm: [0, -1, -0.25], grip: 0.62, depth: 0.022, along: 0.075, elbow: [side === 'left' ? 1 : -1, -0.6, -0.2] });
      p = over(onTable(p), { ...pinHand('left'), ...pinHand('right') }, during(u, 0.1, 11.9, 0.45)); p.look = [0.05 * s, 0.42, 0]; return { p, f: { smile: 0.2 } };
    }, done() { flat = 1; stage = 1; held.pin = null; },
  };
  const cut: Task = {
    id: 'cut', dur: 1.2 + COOKIES * 0.95 + 1.0, weight: 0, can: () => stage === 1,
    play(u, t) {
      const n = Math.min(COOKIES - 1, Math.max(0, Math.floor((u - 1.0) / 0.95))), q = clamp01((u - 1.0 - n * 0.95) / 0.95), a = spot(Math.max(0, n - 1)), b = spot(n), go = smooth(q / 0.45), dn = track(q, [[0.40, 0], [0.58, 1], [0.76, 1], [0.95, 0.2]]);
      const c = lerp3([n ? a[0] : 1.12, TT, n ? a[2] : -1.75], [b[0], TT, b[2]], u < 1 ? 0 : go), y = TT + 0.045 * (1 - dn) * during(u, 0.7, cut.dur - 0.6, 0.3), rest = during(u, 0.7, cut.dur - 0.5, 0.4); const at: V3 = lerp3([1.12, TT, -1.75], [c[0], y, c[2]], rest); held.cutter = () => { K.cutter.position.set(...at); K.cutter.rotation.set(0, 0.5 * dn, 0); };
      for (let i = 0; i < COOKIES; i++) if (where[i] === 'none' && u > 1.0 + i * 0.95 + 0.62) where[i] = 'table';
      let p = work(t, { lean: 0.15, bend: 0.28 }); p = over(onTable(p), grab(G, 'right', [at[0], at[1] + 0.045, at[2]], { point: [0.25, -0.55, 0.8], palm: [0.3, -0.7, -0.2], grip: 0.6, depth: 0.012, along: 0.085, elbow: [-1, -0.2, -0.1] }), during(u, 0.2, cut.dur - 0.1, 0.45)); p.look = [-0.10 + 0.3 * (c[0] - DOUGH[0]), 0.45, -0.06]; return { p, f: { smile: 0.2, blink: 0 } };
    }, done() { stage = 2; held.cutter = null; for (let i = 0; i < COOKIES; i++) where[i] = 'table'; },
  };
  const toTray: Task = {
    id: 'tray', dur: 1 + COOKIES * 0.85 + 0.8, weight: 0, can: () => stage === 2,
    play(u, t) {
      const n = Math.min(COOKIES - 1, Math.max(0, Math.floor((u - 0.9) / 0.85))), q = clamp01((u - 0.9 - n * 0.85) / 0.85), a = spot(n), b = slot(n), go = track(q, [[0.30, 0], [0.75, 1]]), hand = q < 0.3 ? lerp3(n ? slot(n - 1) : a, a, smooth(q / 0.3)) : lerp3(a, b, go); hand[1] += 0.05 * Math.sin(PI * (q < 0.3 ? smooth(q / 0.3) : go)); special.clear();
      if (u > 0.9) { if (q >= 0.3 && q < 0.78 && where[n] === 'table') special.set(n, hand); if (q >= 0.78) where[n] = 'tray'; for (let i = 0; i < n; i++) where[i] = 'tray'; }
      let p = work(t, { lean: 0.14, bend: 0.26 }); p = over(onTable(p), grab(G, 'left', [hand[0], hand[1] + 0.016, hand[2]], { point: [-0.35, -0.5, 0.85], palm: [-0.2, -0.8, 0], grip: 0.45, depth: 0.012, elbow: [1, -0.3, -0.1] }), during(u, 0.2, toTray.dur - 0.1, 0.45)); p.look = [1.4 * (hand[0] - GRAN.x) + 0.05, 0.44, 0.04]; return { p, f: { smile: 0.2 } };
    }, done() { stage = 3; special.clear(); for (let i = 0; i < COOKIES; i++) where[i] = 'tray'; },
  };
  const carrying = (me: Person) => (p: ActorPose): ActorPose => ({ ...p, leftHand: [0.165, 1.00, 0.30], rightHand: [-0.165, 1.00, 0.30], leftPoint: [-0.15, 0.05, 1], rightPoint: [0.15, 0.05, 1], leftPalm: [-0.35, 1, 0], rightPalm: [0.35, 1, 0], leftGrip: 0.3, rightGrip: 0.3, leftElbow: [0.6, -1, -0.2], rightElbow: [-0.6, -1, -0.2], look: [p.look?.[0] ?? 0, 0.16 + 0 * me.seed, 0] });
  /** Out to the oven, which is behind the player, and back with the smell. */
  const bake = () => {
    let off = () => {}; claim('gran', ['grandma', 'tray']);
    gran.wait(1.0, (u, t) => { const p = work(t, { lean: 0.12 }); const k = smooth(u / 0.8); return over(onTable(p), { ...grab(G, 'left', [TRAY[0] + 0.15, TT + 0.01, TRAY[2]], { palm: [-0.4, 1, 0], point: [-0.15, 0, 1], grip: 0.3, depth: 0.012 }), ...grab(G, 'right', [TRAY[0] - 0.15, TT + 0.01, TRAY[2]], { palm: [0.4, 1, 0], point: [0.15, 0, 1], grip: 0.3, depth: 0.012 }) }, k); })
      .next(() => { off = gran.wear(carrying(gran), 0.35); trayIn = gran; }).walk({ via: [[1.98, -2.02], [2.22, -1.5]], to: { x: 2.32, z: 0.4, yaw: 0 }, speed: 0.7 }).wait(5).next(() => { baked = 1; stage = 4; })
      .walk({ via: [[2.22, -1.4], [1.98, -2.02]], to: GRAN, speed: 0.7 }).next(() => { off(); trayIn = null; tray.x = TRAY[0]; tray.y = TT; tray.z = TRAY[2]; tray.yaw = 0; steamAt = now; }).wait(1.6, (u, t) => { const p = onTable(work(t)); p.look = [0.35, 0.42 - 0.5 * during(u, 0.4, 1.6, 0.4), 0]; return p; }, { smile: 0.8 }).next(() => release('gran'));
  };
  let steamAt = -99, kneaded = 0;
  const brow: Task = { id: 'brow', dur: 4.2, weight: 2, play(u, t) { let p = onTable(work(t, { lean: 0.03, bend: 0.08 })); const k = during(u, 0.4, 3.4, 0.5), s = Math.sin(u * 5) * 0.03 * k; p = over(p, { rightHand: [-0.02 + s * 1.5, 1.40, 0.17], rightPoint: [0.85, 0.35, -0.1], rightPalm: [0, -0.4, 0.9], rightGrip: 0.35, rightElbow: [-1, 0.0, 0.3] }, k); p.look = [0.12 * k + s, 0.02, 0.12 * k]; p.shrug = 0.3 * during(u, 2.6, 4.0, 0.4); return { p, f: { oh: 0.35 * during(u, 2.6, 3.8, 0.4), blink: during(u, 1.0, 2.6, 0.3) } }; } };
  const game: Task = { id: 'game', dur: 7.5, weight: 2.5, play(u, t) { const k = during(u, 0.2, 7.2, 0.8); let p = onTable(work(t, { lean: 0.06 + 0.08 * k, bend: 0.12 })); p.look = [-0.42 * k + 0.05 * Math.sin(u * 2), 0.18, 0.10 * during(u, 2.6, 4.4, 0.5)]; const nod = during(u, 4.6, 6.0, 0.3); p.look[1] += 0.09 * nod * Math.sin(u * 9); return { p, f: { smile: 0.6 * k, oh: 0.3 * during(u, 2.4, 3.4, 0.3) } }; } };
  /** Tastes what Pip stirs, thinks, needs a pinch of something. */
  const taste: Task = {
    id: 'taste', dur: 9.5, weight: 2, can: () => !held.spoon && pipTask !== 'stir' && pipTask !== 'lick',
    play(u, t) {
      let p = onTable(work(t, { lean: 0.12 })); const reach = track(u, [[0.3, 0], [1.2, 1]]), up = track(u, [[1.7, 0], [2.7, 1], [4.0, 1], [4.8, 0]]), back = track(u, [[4.9, 1], [5.7, 0]]); G.pose(p); const m = G.mouth(new THREE.Vector3()), dip: V3 = [BOWL[0] + 0.05, TT + 0.20, BOWL[2] - 0.04], lip: V3 = [m.x - 0.15, m.y - 0.03, m.z + 0.12], at = lerp3(dip, lip, up);
      held.spoon = u > 1.1 && u < 5.0 ? () => { const h = G.world('finger2-2_R', new THREE.Vector3()).lerp(G.world('finger1-3_R', tmp), 0.5); K.spoon.position.copy(h); const tip = new THREE.Vector3(m.x, m.y, m.z + 0.02).sub(h).normalize(), dn = new THREE.Vector3(-0.3, -1, 0.15).normalize(); K.spoon.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dn.lerp(tip, up).normalize()); K.spoon.position.addScaledVector(dn, 0.20); } : null;
      p = over(p, grab(G, 'right', at, { point: [0.4, -0.2 + 0.5 * up, 0.9], palm: [0.6, -0.5, -0.2 - 0.5 * up], grip: 0.65, depth: 0.02, elbow: [-1, -0.3, 0] }), Math.min(reach, back)); const think = during(u, 3.4, 6.4, 0.5), pinch = during(u, 6.6, 9.0, 0.5);
      p = over(p, grab(G, 'right', [BOWL[0], TT + 0.24 + 0.012 * Math.sin(u * 14), BOWL[2]], { point: [0.2, -0.8, 0.6], palm: [0.4, -0.2, -0.8], grip: 0.6, depth: 0.0, elbow: [-1, -0.2, 0] }), pinch); p.look = [mix(-0.35, 0, up) - 0.05 * think - 0.28 * pinch, mix(0.42, -0.02, up) - 0.12 * think + 0.40 * pinch, 0.16 * think]; p.jaw = 0.12 * during(u, 2.5, 3.2, 0.2);
      if (pinch > 0.4) { K.flour.show(true); for (let i = 0; i < 46; i++) { const q = (u * 2.2 + i / 46) % 1; K.flour.set(i, BOWL[0] + 0.012 * Math.sin(i * 7), TT + 0.23 - 0.15 * q, BOWL[2] + 0.012 * Math.cos(i * 5), 0.008, i < 24 ? 0.7 * (1 - q) * pinch : 0); } } else if (u > 6) K.flour.show(false);
      return { p, f: { oh: 0.5 * during(u, 2.3, 3.0, 0.2), smile: 0.8 * during(u, 7.4, 9.2, 0.4) } };
    }, done() { held.spoon = null; K.flour.show(false); },
  };
  /** Turns to the sink behind her. */
  const sink: Task = {
    id: 'sink', dur: 9.5, weight: 1.4,
    play(u, t) { const turn = PI * during(u, 0.2, 9.2, 1.1), k = during(u, 1.4, 8.0, 0.5); const s = work(t, { lean: 0.10, bend: 0.20 }); const p0 = u < 1 || u > 8.6 ? onTable(s) : s; const yaw = turn * 0.94, w = u * 8; G.root.rotation.y = yaw; let p: ActorPose = { ...s, leftHand: [0.22, 0.96, 0.18], rightHand: [-0.22, 0.96, 0.18], leftGrip: 0.35, rightGrip: 0.35 };
      p = over(p, { leftHand: [0.05, 1.00 + 0.012 * Math.sin(w), 0.40], rightHand: [-0.05, 1.01 - 0.012 * Math.sin(w), 0.40 + 0.02 * Math.cos(w)], leftPoint: [-0.7, -0.4, 0.6], rightPoint: [0.7, -0.4, 0.6], leftPalm: [-0.4, 0, -0.8], rightPalm: [0.4, 0, -0.8] }, k); p.look = [0.05, 0.42, 0]; p.turn = 0; const f = Math.min(1, yaw / 0.6); p = blend(p0, p, f);
      return { p: turnBody(p, yaw), f: { smile: 0.1 } }; },
  };
  /** The body turned on the spot while the place stays: Person thinks she faces the table. */
  const turnBody = (p: ActorPose, yaw: number): ActorPose => { G.root.rotation.y = 0; return rebase(p, { x: 0, z: 0, yaw }, { x: 0, z: 0, yaw: 0 }); };

  // ------------------------------------------------ Pip
  const A = pipActor, small = (t: number, o: ActorPose = {}): ActorPose => { A.root.position.set(PIP.x, H(sp.y), PIP.z); A.root.rotation.y = PIP.yaw; return { ...standing(pip, t), look: [0.05, 0.3, 0], ...o }; };
  const rim = (p: ActorPose): ActorPose => ({ ...p, ...grab(A, 'left', [BOWL[0] - 0.03, TT + 0.085, BOWL[2] - 0.115], { point: [-0.2, 0.0, 1], palm: [-0.4, -0.8, 0], grip: 0.45, depth: 0.01, along: 0.06 }), ...grab(A, 'right', [BOWL[0] - 0.09, TT + 0.09, BOWL[2] + 0.09], { point: [0.25, 0.0, 1], palm: [0.4, -0.8, 0], grip: 0.45, depth: 0.01, along: 0.06 }) });
  pip.stands = (t) => (pip.actor.root.position.y > H(0.1) ? { ...rim(small(t, { lean: 0.10, bend: 0.14 })), look: [-0.35 + 0.55 * wander(t, 41, 0.14), 0.12 + 0.18 * wander(t, 42, 0.12), 0.10 * wander(t, 43, 0.12)] } 
    : !on ? atPie(t) : standing(pip, t));
  /** The other side of the kitchen: nose at the height of a pie. */
  const FAR: Place = { x: 0.62, z: 2.10, yaw: 0.30 }, atPie = (t: number): ActorPose => { A.root.position.set(FAR.x, FLOOR, FAR.z); A.root.rotation.y = FAR.yaw; const s = standing(pip, t), toe = smooth(wander(t, 71, 0.12) * 3 - 0.4), sniff = Math.max(0, Math.sin(t * 5.5)) * toe, y = H(0.928); return { ...s, hips: [s.hips![0], s.hips![1] + 0.022 * toe, 0.03 * toe], lean: 0.10 + 0.12 * toe, bend: 0.12, look: [0.30 + 0.55 * wander(t, 72, 0.11) * (1 - toe), 0.12 + 0.18 * toe - 0.06 * sniff, 0.10 * wander(t, 73, 0.1)], shrug: 0.15 * sniff, ...grab(A, 'left', [0.84, y, 2.40], { point: [-0.2, 0, 1], palm: [0, -1, 0], grip: 0.4, depth: 0.015, along: 0.07 }), ...grab(A, 'right', [0.60, y, 2.42], { point: [0.2, 0, 1], palm: [0, -1, 0], grip: 0.4, depth: 0.015, along: 0.07 }) }; };
  let pipTask = '';
  const stir: Task = {
    id: 'stir', dur: 11, weight: 4, can: () => !held.spoon,
    play(u, t) {
      const k = during(u, 0.2, 10.8, 0.5), w = u * mix(4.2, 7.5, smooth((u - 4) / 4)), c = Math.cos(w), s = Math.sin(w); let p = rim(small(t, { lean: 0.14, bend: 0.20 })); const foot: V3 = [BOWL[0] + 0.040 * c, TT + 0.055, BOWL[2] + 0.040 * s], top: V3 = [foot[0] - 0.05 + 0.02 * c, TT + 0.225, foot[2] + 0.02 + 0.02 * s];
      p = over(p, grab(A, 'right', top, { point: [0.45, -0.35, 0.8], palm: [0.5, -0.5, 0], grip: 0.75, depth: 0.02, along: 0.06, elbow: [-1, -0.2, -0.1] }), k); held.spoon = () => { K.spoon.position.set(...foot); K.spoon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmp.set(top[0] - foot[0], top[1] - foot[1], top[2] - foot[2]).normalize()); };
      p.twist = 0.08 * c * k; p.shrug = 0.12 * k; const glance = during(u, 5.0, 6.8, 0.4); p.look = [0.05 * c + 0.45 * glance, 0.42 - 0.3 * glance, 0.06 * s]; return { p, f: { smile: 0.35 + 0.5 * glance, oh: 0.3 * during(u, 8, 9.5, 0.3) } };
    }, done() { held.spoon = null; },
  };
  /** A finger in the bowl, a look over at her, and quickly in. */
  const lick: Task = {
    id: 'lick', dur: 7, weight: 2.6,
    play(u, t) { let p = rim(small(t, { lean: 0.12, bend: 0.18 })); A.pose(p); const m = A.mouth(new THREE.Vector3()), dip: V3 = [BOWL[0] - 0.02, TT + 0.075, BOWL[2] + 0.02], q = track(u, [[1.9, 0], [2.7, 1], [4.4, 1], [5.2, 0]]), at = lerp3(dip, [m.x + 0.02, m.y - 0.01, m.z + 0.005], q), sly = during(u, 0.4, 1.9, 0.3);
      p = over(p, grab(A, 'right', at, { point: [0.35 + 0.3 * q, -0.55 + 0.9 * q, 0.75 - 0.75 * q], palm: [0.4, -0.5 * (1 - q), -0.6 * q], grip: 0.55, depth: 0.0, along: 0.105, elbow: [-1, -0.5, 0] }), during(u, 0.5, 5.4, 0.5)); p.look = [mix(-0.30, 0, q) - 0.25 * sly, mix(0.38, -0.02, q) - 0.3 * sly, 0.12 * during(u, 3.2, 5, 0.4)]; return { p, f: { oh: 0.6 * during(u, 2.3, 3.0, 0.2), smile: during(u, 3.4, 6.6, 0.4), blink: during(u, 3.2, 4.4, 0.25) } }; },
  };
  const watch: Task = { id: 'watch', dur: 6.5, weight: 2.5, play(u, t) { const k = during(u, 0.2, 6.2, 0.7); let p = rim(small(t, { lean: 0.05, bend: 0.10 })); p.twist = 0; p.look = [-1.05 * k, 0.15, -0.08 * k]; p.twist = -0.35 * k; const hop = during(u, 3.4, 4.8, 0.3); p.hips = [p.hips![0], p.hips![1] - 0.02 * hop * Math.abs(Math.sin(u * 9)), 0]; return { p, f: { smile: 0.5 * k, oh: 0.6 * during(u, 1.4, 2.8, 0.3) } }; } };
  // the plane: up, round the kitchen, home
  const plane = (() => { const g = kit.keep(new THREE.BufferGeometry()), v = [[0, 0, 0.13], [-0.075, 0.012, -0.09], [-0.006, 0, -0.09], [0, 0, 0.13], [0.006, 0, -0.09], [0.075, 0.012, -0.09], [0, 0, 0.13], [0, -0.035, -0.09], [0, 0, -0.09]]; g.setFromPoints(v.map((q) => new THREE.Vector3(...(q as V3)))); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.9, side: THREE.DoubleSide })); kit.ambient(m, cube, 0.2); m.visible = false; m.frustumCulled = false; root.add(m); return m; })();
  plane.name = 'paper-plane';
  const hopOff = (down: boolean) => pip.perform(0.75, (u, t): Frame => { const k = smooth(u / 0.7), q = down ? k : 1 - k, base = standing(pip, t); const x = mix(PIP.x, STEP.x, q), z = mix(PIP.z, STEP.z, q), y = FLOOR + sp.y * (1 - smooth((q - 0.25) / 0.6)) + 0.05 * Math.sin(PI * q); const p: ActorPose = { ...base, lean: 0.12 * Math.sin(PI * q), leftHand: [0.30, 0.85, 0.05], rightHand: [-0.30, 0.85, 0.05] }; p.leftFoot = [0.08, 0.05 * Math.sin(PI * q), 0.06 * Math.sin(PI * q)]; p.rightFoot = [-0.08, 0.02 * Math.sin(PI * q), -0.05 * Math.sin(PI * q)]; return { x, z, y, yaw: PI / 2, pose: p }; }, down ? STEP : PIP);
  const fly = () => {
    claim('pip', ['pip', 'lane']); let off = () => {}; const t0 = { v: 0 };
    hopOff(true).next(() => { t0.v = now; off = pip.wear((p, t) => ({ ...p, rightHand: [-0.20 + 0.05 * Math.sin((t - t0.v) * 2.1), 1.26 + 0.08 * Math.sin((t - t0.v) * 2.9), 0.18], rightPoint: [0, 0.4, 1], rightPalm: [0.9, 0, 0], rightGrip: 0.6, rightElbow: [-1, -0.2, 0], leftHand: [0.36, 0.98, 0.0], leftPoint: [0.8, -0.1, 0.3], leftPalm: [0, -1, 0], leftGrip: 0.1, tip: 0.10 * Math.sin((t - t0.v) * 2.1) }), 0.3); planeOn = true; })
      .walk({ to: { x: -0.95, z: -1.42, yaw: -PI / 2 }, via: [[0.2, -1.35]], speed: 1.45 }).walk({ to: { x: -1.75, z: -1.75 }, speed: 1.2 }).walk({ via: [[-2.0, -1.35], [-1.4, -1.25]], to: { x: 0.45, z: -1.25, yaw: PI / 2 }, speed: 1.5 })
      .next(() => { off(); planeOn = false; }); hopOff(false).next(() => release('pip'));
  };
  let planeOn = false;

  // ------------------------------------------------ who does what next
  const claim = (id: string, names: string[]) => busy.claim(`life:${id}`, names), release = (id: string) => busy.release(`life:${id}`);
  let granTask = '', lastG = '', lastP = '';
  const doing = (me: Person, id: string, names: string[], q: Task) => { claim(id, names); me.wait(q.dur, (u, t) => q.play(u, t).p, (u, t) => q.play(u, t).f ?? {}).next(() => { q.done?.(); release(id); if (id === 'gran') granTask = ''; else pipTask = ''; }); };
  gran.idle = (me) => {
    if (!on || !busy.free(['grandma']) || busy.wanted.has('grandma') || rnd() < 0.25) { me.loiter(1.2 + 2 * rnd()); return; }
    const small = [brow, game, taste, sink].filter((q) => q.id !== lastG && (q.can?.() ?? true) && !(q === taste && (!busy.free(['bowl']) || busy.wanted.has('pip')))); let q: Task | null = null;
    if (rnd() < 0.62) { if (stage === 0) q = kneaded ? roll : knead; else if (stage === 1) q = cut; else if (stage === 2) q = toTray; else if (stage === 3) { if (busy.free(['tray'])) { lastG = 'bake'; bake(); return; } } else if (left() <= 2 || now - steamAt > 75) { stage = 0; kneaded = 0; baked = 0; flat = 0; for (let i = 0; i < COOKIES; i++) where[i] = 'none'; } }
    if (!q) { let w = rnd() * small.reduce((a, x) => a + x.weight, 0); q = small.find((x) => (w -= x.weight) <= 0) ?? null; } if (!q) { me.loiter(1.5); return; }
    if (q === knead) kneaded = 1; lastG = granTask = q.id; doing(me, 'gran', q === taste ? ['grandma', 'bowl'] : ['grandma'], q);
  };
  pip.idle = (me) => {
    if (!on || !busy.free(['pip']) || busy.wanted.has('pip') || rnd() < 0.25) { me.loiter(1 + 2 * rnd()); return; }
    if (lastP !== 'plane' && rnd() < 0.16 && busy.free(['lane'])) { lastP = 'plane'; fly(); return; }
    const all = [stir, lick, watch].filter((q) => q.id !== lastP && (q.can?.() ?? true) && (q === watch || busy.free(['bowl']))); let w = rnd() * all.reduce((a, x) => a + x.weight, 0); const q = all.find((x) => (w -= x.weight) <= 0); if (!q) { me.loiter(1.5); return; } lastP = pipTask = q.id; doing(me, 'pip', q === watch ? ['pip'] : ['pip', 'bowl'], q);
  };
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;

  // ------------------------------------------------ gags
  const take = () => { gran.held = pip.held = true; }, give = () => { gran.stop(); pip.stop(); gran.place = { ...GRAN }; pip.place = { ...PIP }; gran.held = pip.held = false; A.root.position.y = H(sp.y); };
  const showG = (p: ActorPose, f: Face = {}) => gran.show({ ...GRAN, pose: p, face: f }, now), showP = (p: ActorPose, f: Face = {}, y = sp.y, at: Place = PIP) => pip.show({ ...at, y: H(y), pose: p, face: f }, now);

  /** Pip fights a sneeze and wins. Somebody else loses. */
  const sneeze: Gag = {
    id: 'sneeze', duration: 19, side: -1, cues: ['miss', 'twenty'], uses: ['grandma', 'pip', 'bowl', 'cat'],
    play(t) {
      take(); const T = 9.6, tap = during(t, 1.0, 3.0, 0.3), pat = Math.max(0, Math.sin(t * 9)) * tap; let g = onTable(work(now, { lean: 0.10, bend: 0.16 })); let p = rim(small(now, { lean: 0.08, bend: 0.12 })), gf: Face = { smile: 0.3 }, pf: Face = { smile: 0.4 };
      // she pats the flour bag; it breathes out
      g = over(g, grab(G, 'left', [1.43, TT + 0.155 + 0.05 * pat, -1.765], { point: [-0.2, -0.4, 0.9], palm: [0, -1, 0], grip: 0.15, depth: 0.01 }), during(t, 0.4, 3.4, 0.4)); g.look = [0.25 * during(t, 0.4, 3.4, 0.5), 0.40, 0];
      // he: one, two, three ... finger under the nose ... no
      const ah = Math.max(during(t, 3.6, 4.4, 0.3) * 0.5, during(t, 4.7, 5.5, 0.3) * 0.8, during(t, 5.8, 7.2, 0.35)), hold = during(t, 6.5, 8.2, 0.25), phew = during(t, 8.0, 9.4, 0.4); p.look = [0.1, 0.10 - 0.55 * ah + 0.15 * phew, 0]; p.bend = 0.12 - 0.22 * ah; p.shrug = 0.6 * ah; pf = { oh: 0.9 * ah, blink: ah, smile: 0.7 * phew };
      A.pose(p); const m = A.mouth(new THREE.Vector3()); p = over(p, grab(A, 'right', [m.x + 0.005, m.y + 0.022, m.z], { point: [1, 0.1, 0.1], palm: [0, -0.3, -1], grip: 0.5, depth: 0.012, along: 0.10, elbow: [-0.8, -0.6, 0.2] }), hold);
      // she shields her dough with her whole self, then relaxes, and then it is her
      const guard = during(t, 4.6, 8.4, 0.4); g.lean = 0.10 + 0.20 * guard; g.bend = 0.16 + 0.14 * guard; g = over(g, { ...flatHand('left', [DOUGH[0] + 0.09, TT + 0.13, DOUGH[2]], 0.5), ...flatHand('right', [DOUGH[0] - 0.09, TT + 0.13, DOUGH[2]], 0.5) }, guard); g.look = [mix(g.look![0], -0.85, guard), mix(g.look![1], 0.10, guard), 0]; gf = { oh: 0.7 * guard, smile: 0.8 * during(t, 8.2, 9.2, 0.3) };
      const inh = track(t, [[9.0, 0], [T - 0.08, 1]]) * (t < T ? 1 : 0), out = during(t, T - 0.06, T + 0.7, 0.1); g.look = [g.look[0] * (1 - inh) * (1 - out), g.look[1] - 0.6 * inh + 0.5 * out, 0]; g.bend! += -0.20 * inh + 0.50 * out; g.lean! += 0.18 * out; g.shrug = 0.7 * inh; if (inh > 0.05 || out > 0) gf = { oh: inh, blink: 1 };
      const jump = during(t, T, T + 0.9, 0.1); if (jump) { p.shrug = jump; p.lean = -0.10 * jump; p.look = [0.2, 0.05, 0]; pf = { oh: jump, blink: 1 }; if (t < T + 0.1) catFlinch(); }
      // the cloud, and what stands there when it has gone
      const c = t - T, wh = c > 0.15 ? 1 - smooth((t - 15.2) / 3.2) : 0; white.gran(wh * 0.95); white.pip(wh);
      if (c > 0 && c < 5.2) { K.flour.show(true); for (let i = 0; i < 46; i++) { const a = i * 2.399, r = 0.25 + 0.75 * ((i * 0.618) % 1), e = 1 - Math.exp(-c * 3.2), rise = 0.10 * c * ((i % 5) / 4); K.flour.set(i, 1.16 + Math.cos(a) * r * 0.62 * e - 0.10 * e, TT + 0.18 + (0.55 * ((i * 0.37) % 1) - 0.08) * e + rise, -1.66 + Math.sin(a) * r * 0.24 * e + 0.12 * e, (0.18 + 0.55 * e) * (0.7 + 0.5 * ((i * 0.77) % 1)), 0.5 * Math.min(1, c * 14) * (1 - smooth((c - 0.7) / 3.6))); } }
      else if (tap > 0.05) { K.flour.show(true); for (let i = 0; i < 46; i++) { const q = ((t * 0.55 + i / 46) % 1); K.flour.set(i, 1.40 - 0.42 * q + 0.03 * Math.sin(i * 5), TT + 0.17 + 0.12 * Math.sin(q * 3) + 0.03 * Math.cos(i * 3), -1.75 + 0.12 * q, 0.05 + 0.13 * q, i < 26 ? 0.22 * tap * (1 - q) : 0); } } else K.flour.show(false);
      const still = during(t, 11.0, 13.6, 0.4), fun = during(t, 13.4, 18.6, 0.6); if (c > 0.9) { g = onTable(work(now, { lean: 0.04, bend: 0.10 })); g.look = [track(t, [[11.8, 0], [12.4, -0.85], [18, -0.85], [18.8, 0]]), 0.12, 0]; p = rim(small(now, { lean: 0.04, bend: 0.08 })); p.look = [track(t, [[12.0, 0], [12.7, -0.35], [18, -0.35], [18.8, 0]]), track(t, [[11, 0.05], [12.7, -0.20], [18, -0.15], [18.8, 0.1]]), 0]; const bl = Math.max(during(t, 11.2, 11.45, 0.1), during(t, 11.65, 11.9, 0.1)); gf = { oh: 0.5 * still * (1 - fun), blink: bl, laugh: fun }; pf = { oh: 0.6 * still * (1 - fun), blink: during(t, 11.35, 11.6, 0.1), laugh: fun }; g = laughing(g, t, 4, fun * 0.9); p = laughing(p, t, 9, fun); }
      showG(g, gf); showP(p, pf);
    },
    reset() { white.gran(0); white.pip(0); K.flour.show(false); clear(); give(); },
  };

  /** Eight cookies, one spoon, and a hand from below. Later in the match it is a different hand. */
  let heists = 0; const FRONT: Place = { x: 1.26, z: -0.97, yaw: PI }, sneakIn = planWalk({ from: STEP, to: FRONT, via: [[0.85, -1.0]], speed: 0.45, width: 0.075, stride: 0.72 }), sneakOut = planWalk({ from: FRONT, to: { ...STEP, yaw: PI / 2 }, via: [[0.85, -1.0]], speed: 0.8, width: 0.075, stride: 0.75 });
  const step = (q: number): Frame => { const base = standing(pip, now); const x = mix(PIP.x, STEP.x, q), z = mix(PIP.z, STEP.z, q); return { x, z, yaw: PI / 2, y: FLOOR + sp.y * (1 - smooth((q - 0.25) / 0.6)) + 0.05 * Math.sin(PI * q), pose: { ...base, lean: 0.12 * Math.sin(PI * q) } }; };
  const heist: Gag = {
    id: 'cookie-heist', duration: 27, side: -1, cues: ['twenty', 'win'], uses: ['grandma', 'pip', 'lane', 'tray', 'bowl'], ready: () => stage === 4 && left() >= 4,
    play(t) {
      take(); const wise = heists % 2 === 1, n = where.findIndex((w) => w === 'tray'), i = pick, goal = slot(i); void n; special.clear();
      const inT = 0.8 + sneakIn.duration, W = inT + 0.3; // he is in place about here
      const try1 = track(t, [[W + 0.5, 0], [W + 1.4, 0.9], [W + 1.62, 0.9], [W + 1.72, 0, easeOut]]), try2 = track(t, [[W + 3.2, 0], [W + 3.8, 0.45], [W + 4.2, 0.45], [W + 4.9, 0.95], [W + 5.12, 0.95], [W + 5.22, 0, easeOut]]), G0 = W + 8.6, got = track(t, [[G0, 0], [G0 + 0.8, 1], [G0 + 1.0, 1], [G0 + 1.7, 0.0]]), hit = Math.max(during(t, W + 1.45, W + 1.95, 0.12), during(t, W + 4.95, W + 5.45, 0.12));
      // grandma reads the ceiling. The spoon knows where to go
      let g = onTable(work(now, { lean: 0.03, bend: 0.10 })); g.look = [track(t, [[W + 1.7, 0.05], [W + 2.2, 0.1], [W + 5.6, 0.1], [W + 6.4, 0.45], [G0 - 0.4, 0.45], [G0 + 0.2, -0.55], [G0 + 2.4, -0.55], [G0 + 3.0, 0.2]]), track(t, [[W + 5.6, 0.0], [W + 6.4, 0.38], [G0 - 0.4, 0.40], [G0 + 0.2, -0.30], [G0 + 2.4, -0.30], [G0 + 3.0, 0.15]]), 0.10 * Math.sin(t * 2.6)];
      const spoonHand = lerp3([1.62, TT + 0.20, -1.80], [goal[0] - 0.02, TT + 0.055, goal[2] - 0.17], hit); g = over(g, grab(G, 'left', spoonHand, { point: [-0.1, -0.2, 1], palm: [-0.9, -0.3, 0], grip: 0.7, depth: 0.02, elbow: [1, -0.5, -0.1] }), during(t, 1.0, G0 + 3.4, 0.6));
      held.spoon = during(t, 1.2, G0 + 3.2, 0.3) > 0.6 ? () => { const h = G.world('finger2-2_L', new THREE.Vector3()).lerp(G.world('finger1-3_L', tmp), 0.5); const d = new THREE.Vector3(-0.05, 0.75 - 1.0 * hit, 0.55).normalize(); K.spoon.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d); K.spoon.position.copy(h).addScaledVector(d, 0.25); } : null;
      // and in the end she pushes the tray his way
      const shove = track(t, [[W + 6.8, 0], [W + 7.8, 1]]); tray.z = TRAY[2] + 0.055 * shove * (1 - smooth((t - 24.5) / 1.5)); g = over(g, flatHand('right', [TRAY[0] - 0.13, TT + 0.02, tray.z - 0.10], 0.6), during(t, W + 6.4, W + 8.2, 0.4)); const kind = during(t, W + 6.4, G0 + 4, 0.6);
      // Pip
      const outT = G0 + 5.0, low = during(t, 1.2, G0 + 2.4, 0.8); let f: Frame, pf: Face = {};
      if (t < 0.8) f = step(smooth(t / 0.75)); else if (t < inT) f = pip.gait(sneakIn.at(t - 0.8)); else if (t < outT) f = { ...FRONT, y: FLOOR, pose: standing(pip, now) }; else if (t < outT + sneakOut.duration) f = pip.gait(sneakOut.at(t - outT)); else f = step(1 - smooth((t - outT - sneakOut.duration) / 0.75));
      f.y ??= FLOOR; let p = f.pose; const hip = p.hips!; p = { ...p, hips: [hip[0], hip[1] - 0.29 * low, hip[2] - 0.07 * low], lean: (p.lean ?? 0) + 0.32 * low, bend: (p.bend ?? 0) + 0.30 * low, look: [-0.35 * low, -0.45 * low, 0] };
      if (t >= inT && t < outT) { // eyes over the edge between tries; at the end he turns round to you with it
        A.root.position.set(FRONT.x, FLOOR, FRONT.z); const round = track(t, [[G0 + 1.8, 0], [G0 + 2.6, PI], [outT - 0.5, PI], [outT, 0]]); f.yaw = FRONT.yaw + round; A.root.rotation.y = f.yaw; const peep = during(t, W + 2.3, W + 3.1, 0.25) + during(t, W + 5.9, W + 8.6, 0.4); p.hips = [p.hips![0], p.hips![1] + 0.12 * peep, p.hips![2]];
        const reach = Math.max(try1, try2, got), ouch = Math.max(during(t, W + 1.7, W + 2.5, 0.12), during(t, W + 5.2, W + 6.0, 0.12)), at = lerp3([goal[0] - 0.05, TT - 0.12, TABLE.z + TABLE.d / 2 + 0.07], [goal[0], TT + 0.035, slot(i)[2] + 0.02], reach); at[1] += 0.05 * Math.sin(PI * Math.min(1, reach)) + 0.012 * Math.abs(Math.sin(t * 16)) * during(t, W + 4.2, W + 4.9, 0.15);
        if (reach > 0 && got <= 0 || t < G0 + 1.6) p = over(p, grab(A, 'right', at, { point: [-0.45, -0.1 - 0.3 * reach, 1], palm: [0, -1, 0], grip: 0.35, depth: 0.012, along: 0.09, elbow: [-1, -0.1, -0.2] }), Math.min(1, reach * 6)); p = over(p, { rightHand: [-0.05, 0.85, 0.20], rightPoint: [0.6, 0.6, 0.2], leftHand: [0.05, 0.86, 0.22], leftPoint: [-0.6, 0.6, 0.2], rightPalm: [0.5, 0, -0.8], leftPalm: [-0.5, 0, -0.8] }, ouch); pf = { oh: ouch };
        if (t > G0 + 1.7) { A.pose(p); const m = A.mouth(new THREE.Vector3()), bite = during(t, G0 + 2.8, outT - 0.2, 0.4); const dir = f.yaw; p = over(p, grab(A, 'right', [m.x + Math.sin(dir) * 0.03, m.y - 0.02 - 0.13 * (1 - bite), m.z + Math.cos(dir) * 0.03], { point: [0.6, 0.55, 0.1], palm: [0.4, 0, -0.9], grip: 0.5, depth: 0.0, along: 0.10, elbow: [-0.9, -0.8, 0.1] }), smooth((t - G0 - 1.7) / 0.6)); p.look = [0, -0.05, 0.10 * Math.sin(t * 3) * bite]; pf = { smile: 1, oh: 0.3 * bite * Math.abs(Math.sin(t * 8)) }; p.shrug = 0.3 * bite; }
      } else A.root.position.y = f.y;
      pip.show({ ...f, pose: p, face: pf }, now); showG(g, { smile: 0.5 * kind + 0.3, oh: 0.35 * during(t, 1.0, W + 6, 0.4) * (0.5 + 0.5 * Math.sin(t * 2.6)), laugh: 0.6 * during(t, G0 + 3.0, G0 + 5.5, 0.5) });
      // the cookie: his after all; and if she is wise to it this time, she has one too
      if (t > G0 + 0.85) { if (t < outT - 0.6) { const h = A.world('finger2-3_R', new THREE.Vector3()).lerp(A.world('finger1-3_R', tmp), 0.5); special.set(i, [h.x, h.y - 0.004, h.z]); } else where[i] = 'none'; }
      if (wise && t > outT) { const j = where.findIndex((w, q) => w === 'tray' && q !== i); if (j >= 0) { const u = t - outT, up = track(u, [[0.3, 0], [0.9, 1]]), m = G.mouth(new THREE.Vector3()), r = track(u, [[1.0, 0], [2.0, 1]]); const at = lerp3(slot(j), [m.x, m.y - 0.02, m.z + 0.03], r); g = over(g, grab(G, 'right', at, { point: [0.5, 0.4 * r - 0.3, 0.6], palm: [0.4, -0.6 * (1 - r), -0.7 * r], grip: 0.5, depth: 0, along: 0.10, elbow: [-1, -0.5, 0] }), up); g.look = [-0.4 * during(u, 0.2, 1.4, 0.3), 0.15, 0]; showG(g, { smile: 1 }); if (u > 0.9 && u < 4.2) { const h = G.world('finger2-3_R', new THREE.Vector3()).lerp(G.world('finger1-3_R', tmp), 0.5); special.set(j, [h.x, h.y, h.z]); } if (u >= 4.2) where[j] = 'none'; } }
    },
    reset() { heists++; pick = 4 + ((pick + 1) % 4); tray.z = TRAY[2]; if (where[pick] !== 'tray') pick = Math.max(0, where.lastIndexOf('tray')); clear(); give(); },
  };
  let pick = 6;

  root.userData['cook'] = { get stage() { return stage; }, get gran() { return granTask; }, get pip() { return pipTask; }, get left() { return left(); }, get plane() { return planeOn; }, get tray() { return !!trayIn; }, fresh() { stage = 4; baked = 1; for (let i = 0; i < COOKIES; i++) where[i] = 'tray'; steamAt = now; } };
  return {
    gran, pip, props: K, gags: [sneeze, heist], white,
    show(v) { on = v; K.table.visible = v; for (const o of [K.dough.mesh, K.pin, K.cutter, K.tray, K.cookies, K.bowl, K.spoon, K.stool]) o.visible = v; pip.stop(); gran.stop(); pip.held = gran.held = false; for (const id of ['gran', 'pip']) release(id); trayIn = null; tray.x = TRAY[0]; tray.y = TT; tray.z = TRAY[2]; tray.yaw = 0; clear(); planeOn = false; pip.place = v ? { ...PIP } : { ...FAR }; gran.place = { ...GRAN }; A.root.position.y = v ? H(sp.y) : FLOOR; if (!v) { K.flour.show(false); K.steam.show(false); plane.visible = false; } },
    cue(k) { if (on) gran.react(k); pip.react(k); },
    update(dt, t, calm) {
      if (!on) { now = t; pip.update(dt * (calm ? 0.75 : 1), t); return; }
      now = t; const d = dt * (calm ? 0.75 : 1); pip.held ||= false;
      gran.update(d, t); pip.update(d, t); if (!pip.held && Math.abs(pip.place.x - PIP.x) < 0.01 && pip.place === PIP) A.root.position.y = H(sp.y);
      if (granTask !== 'taste' && pipTask === 'watch' && rnd() < 0.002) pip.look(catLook()); else if (rnd() < 0.01) pip.look(null);
      things();
      const s = t - steamAt, st = stage === 4 && s < 45 ? during(s, 0, 45, 6) : 0; K.steam.show(st > 0.01); if (st > 0.01) for (let i = 0; i < 16; i++) { const q = (t * 0.22 + i / 16) % 1; K.steam.set(i, tray.x + 0.10 * Math.sin(i * 5) + 0.05 * Math.sin(t * 0.9 + i + q * 4) * q, tray.y + 0.03 + 0.42 * q, tray.z + 0.06 * Math.cos(i * 3), 0.05 + 0.16 * q, 0.10 * st * Math.sin(PI * q)); }
      plane.visible = planeOn; if (planeOn) { const h = A.world('finger2-2_R', new THREE.Vector3()).lerp(A.world('finger1-3_R', tmp), 0.5); plane.position.copy(h).add(tmp.set(0, 0.025, 0)); plane.rotation.set(-0.15 + 0.2 * Math.sin(t * 2.9), A.root.rotation.y, 0.35 * Math.sin(t * 2.1), 'YXZ'); }
    },
  };
}
