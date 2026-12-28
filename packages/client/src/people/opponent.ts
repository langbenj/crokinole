/** The man across the table. Seat-0 frame: he sits at +z on x = 0 and faces -z; the scene turns him round for the far chair. */
import * as THREE from 'three';
import { HEAD_REST, headTransform, seatEffort, type AimPreview, type Pose } from '@crok/shared';
import type { Mood, PersonView, Quality } from '../contracts.ts';
import { Arm, SHAPES, mix, type Curl, type HandShape, type Thumb } from './arm.ts';
import { discAt, FLICK, flickPose, shotDir } from './aimpose.ts';
import type { BoneMap } from './bonemap.ts';
import { Face } from './face.ts';
import { loadPerson } from './load.ts';
import { manMaterials, type FaceLight } from './materials.ts';
import { CHAIR_Z, clamp, drift, FLOOR, rng, SEAT_TOP, smooth, Spring, TABLE_TOP } from './motion.ts';
import { Rig, turn } from './rig.ts';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), q = () => new THREE.Quaternion();
const AX = v(1), AY = v(0, 1), AZ = v(0, 0, 1);
const SPINE = ['pelvis', 'spine1', 'spine2', 'spine3', 'neck', 'head'] as const;
/** Share of the hip hinge, of the curl, and of roll and turn that each link takes. */
const HINGE = [0.62, 0.8, 0.95, 1.05, 1.0], CURL = [-0.55, -0.15, 0.35, 0.8, 1.15], ROLL = [0.42, 0.7, 0.95, 1.1, 0.95], TURN = [0.12, 0.35, 0.65, 1, 0.8];
/** Middle of the hips to the edge of the loaded cheek, and hip joint height over a loaded seat. */
const CHEEK = 0.13, HIP_H = 0.092;

type V3 = [number, number, number];
interface Hold { pos: V3; fwd: V3; back: V3; shape: HandShape; /** which way the elbow would like to hang, for his right side */ elbow?: V3 }
const T = TABLE_TOP;
/** Resting places for right hand and left hand. All clear of the rail (radius 0.401) and behind the table edge. */
const HOLDS: Record<string, { r: Hold; l: Hold }> = {
  folded: { r: { pos: [0.085, T + 0.085, 0.502], fwd: [-0.97, -0.17, -0.1], back: [-0.14, 0.98, -0.1], shape: SHAPES.drape }, l: { pos: [-0.045, T + 0.034, 0.507], fwd: [0.99, -0.02, -0.03], back: [0.03, 0.96, -0.25], shape: SHAPES.relaxed } },
  apart: { r: { pos: [0.27, T + 0.034, 0.52], fwd: [-0.8, -0.03, -0.6], back: [0.05, 0.99, -0.06], shape: SHAPES.drape, elbow: [0.5, -1, 0.1] }, l: { pos: [-0.265, T + 0.034, 0.523], fwd: [0.81, -0.03, -0.58], back: [-0.05, 0.99, -0.06], shape: SHAPES.relaxed, elbow: [0.5, -1, 0.1] } },
  chin: { r: { pos: [0.045, 0.205, 0.585], fwd: [-0.25, 0.93, -0.12], back: [0.25, 0.12, -0.96], shape: SHAPES.fist }, l: { pos: [0.03, T + 0.034, 0.495], fwd: [0.99, -0.02, -0.05], back: [0.03, 0.97, -0.2], shape: SHAPES.relaxed } },
  brace: { r: { pos: [0.27, T + 0.034, 0.52], fwd: [-0.8, -0.03, -0.6], back: [0.05, 0.99, -0.06], shape: SHAPES.drape, elbow: [0.5, -1, 0.1] }, l: { pos: [-0.335, T + 0.036, 0.505], fwd: [-0.22, -0.05, -0.97], back: [-0.06, 0.99, -0.05], shape: SHAPES.flat } },
  up: { r: { pos: [0.27, 0.13, 0.53], fwd: [-0.1, 0.95, -0.2], back: [0.35, 0.2, 0.9], shape: SHAPES.fist }, l: { pos: [-0.27, 0.13, 0.53], fwd: [0.1, 0.95, -0.2], back: [-0.35, 0.2, 0.9], shape: SHAPES.fist } },
  open: { r: { pos: [0.29, 0.02, 0.51], fwd: [0.18, 0.35, -0.9], back: [0.25, -0.86, -0.38], shape: SHAPES.relaxed }, l: { pos: [-0.29, 0.02, 0.51], fwd: [-0.18, 0.35, -0.9], back: [-0.25, -0.86, -0.38], shape: SHAPES.relaxed } },
};

/** Every number of a hand pose on its own spring, so any pose flows into any other. */
class HandSpring {
  private s: Spring[] = [];
  step(h: Hold, dt: number, omega: number): Hold {
    const f = [...h.pos, ...h.fwd, ...h.back, ...h.shape.index, ...h.shape.middle, ...h.shape.ring, ...h.shape.pinky, ...h.shape.thumb.flat()];
    if (!this.s.length) this.s = f.map((x) => new Spring(x));
    const a = f.map((x, i) => this.s[i]!.step(x, dt, omega)), c = (i: number) => a.slice(i, i + 4) as unknown as Curl;
    return { pos: a.slice(0, 3) as V3, fwd: a.slice(3, 6) as V3, back: a.slice(6, 9) as V3, shape: { index: c(9), middle: c(13), ring: c(17), pinky: c(21), thumb: [a.slice(25, 28), a.slice(28, 31), a.slice(31, 34)] as unknown as Thumb } };
  }
}

export interface OpponentOptions { file?: string; bones?: BoneMap }
/** PersonView plus what the scene or a test may want beyond it. */
export interface Opponent extends PersonView { readonly light: FaceLight; readonly face: Face; readonly rig: Rig; readonly eye: THREE.Vector3; readonly arms: { r: Arm; l: Arm }; settle(seconds?: number): void; hold(name: string | null): void }

export async function createOpponent(quality: Quality, o: OpponentOptions = {}): Promise<Opponent> {
  const look = await manMaterials(quality), { model, meshes } = await loadPerson(o.file ?? `man_${quality}`, look.byName, look.light);
  const root = new THREE.Group(); root.name = 'opponent';
  model.rotation.y = Math.PI; root.add(model); // files face +z
  const rig = new Rig(root, model, o.bones);
  if (rig.missing.length) throw new Error(`people: skeleton lacks ${rig.missing.join(', ')}`);
  const arms = { r: new Arm(rig, 'r', v(0, 0, -1)), l: new Arm(rig, 'l', v(0, 0, -1)) }, face = new Face(), rand = rng(7);
  const bind = SPINE.map((n) => rig.bind(rig.has(n) ? n : 'spine1').clone());
  const eyeBind = rig.has('eye_l') ? rig.bind('eye_l').clone().add(rig.bind('eye_r')).multiplyScalar(0.5) : bind[5]!.clone().add(v(0, 0.05, -0.1)); eyeBind.z -= 0.011;
  const hipDrop = bind[0]!.y - (rig.bind('thigh_l').y + rig.bind('thigh_r').y) / 2;

  let pose: Pose = { side: 0, forward: 0, rise: 0, yaw: 0 }, aim: AimPreview | null = null, last: AimPreview = { place: 0, aim: 0, drag: 0 }, mood: Mood = 'waiting', forced: string | null = null;
  let flickT = -1, time = 0, target: THREE.Vector3 | null = null, clearAim = false;
  const ps = { side: new Spring(0, 11), forward: new Spring(0, 11), rise: new Spring(0, 11), yaw: new Spring(0, 11) };
  const as = { place: new Spring(0, 14), aim: new Spring(0, 16), drag: new Spring(0, 22) };
  const hs = { r: new HandSpring(), l: new HandSpring() }, onDisc = new Spring(0, 9), chest = new Spring(0, 7), lift = new Spring(0, 9), reachR = new Spring(0, 8);
  const headYaw = new Spring(0, 7), headPitch = new Spring(0.2, 7), eyeYaw = new Spring(0, 75), eyePitch = new Spring(0, 75);
  const eye = v(), s = { a: 0.2, c: 0.35, r: 0 };
  let nextRest = 9, rest = 'folded', nextSacc = 0, nextLook = 3, lookUntil = 0, shift = 0; const sacc = v();

  const D = SPINE.map(q), Pn = SPINE.map(() => v()), tmp = v(), tq = q(), headQ = q();
  /** Stacks the spine for the three unknowns (hinge a, curl c, roll r) and returns where the eyes end up. */
  function stack(a: number, c: number, r: number, turnY: number, stretch: number): THREE.Vector3 {
    for (let i = 0; i < 5; i++) {
      D[i]!.setFromAxisAngle(AY, turnY * TURN[i]!).multiply(tq.setFromAxisAngle(AZ, -r * ROLL[i]!)).multiply(tq.setFromAxisAngle(AX, -(a * HINGE[i]! + c * CURL[i]!) + (i === 0 ? 0.16 : i === 1 ? 0.05 : 0)));
      Pn[i + 1]!.subVectors(bind[i + 1]!, bind[i]!).multiplyScalar(1 + stretch).applyQuaternion(D[i]!).add(Pn[i]!);
    }
    return tmp.subVectors(eyeBind, bind[5]!).applyQuaternion(headQ).add(Pn[5]!);
  }

  function gazeTarget(): THREE.Vector3 {
    const you = v(0, HEAD_REST.y - 0.01, -HEAD_REST.z), d = discAt(as.place.x), ahead = d.clone().addScaledVector(shotDir(as.place.x, as.aim.x), 0.26).setY(0), g = face.gaze;
    if (!face.busy && time > nextLook) { lookUntil = time + 0.7 + rand() * 1.5; nextLook = lookUntil + 3 + rand() * 7; if (rand() < 0.6) face.blinkSoon(); }
    let t: THREE.Vector3;
    if (g === 'you') t = you; else if (g === 'away') t = v(0.55 * (face.now.variant % 2 ? 1 : -1), 0.28, -0.9); else if (g === 'down') t = v(0.05, T, 0.33);
    else if (target) t = target.clone();
    else if (aim || onDisc.x > 0.5) t = Math.sin(time * 1.9) + Math.sin(time * 0.77) > -0.25 ? ahead : d; // eyes go between disc and line
    else t = time < lookUntil ? you : v();
    if (time > nextSacc) { // small jumps between points of interest, never a glide
      nextSacc = time + 0.25 + rand() * (face.busy ? 0.9 : 1.9); const near = t.distanceTo(you) < 0.02 ? 0.03 : 0.1;
      sacc.set((rand() - 0.5) * 2 * near, (rand() - 0.5) * near * (near < 0.05 ? 1 : 0.15), (rand() - 0.5) * 2 * near);
    }
    return t.add(sacc);
  }
  function rested(sd: 'l' | 'r', h: Hold, dt: number, dy: number, e: V3 = [0.95, -0.85, -0.3]): void {
    const A = arms[sd], w = v(...h.pos), Q = A.orient(v(...h.fwd).normalize(), v(...h.back).normalize()); w.y += dy; w.y += A.clearance(h.shape, Q, w);
    const m = sd === 'r' ? 1 : -1; A.solve(w, Q, h.shape, dt, { c: rig.at('spine2').clone(), r: 0.15 }, 0.047, v(m * e[0], e[1], e[2]));
  }

  function update(dt: number): void {
    dt = clamp(dt, 0, 0.1); time += dt;
    if (flickT >= 0) { flickT += dt; if (flickT > FLICK.back) { flickT = -1; if (clearAim) { aim = null; clearAim = false; } } }
    if (aim) last = aim;
    const act = !!aim || flickT >= 0;
    if (!act && onDisc.x < 0.02) { as.place.snap(last.place); as.aim.snap(last.aim); }
    as.place.step(last.place, dt); as.aim.step(last.aim, dt); if (flickT < 0) as.drag.step(aim ? aim.drag : 0, dt);
    onDisc.step(act ? 1 : 0, dt, act ? 8.5 : 6);
    face.mood = act && !face.busy ? 'aiming' : mood; face.update(dt, clamp(0.25 + Math.max(0, eyePitch.x) * 1.7, 0.1, 0.76));
    const B = face.body, breath = Math.sin(time * 1.55) * 0.5 + Math.sin(time * 3.1 - 0.6) * 0.12, laugh = face.shake * Math.sin(time * 27) * (0.6 + 0.4 * Math.sin(time * 5.3));

    // --- head place from the lean, plus the smallest signs of life
    const h = headTransform({ side: ps.side.step(pose.side, dt), forward: ps.forward.step(pose.forward, dt), rise: ps.rise.step(pose.rise, dt), yaw: ps.yaw.step(pose.yaw, dt) }), effort = seatEffort(pose);
    if (time > nextRest) { nextRest = time + 8 + rand() * 14; if (!act && !forced) { rest = rand() < 0.68 ? 'folded' : 'apart'; shift = (rand() - 0.5) * 2; } }
    const still = act ? 0.35 : 1, E = v(h.x + drift(time, 5) * 0.0045 * still + shift * 0.004, h.y - B.slump + breath * 0.0018 * B.breath + laugh * 0.004, h.z - B.lean + drift(time, 6) * 0.004 * still);
    // --- pelvis: rolls over one cheek, which never leaves the chair
    const tip = clamp(Math.abs(ps.side.x) * 0.24 + ps.rise.x * 0.4 + ps.forward.x * 0.05, 0, 0.46), side = Math.abs(h.x) < 0.02 ? -1 : Math.sign(h.x), tl = lift.step(tip * side, dt);
    const piv = CHEEK * Math.sign(tl) * smooth(Math.abs(tl) / 0.12); // the contact point travels out to the loaded cheek
    const hip = v(piv * (1 - Math.cos(tl)), SEAT_TOP + HIP_H + 0.018 * ps.rise.x + Math.sin(Math.abs(tl)) * Math.abs(piv), CHAIR_Z + 0.05 - clamp(0.145 * ps.forward.x + 0.12 * ps.rise.x + 0.05 * Math.abs(ps.side.x), 0, 0.17)) // he shuffles forward on the seat to lean in; never off it;
    Pn[0]!.copy(hip).add(v(Math.sin(tl) * hipDrop, Math.cos(tl) * hipDrop, 0));
    // --- where he looks decides how the head sits
    const look3 = gazeTarget(), to = look3.clone().sub(eye.lengthSq() ? eye : E), gy = Math.atan2(to.x, -to.z), gp = Math.atan2(-to.y, Math.hypot(to.x, to.z));
    const hy = headYaw.step(clamp(h.yaw + (gy - h.yaw) * 0.55, -0.9, 0.9) + B.yaw, dt, 6.5), hp = headPitch.step(clamp(gp * 0.58 - 0.02, -0.25, 0.62) + B.pitch, dt, 6.5), hr = -h.x * 0.28 + B.roll + drift(time, 9) * 0.008;
    headQ.setFromAxisAngle(AY, -hy).multiply(tq.setFromAxisAngle(AZ, -hr)).multiply(tq.setFromAxisAngle(AX, -hp + laugh * 0.012));
    // --- shoulders turn into the shot; hinge, curl and roll are solved so that the eyes land exactly on E
    const far = clamp((v(0.2, 0.2, h.z + 0.08).distanceTo(discAt(as.place.x)) - 0.4) * 2.6, 0, 0.62), ty = chest.step(onDisc.x * far - hy * 0.22 + drift(time, 3) * 0.02 * still, dt);
    const e0 = v(), J = [v(), v(), v()] as [THREE.Vector3, THREE.Vector3, THREE.Vector3], er = v(), d = 1e-3;
    for (let it = 0; it < 5; it++) {
      e0.copy(stack(s.a, s.c, s.r, ty, 0)); er.subVectors(E, e0); if (er.lengthSq() < 1e-9) break;
      J[0].copy(stack(s.a + d, s.c, s.r, ty, 0)).sub(e0).divideScalar(d); J[1].copy(stack(s.a, s.c + d, s.r, ty, 0)).sub(e0).divideScalar(d); J[2].copy(stack(s.a, s.c, s.r + d, ty, 0)).sub(e0).divideScalar(d);
      const l = 3e-4, A = new THREE.Matrix3().set(J[0].dot(J[0]) + l, J[0].dot(J[1]), J[0].dot(J[2]), J[0].dot(J[1]), J[1].dot(J[1]) + l, J[1].dot(J[2]), J[0].dot(J[2]), J[1].dot(J[2]), J[2].dot(J[2]) + l).invert(), x = v(J[0].dot(er), J[1].dot(er), J[2].dot(er)).applyMatrix3(A);
      s.a = clamp(s.a + clamp(x.x, -0.25, 0.25), -0.35, 1.15); s.c = clamp(s.c + clamp(x.y, -0.25, 0.25), -0.12, 1); s.r = clamp(s.r + clamp(x.z, -0.25, 0.25), -0.75, 0.75);
    }
    er.subVectors(E, stack(s.a, s.c, s.r, ty, 0)); stack(s.a, s.c, s.r, ty, clamp(er.y / 0.62, -0.02, 0.045));
    const pel = rig.part('pelvis'); pel.pos.copy(Pn[0]!);
    const hipQ = q().setFromAxisAngle(AY, ty * TURN[0]!).multiply(tq.setFromAxisAngle(AZ, -tl)).multiply(tq.setFromAxisAngle(AX, -(s.a * HINGE[0]! + s.c * CURL[0]!) + 0.16));
    for (let i = 0; i < 5; i++) rig.set(SPINE[i]!, i === 0 ? hipQ : D[i]!);
    rig.set('head', headQ);
    const top = rig.has('spine3') ? 'spine3' : 'spine1', br = breath * B.breath, shrug = B.shrug + laugh * 0.006;
    rig.delta(top).multiply(tq.setFromAxisAngle(AX, br * 0.008));
    for (const sd of ['l', 'r'] as const) rig.set(`clavicle_${sd}`, q().copy(rig.delta(top)).multiply(tq.setFromAxisAngle(AZ, (sd === 'r' ? 1 : -1) * (br * 0.012 + shrug * 5.5))).multiply(tq.setFromAxisAngle(AY, sd === 'r' ? 0.16 + 0.24 * reachR.x : -0.16)));
    // the last millimetres are the give of the cushion and of the back
    eye.copy(rig.carry('head', eyeBind)); const give = E.clone().sub(eye).clampLength(0, 0.03); give.y = clamp(give.y, -0.012, 0.012); pel.pos.add(give); eye.copy(rig.carry('head', eyeBind));

    // --- legs: feet flat under the table, knees apart
    for (const sd of ['l', 'r'] as const) {
      const m = sd === 'r' ? 1 : -1, hipJ = rig.at(`thigh_${sd}`).clone(), foot = v(m * (0.17 + 0.03 * Math.max(0, m * h.x * 4)), FLOOR + 0.085, 0.42 + (sd === 'r' ? 0.03 : -0.02)), th = rig.bind(`thigh_${sd}`), kn = rig.bind(`calf_${sd}`), an = rig.bind(`foot_${sd}`);
      const L1 = th.distanceTo(kn), L2 = kn.distanceTo(an), dv = foot.clone().sub(hipJ), dl = clamp(dv.length(), 0.2, (L1 + L2) * 0.997); dv.normalize(); const a = (L1 * L1 - L2 * L2 + dl * dl) / (2 * dl), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a)), pole = v(m * 0.12, 1, -0.55); pole.addScaledVector(dv, -pole.dot(dv)).normalize();
      const K = hipJ.clone().addScaledVector(dv, a).addScaledVector(pole, hh), F = hipJ.clone().addScaledVector(dv, dl), side0 = v().crossVectors(v(0, -1, 0), v(0, 0, -1)), side1 = v().crossVectors(dv, pole);
      rig.set(`thigh_${sd}`, turn(kn.clone().sub(th), side0, K.clone().sub(hipJ), side1)); rig.set(`calf_${sd}`, turn(an.clone().sub(kn), side0, F.clone().sub(K), side1)); rig.set(`foot_${sd}`, q().setFromAxisAngle(AY, -m * 0.16)); rig.set(`ball_${sd}`, q().setFromAxisAngle(AY, -m * 0.16));
    }

    // --- arms
    const name = forced ?? (act || effort > 0.35 ? 'brace' : B.shrug > 0.022 ? 'open' : mood === 'thinking' ? 'chin' : rest), hold = HOLDS[name]!;
    const L = hs.l.step(hold.l, dt, 6.5), R0 = hs.r.step(hold.r, dt, 7), giveY = br * 0.0012;
    rested('l', L, dt, giveY, hold.l.elbow);
    if (onDisc.x > 0.001) {
      const S = rig.at('upperarm_r').clone(), f = flickPose(arms.r, { place: as.place.x, aim: as.aim.x, drag: as.drag.x }, flickT, S), k = smooth(onDisc.x);
      const fw = v(...R0.fwd).normalize().lerp(f.fwd, k).normalize(), bk = v(...R0.back).normalize().lerp(f.back, k).normalize(), w = v(...R0.pos).lerp(f.wrist, k); w.y += 0.075 * Math.sin(Math.PI * k);
      const Q = arms.r.orient(fw, bk), shape = mix(R0.shape, f.shape, k); if (k < 0.995) w.y += arms.r.clearance(shape, Q, w, k > 0.9 ? ['index', 'thumb'] : []);
      arms.r.solve(w, Q, shape, dt, { c: rig.at('spine2').clone(), r: 0.15 }); reachR.step(clamp((S.distanceTo(w) - 0.47) * 6), dt);
    } else { reachR.step(0, dt); rested('r', R0, dt, giveY, hold.r.elbow); }

    // --- eyes do the rest of the looking
    const loc = look3.clone().sub(eye).applyQuaternion(headQ.clone().invert());
    eyeYaw.step(clamp(Math.atan2(loc.x, -loc.z), -0.6, 0.6), dt); eyePitch.step(clamp(Math.atan2(-loc.y, Math.hypot(loc.x, loc.z)), -0.45, 0.55), dt);
    const verge = Math.atan(0.0335 / Math.max(0.3, loc.length())) + 0.03; // each eye turns in to meet the other on the target; the visual axis sits a little inside the pupil's
    for (const [n, m] of [['eye_l', 1], ['eye_r', -1]] as const) rig.set(n, q().copy(headQ).multiply(tq.setFromAxisAngle(AY, -eyeYaw.x - m * verge)).multiply(tq.setFromAxisAngle(AX, -eyePitch.x)));
    rig.commit(); face.apply(meshes, look.expr);
  }

  const view: Opponent = {
    root, light: look.light, face, rig, eye, arms,
    setPose(p) { pose = { ...p }; },
    setAim(a) { if (a) { aim = { ...a }; clearAim = false; } else if (flickT >= 0) clearAim = true; else aim = null; },
    flick() { flickT = 0; if (!aim) { aim = { ...last }; clearAim = true; } },
    setMood(m) { mood = m; }, react(r) { face.react(r); }, reactToShot(g, own) { face.shot(g, own); }, anticipate(t) { face.anticipate(t); },
    lookAt(t) { target = t ? t.clone() : null; },
    hold(n) { forced = n && HOLDS[n] ? n : null; },
    update,
    settle(seconds = 2) { for (let t = 0; t < seconds; t += 1 / 30) update(1 / 30); },
    dispose() { for (const m of meshes) { m.geometry.dispose(); m.skeleton.dispose(); } for (const m of new Set(Object.values(look.byName))) m.dispose(); for (const t of look.textures) t.dispose(); root.removeFromParent(); },
  };
  look.light.room('bar'); view.settle(0.5);
  return view;
}
