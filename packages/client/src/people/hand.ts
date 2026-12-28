/** The player's own right arm, seen from his own eyes. Seat-0 frame. The scene mirrors the root for left-handers. */
import * as THREE from 'three';
import { headTransform, type AimPreview, type Pose } from '@crok/shared';
import type { HandView, Quality } from '../contracts.ts';
import { Arm, SHAPES, mix, type HandShape } from './arm.ts';
import { between, carryPose, discAt, FLICK, flickPose, type FlickPose } from './aimpose.ts';
import { loadPerson } from './load.ts';
import { handMaterials, type FaceLight } from './materials.ts';
import { clamp, drift, lerp, smooth, solidAt, Spring, TABLE_HALF, TABLE_TOP } from './motion.ts';
import { Rig } from './rig.ts';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** What the wrist may do, radians: bend toward the palm, bend back, and sideways. Past this a hand looks broken, so the arm comes round instead. */
const WRIST = { flex: 0.36, ext: 0.36, side: 0.19 } as const, EASE = 0.26;
/** Headings of the forearm: beside the board, with a disc in the hand, and the ends of what a leaning body reaches while shooting. */
const REST = -0.42, CARRY = -0.38, FROM_RIGHT = -1.05, FROM_LEFT = 0.7;
/** HandView plus: setLean keeps the shoulder under the player's moving head, light is the arm's own fill light. */
export interface PlayerHand extends HandView { readonly light: FaceLight; readonly rig: Rig; readonly arm: Arm; setLean(p: Pose): void; /** 0 in the chair, 1 on the floor; side: which way, -1 left, 1 right */ setFall(f: number, side: number): void; /** The palm away from the table, on something beside the chair: where, which way the fingers point, the back of the hand; k 0..1 how far he has reached. Seat frame of the hand (mirrored with it). */ setPet(p: { at: THREE.Vector3; fwd: THREE.Vector3; back: THREE.Vector3; k: number } | null): void; settle(seconds?: number): void; /** seconds from flick() until the nail meets the disc: a soft shot is a slower finger */ strikeAt(): number }

const LEVEL = 0.3;
export async function createHand(quality: Quality): Promise<PlayerHand> {
  const look = await handMaterials(quality), { model, meshes } = await loadPerson(`hand_${quality}`, look.byName, look.light);
  const root = new THREE.Group(); root.name = 'player-hand'; root.add(model);
  const rig = new Rig(root, model), arm = new Arm(rig, 'r', v(0, 0, -1)); // bind pose: arm straight up, palm to -z
  arm.roll = { upper: 0.45, lower: 0.86, twist: 0.97 };
  const as = { place: new Spring(0, 18), aim: new Spring(0, 22), drag: new Spring(0, 30) }, on = new Spring(0, 11);
  const grip = new Spring(0, 13), held = v(0, 0.03, 0.3); let down = 0, side = 1; const HANG: HandShape = { ...SHAPES.drape, index: [34, 30, 16, 3], middle: [38, 32, 16, 0], ring: [40, 34, 17, 2], pinky: [42, 34, 18, 5] }; let carrying = false, snap = 1; const PALM: HandShape = { ...SHAPES.flat, index: [16, 14, 8, 5], middle: [15, 15, 8, 0], ring: [17, 16, 9, 4], pinky: [20, 17, 10, 9] }; let pet: { at: THREE.Vector3; fwd: THREE.Vector3; back: THREE.Vector3; k: number } | null = null;
  let aim: AimPreview | null = null, last: AimPreview = { place: 0, aim: 0, drag: 0 }, flickT = -1, clearAim = false, time = 0, lean = headTransform({ side: 0, forward: 0, rise: 0, yaw: 0 });
  /** Relaxed on the table, right of the board and clear of the rail. */
  const rest = { pos: v(0.318, TABLE_TOP + 0.034, 0.478), fwd: v(-0.45, -0.05, -0.89).normalize(), back: v(0.04, 0.99, -0.08).normalize(), shape: SHAPES.drape };

  /** Which way the forearm points: heading (0 = across the table, minus = from the right) and dip toward the hand. */
  const way = new Spring(REST, 12), tilt = new Spring(0, 14), T = new THREE.Quaternion(), P = v(), line = (h: number, up: number) => v(Math.sin(h) * Math.cos(up), Math.sin(up), -Math.cos(h) * Math.cos(up)); let fresh = true;
  /** Turns q into the nearest hand that a wrist on this forearm holds without looking bent. */
  function holdTo(q: THREE.Quaternion, l: THREE.Vector3): void {
    const g = arm.fwd.clone().applyQuaternion(q); q.premultiply(T.setFromUnitVectors(g, l)); const b = arm.back.clone().applyQuaternion(q), r = arm.radial.clone().applyQuaternion(q);
    const F = clamp(Math.atan2(-g.dot(b), g.dot(l)), -WRIST.ext, WRIST.flex), D = clamp(Math.asin(clamp(-g.dot(r), -1, 1)), -WRIST.side, WRIST.side);
    q.premultiply(T.setFromUnitVectors(l, l.clone().multiplyScalar(Math.cos(D) * Math.cos(F)).addScaledVector(b, -Math.cos(D) * Math.sin(F)).addScaledVector(r, -Math.sin(D)).normalize()));
  }
  const from = (h: number, p: THREE.Vector3) => p.clone().sub(line(h, 0).multiplyScalar(0.5)).setY(0.2);
  /** Is the whole forearm above board, rail and table, with this wrist and this line? */
  const free = (w: THREE.Vector3, l: THREE.Vector3) => { for (let i = 1; i <= 8; i++) { const t = i / 8; P.copy(w).addScaledVector(l, -arm.L2 * t); if (P.y < solidAt(P.x, P.z) + 0.034 + 0.016 * t) return false; } return true; };

  function update(dt: number): void {
    dt = clamp(dt, 0, 0.1); time += dt;
    if (flickT >= 0) { flickT += dt * snap; if (flickT > FLICK.back) { flickT = -1; if (clearAim) { aim = null; clearAim = false; } } }
    if (aim) last = aim;
    const act = !!aim || carrying || flickT >= 0; if (carrying) last = { place: Math.atan2(held.x, held.z), aim: 0, drag: 0 };
    if (!act && on.x < 0.02) { as.place.snap(last.place); as.aim.snap(last.aim); }
    as.place.step(last.place, dt); as.aim.step(last.aim, dt); if (flickT < 0) as.drag.step(aim ? aim.drag : 0, dt);
    const k = smooth(on.step(act ? 1 : 0, dt, act ? 11 : 7));
    const gr = smooth(grip.step(carrying ? 1 : 0, dt, on.x < 0.05 ? 60 : 13)); if (on.x < 0.05) grip.snap(carrying ? 1 : 0);
    const w = rest.pos.clone().add(v(drift(time, 2) * 0.0015, 0, drift(time, 3) * 0.0015)), r0 = w.clone(), fw = rest.fwd.clone(), bk = rest.back.clone(), x = as.place.x; let shape: HandShape = rest.shape, load = 0, tr = 0, f: FlickPose | null = null;
    if (k > 0.001) {
      // near full power the wound-up finger starts to shake
      tr = (flickT < 0 ? Math.max(0, as.drag.x - 0.6) * 2.5 : 0) * 0.0009;
      // The forearm goes where the hand points, as far as a body can follow, and the hand is asked for once more from there.
      const a: AimPreview = { place: x, aim: as.aim.x, drag: as.drag.x }, D = discAt(x), carryAt = CARRY + 0.15 * x;
      let h = carryAt, flick: FlickPose | null = null; if (gr < 0.999) { let g = clamp(as.aim.x - x, FROM_RIGHT, FROM_LEFT); for (let i = 0; i < 3; i++) { flick = flickPose(arm, a, flickT, from(g, D)); g = clamp(Math.atan2(flick.fwd.x, -flick.fwd.z), FROM_RIGHT, FROM_LEFT); } h = g + (carryAt - g) * gr; }
      const hold = gr > 0.001 ? carryPose(arm, held, from(carryAt, held)) : null; f = !flick ? hold! : !hold ? flick : between(arm, flick, hold, gr);
      fw.lerp(f.fwd, k).normalize(); bk.lerp(f.back, k).normalize(); shape = mix(shape, f.shape, k); load = k * f.load; way.step(REST + (h - REST) * k, dt);
    } else way.step(REST, dt);
    // The hand follows the forearm within what a wrist does without looking bent; `at` keeps the fingertips on their mark whatever it does.
    // For shots to his right the little finger's side is over the rail: with the hand more level the nail stays low enough to meet the disc.
    if (f) bk.applyAxisAngle(fw, -LEVEL * smooth((as.aim.x - x - 0.05) / 0.4) * k * (1 - gr));
    const Q0 = arm.orient(fw, bk), Q = Q0.clone(), l = v(); let up = Math.asin(clamp(-fw.y, -1, 1)) - EASE;
    const place = (dip: number) => { l.copy(line(way.x, -dip)); holdTo(Q.copy(Q0), l); if (f) { w.copy(r0).lerp(f.at(Q), k); w.x += Math.sin(time * 83) * tr; w.y += Math.sin(time * 71) * tr + 0.05 * Math.sin(Math.PI * k) * (1 - 0.6 * gr); } };
    up = Math.min(0.09, up); for (let i = 0; i < 24; i++, up += 0.03) { place(up); if (free(w, l)) break; }
    place(fresh ? (fresh = false, tilt.snap(up), up) : tilt.step(up, dt)); if (k < 0.995) w.y += arm.clearance(shape, Q, w, k > 0.9 ? ['index', 'thumb'] : []);
    if (pet && pet.k > 0.001) { // down beside the chair, on the dog
      const g = smooth(pet.k), S = rig.part('upperarm_r').pos; S.set(lerp(0.185, 0.08, g), lerp(0.205, 0.10, g), lerp(0.725, 1.02, g)); const q = arm.orient(fw.lerp(pet.fwd, g).normalize(), bk.lerp(pet.back, g).normalize()), palm = arm.reach(PALM, 'middle', q, 1).multiplyScalar(0.8).addScaledVector(pet.back, -0.012);
      const W = w.clone().lerp(P.copy(pet.at).sub(palm), g); W.y += 0.10 * Math.sin(Math.PI * g); W.x += 0.10 * Math.sin(Math.PI * g); holdTo(q, W.clone().sub(S).normalize()); arm.solve(W, q, mix(shape, PALM, g), dt, null, 0.05, v(0.1, -0.7, 0.8)); rig.commit(); for (const m of meshes) { const i = m.morphTargetDictionary?.['loaded']; if (i !== undefined) m.morphTargetInfluences![i] = 0; } return;
    }
    if (down > 0.001) { // off the chair: the arm goes down with the body, and the hand hangs on to the edge of the table
      const g = smooth(down * 2.2), b = smooth(down), S = rig.part('upperarm_r').pos, x = side * 0.48 * b + lean.x; S.set(lerp(0.185 + lean.x * 0.8, x + 0.17, b), lerp(0.205, -0.4, b), lerp(0.725, 0.84, b));
      const W = w.clone().lerp(P.set(clamp(x + 0.1, -0.48, 0.48), TABLE_TOP + 0.012, TABLE_HALF + 0.03), g); W.y += 0.09 * Math.sin(Math.PI * g); const q = arm.orient(fw.lerp(v(-0.12 * side, 0.3, -0.95), g).normalize(), bk.lerp(v(0, 0.95, 0.3), g).normalize());
      holdTo(q, W.clone().sub(S).normalize()); arm.solve(W, q, mix(shape, HANG, g), dt, null, 0.05, v(0.7, -0.6, 0.35)); rig.commit(); for (const m of meshes) { const i = m.morphTargetDictionary?.['loaded']; if (i !== undefined) m.morphTargetInfluences![i] = 0; } return;
    }
    // Elbow behind the wrist on that line, shoulder as near its place under the eyes as the upper arm lets it be.
    const E = w.clone().addScaledVector(l, -arm.L2), S = rig.part('upperarm_r').pos, S0 = v(0.185 + lean.x * 0.8, 0.205 + (lean.y - 0.46) * 0.8 + Math.sin(time * 1.4) * 0.0012, 0.725 + (lean.z - 0.66) * 0.8); S.copy(E).add(S0.sub(E).setLength(arm.L1));
    const n = w.clone().sub(S).normalize(), out = E.clone().sub(S); out.addScaledVector(n, -out.dot(n)).add(v(0.0016, -0.0015, 0.0004)); arm.solve(w, Q, shape, dt, null, 0.05, out); rig.commit();
    for (const m of meshes) { const i = m.morphTargetDictionary?.['loaded']; if (i !== undefined) m.morphTargetInfluences![i] = clamp(load); }
  }
  const view: PlayerHand = {
    root, light: look.light, rig, arm,
    setAim(a) { if (a) { aim = { ...a }; clearAim = false; } else if (flickT >= 0) clearAim = true; else aim = null; },
    flick() { flickT = 0; snap = 0.55 + 0.45 * Math.sqrt(clamp(as.drag.x)); if (!aim) { aim = { ...last }; clearAim = true; } },
    /** The disc in his fingers, seat frame, or null when it is out of them. */
    setCarry(p) { carrying = !!p; if (p) { held.set(p.x, p.y, p.z); } },
    setIdle() { aim = null; flickT = -1; clearAim = false; }, setLean(p) { lean = headTransform(p); }, setFall(f, s) { down = clamp(f); side = s; }, setPet(p) { pet = p; }, update, strikeAt: () => (0.017 + 0.013 * clamp(as.drag.x) + 0.004 * smooth((as.aim.x - as.place.x - 0.1) / 0.5)) / snap,
    settle(seconds = 1.5) { for (let t = 0; t < seconds; t += 1 / 30) update(1 / 30); },
    dispose() { for (const m of meshes) { m.geometry.dispose(); m.skeleton.dispose(); } for (const m of Object.values(look.byName)) m.dispose(); for (const t of look.textures) t.dispose(); root.removeFromParent(); },
  };
  view.settle(0.4);
  return view;
}
