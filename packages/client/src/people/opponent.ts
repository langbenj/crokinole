/** The man across the table. Seat-0 frame: he sits at +z on x = 0 and faces -z; the scene turns him round for the far chair. */
import { sculptForearms } from './forearm.ts';
import * as THREE from 'three';
import { HEAD_REST, headTransform, seatEffort, type AimPreview, type Pose } from '@crok/shared';
import type { Mood, PersonView, Quality } from '../contracts.ts';
import { Arm, bend, EASY, REACH, SHAPES, mix, type Curl, type Ground, type HandShape, type Limits, type Thumb } from './arm.ts';
import { between, carryPose, discAt, FLICK, flickPose, shotDir } from './aimpose.ts';
import { FINGERS, type BoneMap } from './bonemap.ts';
import { Face } from './face.ts';
import { loadPerson } from './load.ts';
import { manMaterials, type ExprUniforms, type FaceLight } from './materials.ts';
import { CHAIR_Z, clamp, drift, FLOOR, HandGround, lerp, rng, SEAT_TOP, smooth, Spring, TABLE_HALF, TABLE_TOP } from './motion.ts';
import { bodyAt, FALL, falling, handAt } from './tumble.ts';
import { Rig, turn } from './rig.ts';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), q = () => new THREE.Quaternion();
/** Where the head joint is when he sits at rest: free hands near the face are written for this place. */
const headHome = v(-0.002, 0.442, 0.768);
const AX = v(1), AY = v(0, 1), AZ = v(0, 0, 1);
const SPINE = ['pelvis', 'spine1', 'spine2', 'spine3', 'neck', 'head'] as const;
/** Share of the hip hinge, of the curl, and of roll and turn that each link takes. He leans from the seat: pelvis and trunk go over as one piece, only the neck gives a little back. */
const HINGE = [0.86, 0.94, 1, 1.02, 0.95], CURL = [-0.4, -0.12, 0.35, 0.8, 1.15], ROLL = [1, 1, 1, 0.97, 0.7], TURN = [0.12, 0.35, 0.65, 1, 0.8];
/** Middle of the hips to the edge of the loaded cheek, and hip joint height over a loaded seat. */
const CHEEK = 0.13, HIP_H = 0.092;

type V3 = [number, number, number];
/**
 * How a hand rests, written for his right side; the left is the mirror image. A lying hand (`lay` 1) is only told where its wrist goes on the
 * table and how far it turns in from the line of the forearm: height, slope and the bend of every finger come from touching what is under it.
 * A free hand (`lay` 0) has a place and a direction of its own, in the room or fixed to his head.
 */
export interface Rest { pos: V3; turn: number; fwd: V3; back: V3; lay: number; head: number; shape: HandShape; elbow: V3 }
const T = TABLE_TOP, lie = (x: number, z: number, turn: number, shape: HandShape, elbow: V3 = [0.75, -0.8, 0.25]): Rest => ({ pos: [x, T + 0.03, z], turn, fwd: [-0.3, -0.1, -0.95], back: [0, 1, 0], lay: 1, head: 0, shape, elbow });
const free = (pos: V3, fwd: V3, back: V3, shape: HandShape, head = 0, elbow: V3 = [0.6, -0.8, 0.25]): Rest => ({ pos, turn: 0, fwd, back, lay: 0, head, shape, elbow });
const RESTS: Record<string, { r: Rest; l: Rest }> = {
  folded: { r: lie(0.135, 0.553, 0.27, SHAPES.over, [1, -0.42, -0.1]), l: lie(0.095, 0.545, 0.27, SHAPES.relaxed, [1, -0.42, -0.1]) },
  apart: { r: lie(0.325, 0.55, 0.12, SHAPES.drape), l: lie(0.33, 0.542, 0.15, SHAPES.relaxed) },
  brace: { r: lie(0.34, 0.54, 0.08, SHAPES.drape, [1, -0.5, 0.05]), l: lie(0.35, 0.53, 0.06, SHAPES.flat, [1, -0.5, 0.05]) },
  chin: { r: free([0.055, 0.262, 0.622], [-0.28, 0.93, 0.12], [0.12, 0.12, -0.98], SHAPES.chin, 1, [0.8, -0.6, -0.55]), l: lie(0.05, 0.545, 0.27, SHAPES.relaxed, [1, -0.42, -0.1]) },
  open: { r: free([0.31, 0.035, 0.585], [0.3, 0.14, -0.94], [0.45, -0.85, -0.05], SHAPES.offer), l: free([0.31, 0.035, 0.585], [0.3, 0.14, -0.94], [0.45, -0.85, -0.05], SHAPES.offer) },
};

/** Every number of a resting hand on its own spring, so any rest flows into any other. */
class RestSpring {
  private s: Spring[] = []; /** speed of the wrist over the table */ speed = 0;
  step(h: Rest, dt: number, omega: number): Rest {
    const f = [...h.pos, h.turn, ...h.fwd, ...h.back, h.lay, h.head, ...h.elbow, ...h.shape.index, ...h.shape.middle, ...h.shape.ring, ...h.shape.pinky, ...h.shape.thumb.flat()];
    if (!this.s.length) this.s = f.map((x) => new Spring(x));
    const a = f.map((x, i) => this.s[i]!.step(x, dt, omega)), c = (i: number) => a.slice(i, i + 4) as unknown as Curl, t = (i: number) => a.slice(i, i + 3) as V3; this.speed = Math.hypot(this.s[0]!.v, this.s[2]!.v);
    return { pos: t(0), turn: a[3]!, fwd: t(4), back: t(7), lay: a[10]!, head: a[11]!, elbow: t(12), shape: { index: c(15), middle: c(19), ring: c(23), pinky: c(27), thumb: [t(31), t(34), t(37)] as unknown as Thumb } };
  }
}
/** What one arm is up to. `on` runs from 0 (resting) to 1 (hand behind the disc). */
class Hand {
  readonly rest = new RestSpring(); readonly on = new Spring(0, 9); readonly grip = new Spring(0, 11); readonly reach = new Spring(0, 8); readonly up = new Spring(0, 14); readonly fingers = [0, 1, 2, 3].map(() => new Spring(0, 18)); started = false;
  /** seconds into his last flick, kept until the hand is back so that the open hand never snaps shut; `old` fades out when he aims again before that */ t = -1; last: HandShape = SHAPES.relaxed; old: HandShape | null = null; readonly fade = new Spring(0, 12); readonly clear = new Spring(0, 7);
  /** the place this hand is at; it stays there while the other hand goes elsewhere */ readonly place = new Spring(0, 14); readonly aim = new Spring(0, 16); readonly drag = new Spring(0, 22); readonly x = new Spring(0, 15); readonly z = new Spring(0, 15);
  constructor(readonly side: 'l' | 'r', readonly arm: Arm, readonly m: number) {}
}

export interface OpponentOptions { file?: string; bones?: BoneMap }
/** PersonView plus what the scene or a test may want beyond it. */
export interface Opponent extends PersonView { readonly light: FaceLight; readonly expr: ExprUniforms; readonly face: Face; readonly rig: Rig; readonly eye: THREE.Vector3; readonly arms: { r: Arm; l: Arm }; settle(seconds?: number): void; hold(name: string | null): void; /** Off the chair to that side (+1 his right), and back up on it: `FALL.end` seconds. */ tumble(side: number): void }

export async function createOpponent(quality: Quality, o: OpponentOptions = {}): Promise<Opponent> {
  const look = await manMaterials(quality), { model, meshes } = await loadPerson(o.file ?? `man_${quality}`, look.byName, look.light);
  const root = new THREE.Group(); root.name = 'opponent';
  model.rotation.y = Math.PI; root.add(model); // files face +z
  const rig = new Rig(root, model, o.bones);
  if (rig.missing.length) throw new Error(`people: skeleton lacks ${rig.missing.join(', ')}`);
  const arms = { r: new Arm(rig, 'r', v(0, 0, -1)), l: new Arm(rig, 'l', v(0, 0, -1)) }, hands = { r: new Hand('r', arms.r, 1), l: new Hand('l', arms.l, -1) }, skin = meshes.find((m) => (m.material as THREE.Material).name === 'hands' || m.name === 'hands'), face = new Face(), rand = rng(7);
  if (!skin) throw new Error('people: no hands mesh');
  sculptForearms(skin, rig, [arms.r, arms.l], 0); arms.r.fit(skin); arms.l.fit(skin); sculptForearms(skin, rig, [arms.r, arms.l], quality === 'high' ? 3 : 2); // the few points are enough to know where they touch
  for (const a of [arms.r, arms.l]) a.roll = { upper: 0, lower: 0.42, twist: 0.88 };
  const ground = new HandGround();
  const bind = SPINE.map((n) => rig.bind(rig.has(n) ? n : 'spine1').clone());
  const eyeBind = rig.has('eye_l') ? rig.bind('eye_l').clone().add(rig.bind('eye_r')).multiplyScalar(0.5) : bind[5]!.clone().add(v(0, 0.05, -0.1)); eyeBind.z -= 0.011;
  const hipDrop = bind[0]!.y - (rig.bind('thigh_l').y + rig.bind('thigh_r').y) / 2;

  let pose: Pose = { side: 0, forward: 0, rise: 0, yaw: 0 }, aim: AimPreview | null = null, last: AimPreview = { place: 0, aim: 0, drag: 0 }, mood: Mood = 'waiting', forced: string | null = null;
  let flickT = -1, time = 0, target: THREE.Vector3 | null = null, clearAim = false, held: THREE.Vector3 | null = null; const heldAt = v(0, 0.03, 0.3);
  const ps = { side: new Spring(0, 11), forward: new Spring(0, 11), rise: new Spring(0, 11), yaw: new Spring(0, 11) };
  const as = { place: new Spring(0, 14), aim: new Spring(0, 16), drag: new Spring(0, 22) };
  const chest = new Spring(0, 7), lift = new Spring(0, 9), slide = new Spring(0, 9), lean = new Spring(0, 6), hip0 = v(); let shooter: 'l' | 'r' = 'r';
  const headYaw = new Spring(0, 7), headPitch = new Spring(0.2, 7), eyeYaw = new Spring(0, 75), eyePitch = new Spring(0, 75);
  const eye = v(), s = { a: 0.2, c: 0.35, r: 0 };
  let fallT = -1, fallSide = 1; const slip = { t: 9, next: 1.2, size: 0 };
  let nextRest = 9, rest = 'folded', nextSacc = 0, nextLook = 3, lookUntil = 0, shift = 0; const sacc = v();

  const D = SPINE.map(q), Pn = SPINE.map(() => v()), tmp = v(), tq = q(), headQ = q();
  /** Where his hips are when he has rolled by r over one cheek, which never leaves the chair: the contact point travels out to the loaded cheek, the other one comes up. */
  function seat(r: number): void {
    const piv = CHEEK * Math.sign(r) * smooth(Math.abs(r) / 0.12);
    Pn[0]!.copy(hip0).add(v(piv * (1 - Math.cos(r)) + Math.sin(r) * hipDrop, Math.sin(Math.abs(r)) * Math.abs(piv) + Math.cos(r) * hipDrop, 0));
  }
  /** Stacks the spine for the three unknowns (hinge a, curl c, roll r) and returns where the eyes end up. */
  function stack(a: number, c: number, r: number, turnY: number, stretch: number): THREE.Vector3 {
    seat(r);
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
    else if (g === 'board') t = target ? target.clone() : v();
    else if (target) t = target.clone();
    else if (aim || Math.max(hands.r.on.x, hands.l.on.x) > 0.5) t = Math.sin(time * 1.9) + Math.sin(time * 0.77) > -0.25 ? ahead : d; // eyes go between disc and line
    else t = time < lookUntil ? you : v();
    if (time > nextSacc) { // small jumps between points of interest, never a glide
      nextSacc = time + 0.25 + rand() * (face.busy ? 0.9 : 1.9); const near = t.distanceTo(you) < 0.02 ? 0.03 : 0.1;
      sacc.set((rand() - 0.5) * 2 * near, (rand() - 0.5) * near * (near < 0.05 ? 1 : 0.15), (rand() - 0.5) * 2 * near);
    }
    return t.add(sacc);
  }
  /** On one cheek nobody sits still: a slow sway, a quick small one, and now and then he nearly goes and catches himself. Radians of extra roll; stills as he winds up. */
  let slipNow = 0;
  function balance(act: boolean, dt: number): number {
    const calm = act ? 1 - 0.85 * clamp(Math.max(hands.r.drag.x, hands.l.drag.x) * 1.6) : 0; slip.t += dt; if (calm > 0.6 && (slip.next -= dt) < 0) { slip.t = 0; slip.next = 1.7 + rand() * 2.2; slip.size = 0.6 + 0.4 * rand(); } else if (!act) slip.next = 0.9 + rand() * 0.8;
    const t = slip.t; slipNow = calm * slip.size * (t < 0.2 ? smooth(t / 0.2) : Math.exp(-(t - 0.2) * 3.6) * Math.cos((t - 0.2) * 7)); if (t > 1.6) slip.size = slipNow = 0;
    return calm * (0.028 * Math.sin(time * 2.3) + 0.016 * Math.sin(time * 5.1 + 1)) + 0.12 * slipNow;
  }
  /** The line of his trunk, so that arms can stay outside it however he leans. */
  const trunk = ['pelvis', 'spine1', 'spine2', 'spine3'].map(() => v());
  /** Which hand takes the shot. Discs on his left and lines to his right suit the left hand: thumb side up, forearm behind the disc. He keeps the hand he began with unless it gets awkward. */
  function choose(act: boolean): void {
    if (!act || flickT >= 0) return; const p = last.place, line = last.aim - p, want = line - 0.8 * p, idle = hands.l.on.x < 0.08 && hands.r.on.x < 0.08, keep = idle ? 0.1 : last.drag > 0.08 ? 0.75 : 0.42;
    if (shooter === 'r' ? want > keep : want < (idle ? keep : -keep)) shooter = shooter === 'r' ? 'l' : 'r';
  }
  const lying = (A: Arm, m: number, l: THREE.Vector3, turnIn: number, tilt: number) => { // heads on from the forearm, flat on the table with the thumb side a little higher
    const a = Math.atan2(l.x * m, -l.z) - turnIn, f = v(Math.sin(a) * m * Math.cos(tilt), -Math.sin(tilt), -Math.cos(a) * Math.cos(tilt)), out = v(Math.cos(a) * m, 0, Math.sin(a)); return A.orient(f, v(0, 1, 0).addScaledVector(out, 0.13).addScaledVector(f, Math.sin(tilt)).normalize());
  };
  function moveArm(H: Hand, rest: Rest, sway: number, dt: number, under: Ground, brace: boolean): void {
    const { arm: A, m, side: sd } = H, k = smooth(H.on.x), S = rig.at(`upperarm_${sd}`).clone(), R = H.rest.step(rest, dt, fallT >= 0 ? 11 : 6.5), lay = clamp(R.lay), torso = trunk;
    // the resting wrist goes along with a lean, and never farther than the arm reaches
    const w = v(m * R.pos[0], R.pos[1], R.pos[2]), hd = clamp(R.head); if (hd > 0.001) w.lerp(rig.carry('head', w.clone().sub(headHome).add(bind[5]!)), hd); w.x += sway * lay;
    const free = H.clear.step(brace ? 1 : 0, dt) * lay; w.z = Math.max(w.z, lerp(w.z, 0.578, free * smooth((Math.abs(S.x - w.x) - 0.17) / 0.14))); // a lean lifts this shoulder: the hand comes back to the table edge rather than in toward the board
    const dy = w.y - S.y, far = Math.sqrt(Math.max(0.01, 0.512 ** 2 - dy * dy)), dz = clamp(w.z - S.z, -far, far), dx = Math.sqrt(far * far - dz * dz); w.set(S.x + clamp(w.x - S.x, -dx, dx), w.y, S.z + dz); w.z = Math.max(w.z, lerp(w.z, Math.sqrt(Math.max(0, 0.41 ** 2 - w.x ** 2)) + 0.2, free)); /* and the fingers stay off the rail */ // sideways toward the shoulder first, back from the table only if that is not enough
    if (!H.started) { H.x.snap(w.x); H.z.snap(w.z); } w.x = H.x.step(w.x, dt); w.z = H.z.step(w.z, dt);
    const fq = A.orient(v(m * R.fwd[0], R.fwd[1], R.fwd[2]).normalize(), v(m * R.back[0], R.back[1], R.back[2]).normalize()); if (hd > 0.001) fq.premultiply(q().slerp(headQ, hd));
    const restQ = (l: THREE.Vector3) => lay > 0.999 ? lying(A, m, l, R.turn + drift(time, 11 + m) * 0.02, 0.05) : fq.clone().slerp(lying(A, m, l, R.turn, 0.05), lay);
    const gr = smooth(H.grip.x), f = k > 0.001 ? between(A, flickPose(A, { place: H.place.x, aim: H.aim.x, drag: H.drag.x }, H.t, S), gr > 0.001 ? carryPose(A, heldAt, S) : null!, gr) : null; let base = f ? mix(R.shape, f.shape, k) : R.shape; const gone = H.fade.step(0, dt); if (H.old && gone > 0.002) base = mix(base, H.old, gone); H.last = base;
    const bent: HandShape = { ...base }; FINGERS.forEach((n, i) => { bent[n] = bend(base[n], H.fingers[i]!.x); }); const cloud = A.cloud(bent), palm = [0, 1], all = [0, 1, 2, 3, 4, 5], hop = clamp(H.rest.speed * 0.075, 0, 0.032) * (1 - k);
    const seat = w.clone(); let top = -9; // how high the wrist must be for the skin to clear or touch what is under it
    const at = (h: THREE.Quaternion): THREE.Vector3 => {
      const p = w.clone(); if (lay > 0.001) { const c = p.y + A.lift(cloud, h, p, under, palm); seat.copy(p).setY(c + 0.0022); p.y = lerp(p.y, seat.y, lay); }
      if (f) { p.lerp(f.at(h), k); p.y += 0.055 * Math.sin(Math.PI * k) + 0.03 * k * gone; } p.y += hop;
      top = p.y + A.lift(cloud, h, p, under, all) + 0.0022; const ax = A.elbow.x - p.x, az = A.elbow.z - p.z, al = Math.hypot(ax, az) || 1; for (let i = 0; i < 4; i++) { const t = (i * 0.03) / A.L2; for (const o of [-1, 0, 1]) top = Math.max(top, under(p.x + ax * t - (az / al) * 0.027 * o, p.z + az * t + (ax / al) * 0.027 * o) + (o ? 0.024 : 0.031) + 0.0015 * i - (A.elbow.y - p.y) * t); } // skin, then the last nine centimetres of forearm, as broad as it is
      return p.setY(H.started ? Math.max(p.y, H.up.x, top - 0.004) : Math.max(p.y, top));
    };
    const lim: Limits = { ...EASY }; for (const n in lim) lim[n as keyof Limits] = lerp(EASY[n as keyof Limits], REACH[n as keyof Limits], Math.max(k, 1 - lay));
    const el = v(m * R.elbow[0], R.elbow[1], R.elbow[2]), Q = A.pose((l) => (f ? restQ(l).slerp(f.q, k) : restQ(l)), at, bent, dt, torso, lim, el);
    // rises at once, sinks softly; fingers find the surface by bending at the knuckle
    if (top > H.up.x) { H.up.step(top, dt, 32); H.up.x = Math.max(H.up.x, top - 0.004); } else H.up.step(top, dt, 14);
    const find = lay * (1 - k) * clamp(1 - H.rest.speed * 3), want = find > 0.01 ? A.drape(base, Q, seat, under) : [0, 0, 0, 0]; H.fingers.forEach((s, i) => (H.started ? s.step(want[i]! * find, dt) : s.snap(want[i]! * find))); H.started = true;
    H.reach.step(clamp((S.distanceTo(A.wrist) - 0.45) * 8) * Math.max(k, lay), dt);
  }

  function update(dt: number): void {
    dt = clamp(dt, 0, 0.1); time += dt;
    if (flickT >= 0) { flickT += dt; if (flickT > FLICK.back) { flickT = -1; if (clearAim) { aim = null; clearAim = false; } } }
    if (held) { heldAt.copy(held); last = { place: Math.atan2(held.x, held.z), aim: 0, drag: 0 }; } else if (aim) last = aim;
    const act = !!aim || !!held || flickT >= 0; for (const H of [hands.r, hands.l]) { if (H.on.x < 0.05) H.grip.snap(held ? 1 : 0); else H.grip.step(held ? 1 : 0, dt); }
    if (fallT >= 0 && (fallT += dt) >= FALL.end) fallT = -1; const down = fallT >= 0 ? bodyAt(fallT, fallSide) : null, fw = down ? falling(fallT) : 0;
    choose(act); const onDisc = Math.max(hands.r.on.x, hands.l.on.x);
    if (!act && onDisc < 0.02) { as.place.snap(last.place); as.aim.snap(last.aim); }
    as.place.step(last.place, dt); as.aim.step(last.aim, dt); if (flickT < 0) as.drag.step(aim ? aim.drag : 0, dt);
    for (const sd of ['r', 'l'] as const) { const H = hands[sd], other = hands[sd === 'r' ? 'l' : 'r'], go = act && sd === shooter && other.on.x < 0.3 && (H.on.x > 0.05 || arms.r.wrist.x - arms.l.wrist.x > (sd === 'l' ? 0.3 : 0.2)); if (sd === shooter && flickT >= 0) H.t = flickT; else if (H.t >= 0 && (go || H.on.x < 0.02)) { H.old = H.last; H.fade.snap(1); H.t = -1; } if (sd === shooter && (go || flickT >= 0 || H.on.x < 0.02)) { if (H.on.x < 0.02) { H.place.snap(last.place); H.aim.snap(last.aim); H.drag.snap(0); } H.place.step(last.place, dt); H.aim.step(last.aim, dt); if (flickT < 0) H.drag.step(aim ? aim.drag : 0, dt); } H.on.step(go ? 1 : 0, dt, go ? 7.5 : 6); }
    face.mood = act && !face.busy ? 'aiming' : mood; face.update(dt, clamp(0.25 + Math.max(0, eyePitch.x) * 1.7, 0.1, 0.76));
    const B = face.body, breath = Math.sin(time * 1.55) * 0.5 + Math.sin(time * 3.1 - 0.6) * 0.12, laugh = face.ha;

    // --- head place from the lean, plus the smallest signs of life
    const h = headTransform({ side: ps.side.step(pose.side, dt), forward: ps.forward.step(pose.forward, dt), rise: ps.rise.step(pose.rise, dt), yaw: ps.yaw.step(pose.yaw, dt) }), effort = seatEffort(pose);
    if (time > nextRest) { nextRest = time + 8 + rand() * 14; if (!act && !forced) { rest = rand() < 0.68 ? 'folded' : 'apart'; shift = (rand() - 0.5) * 2; } }
    const still = act ? 0.35 : 1, E = v(h.x + drift(time, 5) * 0.0045 * still + shift * 0.004, h.y - B.slump + breath * 0.0018 * B.breath - laugh * 0.0045, h.z - B.lean + drift(time, 6) * 0.004 * still);
    if (act) { E.x += 0.02 * slipNow * (Math.sign(lean.x) || 1); E.y -= 0.014 * Math.max(0, slipNow); } // the near-slip goes through the whole man
    // --- hips: how far he goes over follows from where his head has to be; while he lines up he is never on both cheeks. What the roll does not give, a shuffle on the seat does
    const side = Math.abs(h.x) > 0.02 ? Math.sign(h.x) : (act && Math.sign(lean.x)) || (shooter === 'r' ? 1 : -1), over = Math.asin(clamp(Math.abs(h.x) / 0.8, 0, 0.6)), want = lean.step(side * Math.min(0.42, over * 1.18 + (act ? 0.1 * (1 - over * 2.5) : 0) + ps.rise.x * 0.12) + side * balance(act, dt), dt, 6 + 8 * slip.size);
    slide.step(clamp(h.x - 0.8 * Math.sin(want) - CHEEK * Math.sign(want) * (1 - Math.cos(want)), -0.075, 0.075), dt); const tl = lift.step(ps.rise.x * 0.14 * side, dt);
    hip0.set(slide.x, SEAT_TOP + HIP_H + 0.018 * ps.rise.x, CHAIR_Z + 0.05 - clamp(0.145 * ps.forward.x + 0.12 * ps.rise.x + 0.05 * Math.abs(ps.side.x), 0, 0.17)); // he shuffles forward on the seat to lean in; never off it
    // --- where he looks decides how the head sits
    const look3 = gazeTarget(), to = look3.clone().sub(eye.lengthSq() ? eye : E), gy = Math.atan2(to.x, -to.z), gp = Math.atan2(-to.y, Math.hypot(to.x, to.z));
    const hy = headYaw.step(clamp(h.yaw + (gy - h.yaw) * 0.55, -0.9, 0.9) + B.yaw, dt, 6.5), hp = headPitch.step(clamp(gp * 0.58 - 0.02, -0.25, 0.62) + B.pitch, dt, 6.5), hr = s.r * 0.3 + B.roll + drift(time, 9) * 0.008;
    headQ.setFromAxisAngle(AY, -hy).multiply(tq.setFromAxisAngle(AZ, -hr)).multiply(tq.setFromAxisAngle(AX, -hp + laugh * 0.016));
    // --- shoulders turn into the shot; hinge, curl and roll are solved so that the eyes land exactly on E
    const far = (m: number) => m * hands[m > 0 ? 'r' : 'l'].on.x * clamp((v(h.x + m * 0.2, 0.2, h.z + 0.08).distanceTo(discAt(as.place.x)) - 0.4) * 2.6, 0, 0.62), ty = chest.step(far(1) + far(-1) - hy * 0.22 + drift(time, 3) * 0.02 * still, dt);
    const e0 = v(), J = [v(), v(), v()] as [THREE.Vector3, THREE.Vector3, THREE.Vector3], er = v(), d = 1e-3;
    for (let it = 0; it < 6; it++) {
      e0.copy(stack(s.a, s.c, s.r, ty, 0)); er.subVectors(E, e0); if (er.lengthSq() < 1e-9) break;
      J[0].copy(stack(s.a + d, s.c, s.r, ty, 0)).sub(e0).divideScalar(d); J[1].copy(stack(s.a, s.c + d, s.r, ty, 0)).sub(e0).divideScalar(d); J[2].copy(stack(s.a, s.c, s.r + d, ty, 0)).sub(e0).divideScalar(d);
      // least squares inside the limits of each joint, one unknown at a time: near the end of a lean one of them is always at its stop
      const x = [0, 0, 0], at = [s.a, s.c, s.r], lo = [-0.35, -0.12, -0.75], hi = [1.15, 1, 0.75], rest = er.clone();
      for (let k = 0; k < 24; k++) { const i = k % 3, g = J[i]!, n = clamp((g.dot(rest) + x[i]! * g.dot(g)) / (g.dot(g) + 6e-4), Math.max(-0.12, lo[i]! - at[i]!), Math.min(0.12, hi[i]! - at[i]!)); rest.addScaledVector(g, x[i]! - n); x[i] = n; }
      s.a += x[0]!; s.c += x[1]!; s.r += x[2]!;
    }
    er.subVectors(E, stack(s.a, s.c, s.r, ty, 0)); stack(s.a, s.c, s.r, ty, clamp(er.y / 0.62, -0.02, 0.045));
    if (down) { const F = down; // off the chair the body goes its own way: the chain is laid out again from where the hips are now
      Pn[0]!.lerp(tmp.set(F.x, F.y + hipDrop * Math.cos(F.roll), F.z), fw); const flop = q().setFromAxisAngle(AZ, -F.roll * 0.75).multiply(tq.setFromAxisAngle(AX, -F.pitch * 0.6 - 0.1)); headQ.slerp(flop, fw * (1 - F.look));
      for (let i = 0; i < 5; i++) { D[i]!.slerp(q().setFromAxisAngle(AZ, -F.roll * (i === 4 ? 1 - 0.4 * F.look : 1)).multiply(tq.setFromAxisAngle(AX, -(F.pitch * HINGE[i]! + F.curl * CURL[i]!) + (i === 0 ? 0.16 : i === 1 ? 0.05 : 0))), fw); Pn[i + 1]!.subVectors(bind[i + 1]!, bind[i]!).applyQuaternion(D[i]!).add(Pn[i]!); }
    }
    const pel = rig.part('pelvis'); pel.pos.copy(Pn[0]!);
    const hipQ = q().setFromAxisAngle(AY, ty * TURN[0]!).multiply(tq.setFromAxisAngle(AZ, -s.r * ROLL[0]! - tl)).multiply(tq.setFromAxisAngle(AX, -(s.a * HINGE[0]! + s.c * CURL[0]!) + 0.16));
    if (down) hipQ.slerp(D[0]!, fw);
    for (let i = 0; i < 5; i++) rig.set(SPINE[i]!, i === 0 ? hipQ : D[i]!);
    rig.set('head', headQ);
    const top = rig.has('spine3') ? 'spine3' : 'spine1', br = breath * B.breath, shrug = B.shrug + laugh * 0.0085;
    rig.delta(top).multiply(tq.setFromAxisAngle(AX, br * 0.008 - laugh * 0.03)); // the belly jerks, the chest follows
    for (const sd of ['l', 'r'] as const) rig.set(`clavicle_${sd}`, q().copy(rig.delta(top)).multiply(tq.setFromAxisAngle(AZ, (sd === 'r' ? 1 : -1) * (br * 0.012 + shrug * 5.5 - 0.22 * hands[sd].reach.x * (1 - hands[sd].on.x) + (act && (sd === 'r' ? 1 : -1) * s.r < 0 ? 0.12 * Math.max(0, slipNow) : 0)))).multiply(tq.setFromAxisAngle(AY, (sd === 'r' ? 1 : -1) * (0.16 + 0.24 * hands[sd].reach.x))));
    // the last millimetres are the give of the cushion and of the back
    eye.copy(rig.carry('head', eyeBind)); const give = E.clone().sub(eye).clampLength(0, 0.03); give.y = clamp(give.y, -0.012, 0.012); pel.pos.add(give.multiplyScalar(1 - fw)); eye.copy(rig.carry('head', eyeBind));

    // --- legs: feet flat under the table, knees apart
    for (const sd of ['l', 'r'] as const) {
      const m = sd === 'r' ? 1 : -1, hipJ = rig.at(`thigh_${sd}`).clone(), foot = v(m * (0.17 + 0.03 * Math.max(0, m * h.x * 4)), FLOOR + 0.085, 0.42 + (sd === 'r' ? 0.03 : -0.02)), pole0 = v(m * 0.12, 1, -0.55), th = rig.bind(`thigh_${sd}`), kn = rig.bind(`calf_${sd}`), an = rig.bind(`foot_${sd}`);
      if (down) foot.lerp(tmp.set(...down.feet[sd]), fw); else if (act && m * s.r < 0) foot.y += 0.055 * slipNow; // the foot on the light side comes off the floor when he nearly goes
      const L1 = th.distanceTo(kn), L2 = kn.distanceTo(an), dv = foot.clone().sub(hipJ), dl = clamp(dv.length(), 0.2, (L1 + L2) * 0.997); dv.normalize(); const a = (L1 * L1 - L2 * L2 + dl * dl) / (2 * dl), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a)), pole = pole0; pole.addScaledVector(dv, -pole.dot(dv)).normalize();
      const K = hipJ.clone().addScaledVector(dv, a).addScaledVector(pole, hh), F = hipJ.clone().addScaledVector(dv, dl), side0 = v().crossVectors(v(0, -1, 0), v(0, 0, -1)), side1 = v().crossVectors(dv, pole);
      rig.set(`thigh_${sd}`, turn(kn.clone().sub(th), side0, K.clone().sub(hipJ), side1)); rig.set(`calf_${sd}`, turn(an.clone().sub(kn), side0, F.clone().sub(K), side1)); rig.set(`foot_${sd}`, q().setFromAxisAngle(AY, -m * 0.16)); rig.set(`ball_${sd}`, q().setFromAxisAngle(AY, -m * 0.16));
    }

    // --- arms: the left hand first, since the right one may lie on it
    const name = forced ?? (act || effort > 0.35 ? 'brace' : B.shrug > 0.022 ? 'open' : mood === 'thinking' ? 'chin' : rest), hold = RESTS[name]!, sway = h.x * (name === 'brace' ? 0.2 : 0.5); ['pelvis', 'spine1', 'spine2', 'spine3'].forEach((n, i) => trunk[i]!.copy(rig.at(n)));
    ground.clear(); const fl = down ? { l: handAt(fallT, fallSide, 'l', rig.at('upperarm_l')) ?? hold.l, r: handAt(fallT, fallSide, 'r', rig.at('upperarm_r')) ?? hold.r } : hold, off = down && fallT < FALL.sit; // beside the table there is nothing under a hand but the floor
    const near = (g: Ground): Ground => (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < TABLE_HALF + 0.03 ? g(x, z) : FLOOR);
    moveArm(hands.l, fl.l, down ? 0 : sway, dt, off ? near(ground.table) : ground.table, name === 'brace' && !down); ground.cover(rig, 'l', arms.l); moveArm(hands.r, fl.r, down ? 0 : sway, dt, off ? near(ground.any) : ground.any, name === 'brace' && !down);

    // --- eyes do the rest of the looking
    const loc = look3.clone().sub(eye).applyQuaternion(headQ.clone().invert());
    eyeYaw.step(clamp(Math.atan2(loc.x, -loc.z), -0.6, 0.6), dt); eyePitch.step(clamp(Math.atan2(-loc.y, Math.hypot(loc.x, loc.z)), -0.45, 0.55), dt);
    const verge = Math.atan(0.0335 / Math.max(0.3, loc.length())) + 0.03; // each eye turns in to meet the other on the target; the visual axis sits a little inside the pupil's
    for (const [n, m] of [['eye_l', 1], ['eye_r', -1]] as const) rig.set(n, q().copy(headQ).multiply(tq.setFromAxisAngle(AY, -eyeYaw.x - m * verge)).multiply(tq.setFromAxisAngle(AX, -eyePitch.x)));
    rig.commit(); face.apply(meshes, look.expr);
  }

  const view: Opponent = {
    root, light: look.light, expr: look.expr, face, rig, eye, arms,
    setPose(p) { pose = { ...p }; },
    setAim(a) { if (a) { aim = { ...a }; clearAim = false; } else if (flickT >= 0) clearAim = true; else aim = null; },
    flick() { flickT = 0; if (!aim) { aim = { ...last }; clearAim = true; } },
    setCarry(p) { held = p ? v(p.x, p.y, p.z) : null; },
    setMood(m) { mood = m; }, react(r) { face.react(r); }, reactToShot(g, own) { face.shot(g, own); }, anticipate(t) { face.anticipate(t); },
    lookAt(t) { target = t ? t.clone() : null; },
    tumble(side) { fallT = 0; fallSide = side < 0 ? -1 : 1; aim = held = null; clearAim = false; },
    hold(n) { forced = n && RESTS[n] ? n : null; },
    update,
    settle(seconds = 2) { for (let t = 0; t < seconds; t += 1 / 30) update(1 / 30); },
    dispose() { for (const m of meshes) { m.geometry.dispose(); m.skeleton.dispose(); } for (const m of new Set(Object.values(look.byName))) m.dispose(); for (const t of look.textures) t.dispose(); root.removeFromParent(); },
  };
  look.light.room('bar'); view.settle(0.5);
  return view;
}
