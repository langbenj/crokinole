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
import type { PetHand } from './petting.ts';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** What the wrist may do, radians: bend toward the palm, bend back, and sideways. Past this a hand looks broken, so the arm comes round instead. */
const WRIST = { flex: 0.36, ext: 0.36, side: 0.19 } as const, EASE = 0.26;
/** Headings of the forearm: beside the board, with a disc in the hand, and the ends of what a leaning body reaches while shooting. */
const REST = -0.42, CARRY = -0.38, FROM_RIGHT = -1.05, FROM_LEFT = 0.7;
/** HandView plus: setLean keeps the shoulder under the player's moving head, light is the arm's own fill light. */
export interface PlayerHand extends HandView { readonly light: FaceLight; readonly rig: Rig; readonly arm: Arm; setLean(p: Pose): void; /** The palm away from the table, on something beside the chair: where, which way the fingers point, the back of the hand; k 0..1 how far he has reached. Seat frame of the hand (mirrored with it). */ setPet(p: PetHand | null): void; settle(seconds?: number): void; /** seconds from flick() until the nail meets the disc: a soft shot is a slower finger */ strikeAt(): number }

const LEVEL = 0.3, BENT = 2.6, ACROSS = 0.8;
/** The sleeve of the model ends open at the shoulder. This closes it: the rest of the upper arm, the round of the shoulder and a piece of the chest behind it, in the same cloth. */
function shoulder(rig: Rig, meshes: THREE.SkinnedMesh[]): THREE.Mesh | null {
  const sleeve = meshes.find((m) => (m.material as THREE.Material).name === 'sleeve'); if (!sleeve) return null;
  const S = rig.bind('upperarm_r'), ax = rig.bind('lowerarm_r').clone().sub(S).normalize(), P = sleeve.geometry.attributes.position!, U = sleeve.geometry.attributes.uv, M = new THREE.Matrix4().copy(rig.root.matrixWorld).invert().multiply(sleeve.matrixWorld);
  const pts: { t: number; p: THREE.Vector3; i: number }[] = []; let lo = 9; for (let i = 0; i < P.count; i++) { const p = v().fromBufferAttribute(P, i).applyMatrix4(M), t = p.clone().sub(S).dot(ax); lo = Math.min(lo, t); pts.push({ t, p, i }); }
  const ring = pts.filter((x) => x.t < lo + 0.012), c = v(); for (const x of ring) c.add(x.p); c.multiplyScalar(1 / ring.length); c.addScaledVector(ax, lo + 0.012 - c.clone().sub(S).dot(ax));
  let r = 0; for (const x of ring) { const d = x.p.clone().sub(c); d.addScaledVector(ax, -d.dot(ax)); r += d.length() / ring.length; }
  // how many repeats of the knit a metre has on the sleeve
  let k = 14; if (U && sleeve.geometry.index) { const I = sleeve.geometry.index, PP = P as THREE.BufferAttribute, UU = U as THREE.BufferAttribute, a = v(), b = v(), d = v(), ua = new THREE.Vector2(), ub = new THREE.Vector2(), uc = new THREE.Vector2(); let A = 0, B = 0; for (let i = 0; i + 2 < I.count; i += 3) { const [x, y, z] = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; a.fromBufferAttribute(PP, x).applyMatrix4(M); b.fromBufferAttribute(PP, y).applyMatrix4(M).sub(a); d.fromBufferAttribute(PP, z).applyMatrix4(M).sub(a); A += b.cross(d).length(); ua.fromBufferAttribute(UU, x); ub.fromBufferAttribute(UU, y).sub(ua); uc.fromBufferAttribute(UU, z).sub(ua); B += Math.abs(ub.cross(uc)); } if (A > 0) k = Math.sqrt(B / A); }
  const prof: [number, number][] = [[0, 0.995], [-0.03, 1.03], [-0.07, 1.10], [-0.11, 1.19], [-0.15, 1.27], [-0.19, 1.28], [-0.225, 1.14], [-0.25, 0.86], [-0.262, 0.45], [-0.266, 0.02]], seg = 40, side = v(1, 0, 0).addScaledVector(ax, -ax.x).normalize(), other = v().crossVectors(ax, side), pos: number[] = [], uv: number[] = [], idx: number[] = []; let run = 0, was = v();
  prof.forEach(([t, s], j) => { const q = v(0, 0, 0).addScaledVector(ax, t); q.x += r * s; if (j) run += q.distanceTo(was); was = q; for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, w = c.clone().addScaledVector(ax, t).addScaledVector(side, Math.cos(a) * r * s).addScaledVector(other, Math.sin(a) * r * s); pos.push(w.x, w.y, w.z); uv.push((i / seg) * Math.round(2 * Math.PI * r * k), run * k); if (j && i < seg) { const n = seg + 1, x = (j - 1) * n + i; idx.push(x, x + n, x + 1, x + 1, x + n, x + n + 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, sleeve.material); m.name = 'shoulder'; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.onBeforeRender = sleeve.onBeforeRender; rig.root.add(m); rig.root.updateWorldMatrix(true, true); rig.part('upperarm_r').bone.attach(m); return m;
}
export async function createHand(quality: Quality): Promise<PlayerHand> {
  const look = await handMaterials(quality), { model, meshes } = await loadPerson(`hand_${quality}`, look.byName, look.light);
  const root = new THREE.Group(); root.name = 'player-hand'; root.add(model);
  const rig = new Rig(root, model), arm = new Arm(rig, 'r', v(0, 0, -1)); // bind pose: arm straight up, palm to -z
  const upper = shoulder(rig, meshes); if (upper) meshes.push(upper as unknown as THREE.SkinnedMesh); const cap: { visible: boolean } = upper ?? { visible: false };
  arm.roll = { upper: 0.75, lower: 0.86, twist: 0.97 };
  const as = { place: new Spring(0, 18), aim: new Spring(0, 22), drag: new Spring(0, 30) }, on = new Spring(0, 11);
  const grip = new Spring(0, 13), held = v(0, 0.03, 0.3); let carrying = false, snap = 1, salt: number | null = null; let pet: PetHand | null = null; const salting = new Spring(0, 9); let salted = 0; /* how much the fingers hold a pinch instead of a disc */ const Qs = new THREE.Quaternion(), Ss = v(); let steady = false, calm = false;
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

  const shoulderAt = () => v(0.185 + lean.x * 0.8, 0.205 + (lean.y - 0.46) * 0.8, 0.725 + (lean.z - 0.66) * 0.8);

  function update(dt: number): void {
    dt = clamp(dt, 0, 0.1); time += dt; if (salt !== null) salted = salt; salting.step(salt !== null ? 1 : 0, dt);
    if (flickT >= 0) { flickT += dt * snap; if (flickT > FLICK.back) { flickT = -1; if (clearAim) { aim = null; clearAim = false; } } }
    if (aim) last = aim;
    const act = !!aim || carrying || flickT >= 0; if (carrying) last = { place: Math.atan2(held.x, held.z), aim: 0, drag: 0 };
    if (!act && on.x < 0.02) { as.place.snap(last.place); as.aim.snap(last.aim); }
    as.place.step(last.place, dt); as.aim.step(last.aim, dt); if (flickT < 0) as.drag.step(aim ? aim.drag : 0, dt);
    const k = smooth(on.step(act ? 1 : 0, dt, act ? 11 : 7));
    const gr = smooth(grip.step(carrying ? 1 : 0, dt, on.x < 0.05 ? 60 : 13)); if (on.x < 0.05) grip.snap(carrying ? 1 : 0);
    const w = rest.pos.clone().add(v(drift(time, 2) * 0.0015, 0, drift(time, 3) * 0.0015)), r0 = w.clone(), fw = rest.fwd.clone(), bk = rest.back.clone(), x = as.place.x; let shape: HandShape = rest.shape, load = 0, tr = 0, straight = 0, f: FlickPose | null = null;
    if (k > 0.001) {
      // near full power the wound-up finger starts to shake
      tr = (flickT < 0 ? Math.max(0, as.drag.x - 0.6) * 2.5 : 0) * 0.0009;
      // The forearm goes where the hand points, as far as a body can follow, and the hand is asked for once more from there.
      const a: AimPreview = { place: x, aim: as.aim.x, drag: as.drag.x }, D = discAt(x), at = gr > 0.001 ? held : D, home = shoulderAt(), far = smooth((Math.hypot(at.x - home.x, at.z - home.z) - 0.47) / 0.13);
      // near by the elbow is out to the side; the further he reaches, the more the whole arm lies in one line from the shoulder
      straight = far * k; const carryAt = lerp(CARRY + 0.15 * x, Math.atan2(at.x - home.x, home.z - at.z) - 0.1, far);
      let h = carryAt, flick: FlickPose | null = null; if (gr < 0.999) { const most = Math.min(FROM_LEFT, Math.atan2(D.x - home.x, home.z - D.z) + ACROSS - 0.2 * smooth((-x - 0.15) / 0.55)); /* a right arm comes from the right shoulder: for a shot to the right the hand turns, the elbow never goes round to the left of him */ let g = clamp(as.aim.x - x, FROM_RIGHT, most); for (let i = 0; i < 3; i++) { flick = flickPose(arm, a, flickT, from(g, D)); g = clamp(Math.atan2(flick.fwd.x, -flick.fwd.z), FROM_RIGHT, most); } h = g + (carryAt - g) * gr; }
      const sa = smooth(salting.x), disc = gr > 0.001 && sa < 0.999 ? carryPose(arm, held, from(carryAt, held), null) : null, pinch = gr > 0.001 && sa > 0.001 ? carryPose(arm, held, from(carryAt, held), salted) : null, hold = !pinch ? disc : !disc ? pinch : between(arm, disc, pinch, sa); f = !flick ? hold! : !hold ? flick : between(arm, flick, hold, gr);
      fw.lerp(f.fwd, k).normalize(); bk.lerp(f.back, k).normalize(); shape = mix(shape, f.shape, k); load = k * f.load; way.step(REST + (h - REST) * k, dt);
    } else way.step(REST, dt);
    // The hand follows the forearm within what a wrist does without looking bent; `at` keeps the fingertips on their mark whatever it does.
    // For shots to his right the little finger's side is over the rail: with the hand more level the nail stays low enough to meet the disc.
    if (f) bk.applyAxisAngle(fw, -LEVEL * smooth((as.aim.x - x - 0.05) / 0.4) * k * (1 - gr));
    const Q0 = arm.orient(fw, bk), Q = Q0.clone(), l = v(); let up = Math.asin(clamp(-fw.y, -1, 1)) - EASE;
    const place = (dip: number) => { l.copy(line(way.x, -dip)); holdTo(Q.copy(Q0), l); if (f) { w.copy(r0).lerp(f.at(Q), k); w.x += Math.sin(time * 83) * tr; w.y += Math.sin(time * 71) * tr + 0.05 * Math.sin(Math.PI * k) * (1 - 0.6 * gr); } };
    up = Math.min(0.09, up); if (straight > 0.01) up = lerp(up, Math.max(up, 0.13), straight); /* at full stretch the arm runs down in one line from the shoulder, no sagging elbow */ for (let i = 0; i < 24; i++, up += 0.03) { place(up); if (free(w, l)) break; }
    place(fresh ? (fresh = false, tilt.snap(up), up) : tilt.step(up, dt)); if (k < 0.995) w.y += arm.clearance(shape, Q, w, k > 0.9 ? ['index', 'thumb'] : []);
    // With something in his fingers the hand crosses the whole table. Where the wrist comes to one of its limits it must turn over, not jump: the fingertips stay on their mark meanwhile.
    { const loose = gr * k; if (loose < 0.02 || !f) steady = false; else { if (!steady) { steady = true; Qs.copy(Q); } const p0 = f.at(Q); Qs.slerp(Q, lerp(1, 1 - Math.exp(-dt * 11), smooth(loose * 3))); Q.copy(Qs); w.add(f.at(Q).sub(p0).multiplyScalar(k)); } }
    if (pet && pet.k > 0.001) { // down beside the chair, on the dog
      const g = smooth(pet.k), S = rig.part('upperarm_r').pos; S.set(lerp(0.185, 0.555, g), lerp(0.205, 0.215, g), lerp(0.725, 0.825, g)); const q = arm.orient(fw.lerp(pet.fwd, g).normalize(), bk.lerp(pet.back, g).normalize());
      // the mark is under the palm, or under the three long fingertips while they scratch; the wrist is held by the quiet shape, so the fingers are free to work
      const under = (H: THREE.Quaternion) => { const palm = arm.reach(pet!.mean, 'middle', H, 1).multiplyScalar(0.8).addScaledVector(arm.back.clone().applyQuaternion(H), -0.012); if (pet!.tips < 0.001) return palm; const tips = v(); for (const d of ['index', 'middle', 'ring']) tips.add(arm.reach(pet!.mean, d, H)); return palm.lerp(tips.multiplyScalar(1 / 3).addScaledVector(arm.back.clone().applyQuaternion(H), -0.004), pet!.tips); };
      const W = w.clone().lerp(P.copy(pet.at).sub(under(q)), g); W.y += 0.12 * Math.sin(Math.PI * g); W.x += 0.10 * Math.sin(Math.PI * g); holdTo(q, W.clone().sub(S).normalize()); W.lerp(P.copy(pet.at).sub(under(q)), g * g); /* what the wrist could not turn is made up for, so the fingers stay on him */
      cap.visible = g > 0.5; arm.solve(W, q, mix(shape, pet.shape, g), dt, null, 0.05, v(-0.1, 0.2, 0.95));
      for (let i = 0; i < 2; i++) { W.addScaledVector(P.copy(pet.at).sub(arm.wrist).sub(under(rig.delta('hand_r'))), g * g); arm.solve(W, q, mix(shape, pet.shape, g), 0, null, 0.05, v(-0.1, 0.2, 0.95)); } /* the joints had their say: now see where the hand really is, and bring it back on to him */ rig.commit(); for (const m of meshes) { const i = m.morphTargetDictionary?.['loaded']; if (i !== undefined) m.morphTargetInfluences![i] = 0; } return;
    }
    // Elbow behind the wrist on that line, shoulder as near its place under the eyes as the upper arm lets it be.
    const E = w.clone().addScaledVector(l, -arm.L2), S = rig.part('upperarm_r').pos, S0 = shoulderAt(); S0.y += Math.sin(time * 1.4) * 0.0012; { const left = smooth((0.02 - E.x) / 0.3) * (1 - straight); S0.y -= 0.22 * left; S0.z += 0.12 * left; } // with the elbow to the left the shoulder dips and stays behind him, out of his own sight
    // an elbow bends one way and not much past a right angle; beyond that the body comes along with the shoulder
    const s = S0.sub(E).normalize(), b0 = l.clone().negate(), ang = Math.acos(clamp(s.dot(b0), -1, 1)); if (ang > BENT) s.copy(b0).applyAxisAngle(v().crossVectors(b0, s).normalize(), BENT);
    if (!calm) { calm = true; Ss.copy(s); } Ss.lerp(s, lerp(1, 1 - Math.exp(-dt * 14), smooth(gr * k * 3))).normalize(); s.copy(Ss);
    S.copy(E).addScaledVector(s, arm.L1); cap.visible = false; // the round of the shoulder is only for the view beside the table; here it would hang before his eyes
    const n = w.clone().sub(S).normalize(), out = E.clone().sub(S); out.addScaledVector(n, -out.dot(n)).add(v(0.0016, -0.0015, 0.0004).multiplyScalar(1 + 70 * smooth(salting.x) * gr)); /* on the way across with the powder the arm passes through a straight line: the elbow keeps hanging down and out instead of whipping round */ arm.solve(w, Q, shape, dt, null, 0.05, out); rig.commit();
    for (const m of meshes) { const i = m.morphTargetDictionary?.['loaded']; if (i !== undefined) m.morphTargetInfluences![i] = clamp(load); }
  }
  const view: PlayerHand = {
    root, light: look.light, rig, arm,
    setAim(a) { if (a) { aim = { ...a }; clearAim = false; } else if (flickT >= 0) clearAim = true; else aim = null; },
    flick() { flickT = 0; snap = 0.55 + 0.45 * Math.sqrt(clamp(as.drag.x)); if (!aim) { aim = { ...last }; clearAim = true; } },
    /** The disc in his fingers, seat frame, or null when it is out of them. */
    setPinch(o) { salt = o; },
    setCarry(p) { carrying = !!p; if (p) { held.set(p.x, p.y, p.z); } },
    setIdle() { aim = null; flickT = -1; clearAim = false; }, setLean(p) { lean = headTransform(p); }, setPet(p) { pet = p; }, update, strikeAt: () => (0.017 + 0.013 * clamp(as.drag.x) + 0.004 * smooth((as.aim.x - as.place.x - 0.1) / 0.5)) / snap,
    settle(seconds = 1.5) { for (let t = 0; t < seconds; t += 1 / 30) update(1 / 30); },
    dispose() { for (const m of meshes) { m.geometry.dispose(); m.skeleton?.dispose(); } for (const m of Object.values(look.byName)) m.dispose(); for (const t of look.textures) t.dispose(); root.removeFromParent(); },
  };
  view.settle(0.4);
  return view;
}
