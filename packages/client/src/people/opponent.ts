/** The man across the table. Seat-0 frame: he sits at +z on x = 0 and faces -z; the scene turns him round for the far chair. */
import { sculptForearms, trimForearms } from './forearm.ts';
import { fitCuffs } from './cuff.ts';
import * as THREE from 'three';
import { HEAD_REST, headTransform, seatEffort, type AimPreview, type Pose } from '@crok/shared';
import type { Mood, PersonView, Quality } from '../contracts.ts';
import { Arm, bend, EASY, REACH, SHAPES, mix, type Curl, type Ground, type HandShape, type Limits, type Thumb } from './arm.ts';
import { between, carryPose, DIP, discAt, FLICK, flickPose, shotDir } from './aimpose.ts';
import { FINGERS, type BoneMap } from './bonemap.ts';
import { RAY, type Character } from './cast.ts';
import { Face, type Body } from './face.ts';
import { Lids } from './lids.ts';
import { fitSmile } from './smile.ts';
import { Gaze, type Seen } from './gaze.ts';
import { loadPerson } from './load.ts';
import { manMaterials, type ExprUniforms, type FaceLight } from './materials.ts';
import { CHAIR_Z, clamp, drift, FLOOR, HandGround, lerp, rng, SEAT_TOP, smooth, Spring, TABLE_HALF, TABLE_TOP } from './motion.ts';
import { free, lie, Mover, MOVES, NO_SWAY, type Rest, type Sway, type V3 } from './moves.ts';
import type { Moment } from './moments.ts';
import { Rig, turn } from './rig.ts';
import { tailorShirt } from './shirt.ts';
export type { Rest } from './moves.ts';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), q = () => new THREE.Quaternion();
/** Where the head joint is when he sits at rest: free hands near the face are written for this place. */
const headHome = v(-0.002, 0.442, 0.768);
/** How far the eyes roll up in a head that has not lifted yet, radians: more shows white all round and he stares. What is missing the head makes up. */
const EYES_UP = 0.13;
const AX = v(1), AY = v(0, 1), AZ = v(0, 0, 1);
const SPINE = ['pelvis', 'spine1', 'spine2', 'spine3', 'neck', 'head'] as const;
/**
 * Share of the hip hinge, of the curl, and of roll and turn that each link takes. He bends rather than tips: the hips give a little, the small of the
 * back does most of a sideways lean, the chest comes partly upright again and the neck more so. Forward he folds at the hips and rounds his back.
 */
const HINGE = [0.5, 0.82, 1.08, 1.3, 0.95], CURL = [-0.4, -0.12, 0.35, 0.8, 1.15], ROLL = [0.35, 1.22, 1.5, 0.74, 0.22], TURN = [0.12, 0.35, 0.65, 1, 0.8];

const T = TABLE_TOP;
const RESTS: Record<string, { r: Rest; l: Rest }> = {
  folded: { r: lie(0.135, 0.553, 0.27, SHAPES.over, [0.6, -0.75, 0.45]), l: lie(0.095, 0.545, 0.27, SHAPES.relaxed, [0.6, -0.75, 0.45]) },
  apart: { r: lie(0.325, 0.55, 0.12, SHAPES.drape), l: lie(0.33, 0.542, 0.15, SHAPES.relaxed) },
  brace: { r: lie(0.34, 0.54, 0.08, SHAPES.drape, [0.7, -0.75, 0.3]), l: lie(0.35, 0.53, 0.06, SHAPES.flat, [0.7, -0.75, 0.3]) },
  open: { r: free([0.31, 0.035, 0.585], [0.3, 0.14, -0.94], [0.45, -0.85, -0.05], SHAPES.offer), l: free([0.31, 0.035, 0.585], [0.3, 0.14, -0.94], [0.45, -0.85, -0.05], SHAPES.offer) },
};

/** Every number of a resting hand on its own spring, so any rest flows into any other. */
class RestSpring {
  private s: Spring[] = []; /** speed of the wrist over the table */ speed = 0; /** lies on the table: 1 */ lay = 1;
  step(h: Rest, dt: number, omega: number): Rest {
    const f = [...h.pos, h.turn, ...h.fwd, ...h.back, h.lay, h.head, ...h.elbow, ...h.shape.index, ...h.shape.middle, ...h.shape.ring, ...h.shape.pinky, ...h.shape.thumb.flat()];
    if (!this.s.length) this.s = f.map((x) => new Spring(x));
    const a = f.map((x, i) => this.s[i]!.step(x, dt, omega)), c = (i: number) => a.slice(i, i + 4) as unknown as Curl, t = (i: number) => a.slice(i, i + 3) as V3; this.speed = Math.hypot(this.s[0]!.v, this.s[2]!.v); this.lay = a[10]!;
    return { pos: t(0), turn: a[3]!, fwd: t(4), back: t(7), lay: a[10]!, head: a[11]!, elbow: t(12), shape: { index: c(15), middle: c(19), ring: c(23), pinky: c(27), thumb: [t(31), t(34), t(37)] as unknown as Thumb } };
  }
}
/** What one arm is up to. `on` runs from 0 (resting) to 1 (hand behind the disc). */
class Hand {
  readonly rest = new RestSpring(); readonly on = new Spring(0, 9); readonly grip = new Spring(0, 11); readonly reach = new Spring(0, 8); readonly up = new Spring(0, 14); readonly fingers = [0, 1, 2, 3].map(() => new Spring(0, 18)); started = false; /** last answer of the fingertips, and pictures since */ felt: number[] | null = null; wait = 0;
  /** seconds into his last flick, kept until the hand is back so that the open hand never snaps shut; `old` fades out when he aims again before that */ t = -1; last: HandShape = SHAPES.relaxed; old: HandShape | null = null; readonly fade = new Spring(0, 12); readonly clear = new Spring(0, 7); /** how much further down the hand points so that the nail comes to the disc though the palm lies over the rail, and what is still missing (metres) */ readonly dip = new Spring(0, 9); high = 0;
  /** the place this hand is at; it stays there while the other hand goes elsewhere */ readonly place = new Spring(0, 14); readonly aim = new Spring(0, 16); readonly drag = new Spring(0, 22); readonly x = new Spring(0, 15); readonly z = new Spring(0, 15);
  constructor(readonly side: 'l' | 'r', readonly arm: Arm, readonly m: number) {}
}

export interface OpponentOptions { who?: Character; bones?: BoneMap }
/** PersonView plus what the scene or a test may want beyond it. */
export interface Opponent extends PersonView { readonly light: FaceLight; readonly expr: ExprUniforms; readonly face: Face; readonly rig: Rig; readonly eye: THREE.Vector3; readonly arms: { r: Arm; l: Arm }; settle(seconds?: number): void; hold(name: string | null): void; /** Starts one of MOVES, for stills and tests. */ move(name: string | null, flip?: boolean): void }

export async function createOpponent(quality: Quality, o: OpponentOptions = {}): Promise<Opponent> {
  const who = o.who ?? RAY, look = await manMaterials(quality, who), { model, meshes } = await loadPerson(`${who.file}_${quality}`, look.byName, look.light);
  const { cheek: CHEEK, hipH: HIP_H, seatUp, head: headAt, reach: REACH_L, hem } = who.build, rests = { ...RESTS, ...who.rests };
  /** Where his eyes belong: the player's place in the other chair, less what he is smaller. */
  const toward = new Spring(0, 5), inPlace = (p: Pose) => { const t = headTransform(p), f = who.build.follow; t.y += headAt[0]; t.z -= headAt[1]; if (f) { t.x = clamp(t.x + f[0] * toward.x * discAt(as.place.x).x, -0.24, 0.24); t.z -= f[1] * toward.x; } return t; };
  if (!who.face.ownSmile) fitSmile(meshes);
  const root = new THREE.Group(); root.name = 'opponent';
  model.rotation.y = Math.PI; root.add(model); // files face +z
  const rig = new Rig(root, model, o.bones);
  if (rig.missing.length) throw new Error(`people: skeleton lacks ${rig.missing.join(', ')}`);
  const arms = { r: new Arm(rig, 'r', v(0, 0, -1)), l: new Arm(rig, 'l', v(0, 0, -1)) }, hands = { r: new Hand('r', arms.r, 1), l: new Hand('l', arms.l, -1) }, skin = meshes.find((m) => (m.material as THREE.Material).name === 'hands' || m.name === 'hands'), face = new Face(who.scripts, who.moods, who.tense, who.face.lids?.[2], new Lids(meshes, rig, who.face.iris), who.face.open), rand = rng(7);
  if (!skin) throw new Error('people: no hands mesh');
  face.whole = !!who.face.ownSmile;
  { const cloth = meshes.find((m) => m.name === 'cloth' || (m.material as THREE.Material).name === 'cloth'); if (cloth && who.shirt) tailorShirt(cloth, who.shirt); }
  sculptForearms(skin, rig, [arms.r, arms.l], 0, who.arms); arms.r.fit(skin); arms.l.fit(skin); sculptForearms(skin, rig, [arms.r, arms.l], quality === 'high' ? 3 : 2, who.arms); { const cloth = meshes.find((m) => m.name === 'cloth' || (m.material as THREE.Material).name === 'cloth'); if (cloth) { const d = fitCuffs(skin, cloth, rig, [arms.r, arms.l], who.arms); if (d) meshes.push(d); } if (cloth) trimForearms(skin, cloth, rig, [arms.r, arms.l]); } // the few points are enough to know where they touch
  for (const a of [arms.r, arms.l]) a.roll = { upper: 0, lower: 0.42, twist: 0.88 };
  const ground = new HandGround();
  const bind = SPINE.map((n) => rig.bind(rig.has(n) ? n : 'spine1').clone());
  const eyeBind = rig.has('eye_l') ? rig.bind('eye_l').clone().add(rig.bind('eye_r')).multiplyScalar(0.5) : bind[5]!.clone().add(v(0, 0.05, -0.1)); eyeBind.z -= 0.011;
  const apart = rig.has('eye_l') ? Math.abs(rig.bind('eye_l').x - rig.bind('eye_r').x) / 2 : 0.0335; // half the way between his eyes
  const hipDrop = bind[0]!.y - (rig.bind('thigh_l').y + rig.bind('thigh_r').y) / 2;

  let pose: Pose = { side: 0, forward: 0, rise: 0, yaw: 0 }, aim: AimPreview | null = null, last: AimPreview = { place: 0, aim: 0, drag: 0 }, mood: Mood = 'waiting', forced: string | null = null;
  let flickT = -1, time = 0, target: THREE.Vector3 | null = null, clearAim = false, held: THREE.Vector3 | null = null; const heldAt = v(0, 0.03, 0.3);
  const eyes = new Gaze(rng(53)), discs: Seen[] = [], youAt = v(); let youKnown = false, calmed = false, aimSpot = 0, aimNext = 0, later: { m: Moment; at: number } | null = null, acted = false;
  const ps = { side: new Spring(0, 11), forward: new Spring(0, 11), rise: new Spring(0, 11), yaw: new Spring(0, 11) };
  const as = { place: new Spring(0, 14), aim: new Spring(0, 16), drag: new Spring(0, 22) };
  const chest = new Spring(0, 7), lift = new Spring(0, 9), slide = new Spring(0, 9), lean = new Spring(0, 6), hip0 = v(); let shooter: 'l' | 'r' = 'r', below = true, coverAge = 99; const covered = v(9, 9, 9);
  const mover = new Mover(rng(41), { ...MOVES, ...who.moves }), hop = new Spring(0, 9), sw = Object.fromEntries(Object.keys(NO_SWAY).map((k) => [k, new Spring(0, 5)])) as Record<keyof Sway, Spring>, shaken: V3 = [0, 0, 0];
  const headYaw = new Spring(0, 7), headPitch = new Spring(0.2, 7), eyeYaw = new Spring(0, 75), eyePitch = new Spring(0, 75);
  const eye = v(), s = { a: 0.2, c: 0.35, r: 0 };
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

  const spot = v();
  /** How far along his line the first disc lies, or the middle of the board. */
  function reachOf(d: THREE.Vector3, dir: THREE.Vector3): number { let best = Math.max(0.2, -(d.x * dir.x + d.z * dir.z)); for (const q of discs) { const x = q.x - d.x, z = q.z - d.z, s = x * dir.x + z * dir.z; if (s > 0.05 && s < best && Math.abs(x * dir.z - z * dir.x) < 0.032) best = s; } return best; }
  function gazeTarget(): THREE.Vector3 {
    const you = youKnown ? youAt.clone() : v(0, HEAD_REST.y - 0.01, -HEAD_REST.z), d = discAt(as.place.x), dir = shotDir(as.place.x, as.aim.x), g = face.gaze, busy = !!aim || !!held || Math.max(hands.r.on.x, hands.l.on.x) > 0.5;
    if (!face.busy && time > nextLook) { lookUntil = time + 0.7 + rand() * 1.5; nextLook = lookUntil + 3 + rand() * 7; if (rand() < 0.6) face.blinkSoon(); }
    let t: THREE.Vector3; const watching = eyes.on && (!g || g === 'board');
    if (busy && flickT < 0 && !(held && !aim && g && g !== 'board')) { // the disc, the line, and what he means to hit: from one to the other, never along it
      if (time > aimNext) { aimNext = time + 0.35 + rand() * 0.8; aimSpot = rand() < 0.35 ? 0 : aimSpot === 2 ? 1 : 2; }
      if (held || aimSpot === 0) t = held ? held.clone() : d; else { const s = aimSpot === 1 ? 0.13 : reachOf(d, dir); t = d.clone().addScaledVector(dir, s).setY(0); }
    }
    else if (watching) t = eyes.at.clone();
    else if (g === 'you') t = face.body.pitch > 0.13 ? v(0.05, 0, 0.24) : you; // with his head hung he looks down, not up at you from under his brows
    else if (g === 'away') t = v(0.55 * (face.now.variant % 2 ? 1 : -1), 0.28, -0.9); else if (g === 'down') t = v(0.05, 0, 0.24); else if (g === 'hand') { t = rig.at(`middle1_${shooter}`).clone(); }
    else if (g === 'board') t = eyes.at.clone(); // where it happened
    else if (mover.look) t = v(...mover.look); else if (target) t = target.clone();
    else t = time < lookUntil ? you : spot.clone();
    if (watching || busy) sacc.set(0, 0, 0); else if (!g && !mover.look && !target && time >= lookUntil && time > nextSacc && discs.length) { const n = Math.floor(rand() * (discs.length + 1)), q = discs[n]; if (q && Math.hypot(q.x, q.z) < 0.33) spot.set(q.x, 0, q.z); else spot.set(0, 0, 0); } // at rest he goes over the board from disc to disc
    if (!watching) eyes.rest(t); if (!watching && !busy && time > nextSacc) { // small jumps between points of interest, never a glide
      nextSacc = time + 0.25 + rand() * (face.busy ? 0.9 : 1.9); const near = 0.03;
      sacc.set((rand() - 0.5) * 2 * near, (rand() - 0.5) * near * (near < 0.05 ? 1 : 0.15), (rand() - 0.5) * 2 * near);
    }
    return t.add(sacc);
  }
  /** Nobody sits quite still while he lines up; he does as he winds up. Radians of extra roll. */
  function balance(act: boolean): number { return act ? (1 - 0.85 * clamp(Math.max(hands.r.drag.x, hands.l.drag.x) * 1.6)) * (0.010 * Math.sin(time * 1.3) + 0.005 * Math.sin(time * 2.9 + 1)) : 0; }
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
    const { arm: A, m, side: sd } = H, k = smooth(H.on.x), S = rig.at(`upperarm_${sd}`).clone(), R = H.rest.step(rest, dt, mover.name ? mover.pace : 6.5), lay = clamp(R.lay), torso = trunk;
    // the resting wrist goes along with a lean, and never farther than the arm reaches
    const w = v(m * R.pos[0], R.pos[1], R.pos[2]), hd = clamp(R.head); if (hd > 0.001) w.lerp(rig.carry('head', w.clone().sub(headHome).add(bind[5]!)), hd); w.x += sway * lay;
    const free = H.clear.step(brace ? 1 : 0, dt) * lay; w.z = Math.max(w.z, lerp(w.z, 0.578, free * smooth((Math.abs(S.x - w.x) - 0.17) / 0.14))); // a lean lifts this shoulder: the hand comes back to the table edge rather than in toward the board
    const dy = w.y - S.y, far = Math.sqrt(Math.max(0.01, REACH_L ** 2 - dy * dy)), dz = clamp(w.z - S.z, -far, far), dx = Math.sqrt(far * far - dz * dz); w.set(S.x + clamp(w.x - S.x, -dx, dx), w.y, S.z + dz); w.z = Math.max(w.z, lerp(w.z, Math.sqrt(Math.max(0, hem ** 2 - w.x ** 2)) + 0.2, free)); /* and the fingers stay off the rail */ // sideways toward the shoulder first, back from the table only if that is not enough
    if (!H.started) { H.x.snap(w.x); H.z.snap(w.z); } w.x = H.x.step(w.x, dt); w.z = H.z.step(w.z, dt);
    if (lay < 0.5) { mover.shaking(sd, shaken); const q = 1 - 2 * lay; w.x += m * shaken[0] * q; w.y += shaken[1] * q; w.z += shaken[2] * q; }
    const fq = A.orient(v(m * R.fwd[0], R.fwd[1], R.fwd[2]).normalize(), v(m * R.back[0], R.back[1], R.back[2]).normalize()); if (hd > 0.001) fq.premultiply(q().slerp(headQ, hd));
    const restQ = (l: THREE.Vector3) => lay > 0.999 ? lying(A, m, l, R.turn + drift(time, 11 + m) * 0.02, 0.05) : fq.clone().slerp(lying(A, m, l, R.turn, 0.05), lay);
    const gr = smooth(H.grip.x), f = k > 0.001 ? between(A, flickPose(A, { place: H.place.x, aim: H.aim.x, drag: H.drag.x }, H.t, S, FLICK.strike, 0.022, H.dip.x), gr > 0.001 ? carryPose(A, heldAt, S) : null!, gr) : null; let base = f ? mix(R.shape, f.shape, k) : R.shape; const gone = H.fade.step(0, dt); if (H.old && gone > 0.002) base = mix(base, H.old, gone); H.last = base;
    const bent: HandShape = { ...base }; const pat = mover.hand === sd ? mover.lift * lay * (1 - k) : 0, tap = mover.hand === sd ? mover.drum * lay * (1 - k) : 0; FINGERS.forEach((n, i) => { bent[n] = bend(base[n], H.fingers[i]!.x - (tap > 0 ? 11 * tap * Math.max(0, Math.sin(2 * Math.PI * (time * 1.9 + i * 0.17))) ** 2 : 0) - 13 * pat); }); const cloud = A.cloud(bent), palm = [0, 1], all = [0, 1, 2, 3, 4, 5], hop = clamp(H.rest.speed * 0.075, 0, 0.032) * (1 - k);
    if (!f) H.dip.snap(0); else if (H.t < 0) H.dip.step(k > 0.5 && gr < 0.5 ? clamp(H.dip.x + H.high * DIP.gain, 0, DIP.most * (1 - smooth((Math.abs(H.aim.x) - 0.75) / 0.35))) : 0, dt); const seat = w.clone(); let top = -9; // how high the wrist must be for the skin to clear or touch what is under it
    const at = (h: THREE.Quaternion): THREE.Vector3 => {
      const p = w.clone(); if (lay > 0.001) { const c = p.y + A.lift(cloud, h, p, under, palm); seat.copy(p).setY(c + 0.0022); p.y = lerp(p.y, seat.y, lay); }
      if (f) { p.lerp(f.at(h), k); p.y += 0.055 * Math.sin(Math.PI * k) + 0.03 * k * gone; } p.y += hop;
      top = p.y + A.lift(cloud, h, p, under, all) + 0.0022; const ax = A.elbow.x - p.x, az = A.elbow.z - p.z, al = Math.hypot(ax, az) || 1; for (let i = 0; i < 4; i++) { const t = (i * 0.03) / A.L2; for (const o of [-1, 0, 1]) top = Math.max(top, under(p.x + ax * t - (az / al) * 0.027 * o, p.z + az * t + (ax / al) * 0.027 * o) + (o ? 0.024 : 0.031) + 0.0015 * i - (A.elbow.y - p.y) * t); } // skin, then the last nine centimetres of forearm, as broad as it is
      return p.setY(H.started ? Math.max(p.y, H.up.x, top - 0.004) : Math.max(p.y, top));
    };
    const lim: Limits = { ...EASY }; for (const n in lim) lim[n as keyof Limits] = lerp(EASY[n as keyof Limits], REACH[n as keyof Limits], Math.max(k, 1 - lay));
    const el = v(m * R.elbow[0], R.elbow[1], R.elbow[2]), Q = A.pose((l) => (f ? restQ(l).slerp(f.q, k) : restQ(l)), at, bent, dt, torso, lim, el, smooth((clamp(R.head) - 0.7) / 0.3) * (1 - lay) * (1 - k));
    H.high = f ? A.wrist.y + A.reach(bent, 'index', Q).y - 0.0135 : 0;
    // rises at once, sinks softly; fingers find the surface by bending at the knuckle
    if (top > H.up.x) { H.up.step(top, dt, 32); H.up.x = Math.max(H.up.x, top - 0.004); } else H.up.step(top, dt, 14);
    const find = lay * (1 - k) * clamp(1 - H.rest.speed * 3), feel = find > 0.01 && (!H.felt || H.rest.speed > 0.004 || ++H.wait >= (m > 0 ? 5 : 6)); if (feel) { H.wait = 0; H.felt = A.drape(base, Q, seat, under); } if (find <= 0.01) H.felt = null; const want = H.felt ?? [0, 0, 0, 0]; /* a hand that lies still feels the table a dozen times a second, not at every picture */ H.fingers.forEach((s, i) => (H.started ? s.step(want[i]! * find, dt) : s.snap(want[i]! * find))); H.started = true;
    H.reach.step(clamp((S.distanceTo(A.wrist) - 0.45) * 8) * Math.max(k, lay), dt);
  }

  function update(dt: number): void {
    dt = clamp(dt, 0, 0.1); time += dt;
    if (flickT >= 0) { flickT += dt; if (flickT > FLICK.back) { flickT = -1; if (clearAim) { aim = null; clearAim = false; } } }
    if (held) { heldAt.copy(held); last = { place: Math.atan2(held.x, held.z), aim: 0, drag: 0 }; } else if (aim) last = aim;
    const act = !!aim || !!held || flickT >= 0; if (aim && !acted) face.hush(); acted = !!aim; /* he can pick up a disc and still smile about the last one, but not line up */ if (later && time > later.at) { const m = later.m; later = null; if (!acted) face.feel(m); } eyes.step(dt, discs, eye); for (const H of [hands.r, hands.l]) { if (H.on.x < 0.05) H.grip.snap(held ? 1 : 0); else H.grip.step(held ? 1 : 0, dt); }
    
    mover.update(dt, !calmed && !act && !forced && !face.busy && seatEffort(pose) < 0.3 && mood === 'waiting' && hands.r.on.x < 0.02 && hands.l.on.x < 0.02); if (mover.name && (act || forced || (mood !== 'waiting' && mover.moves[mover.name]!.often > 0))) mover.leave();
    const W = {} as Sway; for (const n in sw) W[n as keyof Sway] = sw[n as keyof Sway].step(mover.body[n as keyof Sway], dt, act ? 8 : 4.6);
    choose(act); const onDisc = Math.max(hands.r.on.x, hands.l.on.x);
    if (!act && onDisc < 0.02) { as.place.snap(last.place); as.aim.snap(last.aim); }
    as.place.step(last.place, dt); as.aim.step(last.aim, dt); if (flickT < 0) as.drag.step(aim ? aim.drag : 0, dt);
    for (const sd of ['r', 'l'] as const) { const H = hands[sd], other = hands[sd === 'r' ? 'l' : 'r'], go = act && !mover.leaving && sd === shooter && other.on.x < 0.3 && (H.on.x > 0.05 || arms.r.wrist.x - arms.l.wrist.x > (sd === 'l' ? 0.3 : 0.2)); if (sd === shooter && flickT >= 0) H.t = flickT; else if (H.t >= 0 && (go || H.on.x < 0.02)) { H.old = H.last; H.fade.snap(1); H.t = -1; } if (sd === shooter && (go || flickT >= 0 || H.on.x < 0.02)) { if (H.on.x < 0.02) { H.place.snap(last.place); H.aim.snap(last.aim); H.drag.snap(0); } H.place.step(last.place, dt); H.aim.step(last.aim, dt); if (flickT < 0) H.drag.step(aim ? aim.drag : 0, dt); } H.on.step(go ? 1 : 0, dt, go ? 7.5 : 6); }
    face.mood = act && !face.busy ? 'aiming' : mood; face.update(dt, clamp((who.face.lids?.[0] ?? 0.25) + Math.max(0, eyePitch.x) * (who.face.lids?.[1] ?? 1.7), 0.1, 0.76));
    if (face.wants) { const n = face.wants; face.wants = null; if (!calmed && !act && !forced && hands.r.on.x < 0.02 && hands.l.on.x < 0.02 && seatEffort(pose) < 0.3) { mover.play(n, shooter === 'l' && rand() < 0.5); if (n === 'fold') { rest = 'folded'; nextRest = time + 10; } else if (n !== 'fold') { rest = 'apart'; nextRest = Math.max(nextRest, time + 5); } } }
    const B = calmed ? calm(face.body) : face.body, breath = Math.sin(time * 1.55) * 0.5 + Math.sin(time * 3.1 - 0.6) * 0.12, laugh = calmed ? 0 : face.ha;

    toward.step(act ? 1 : 0, dt);
    // --- head place from the lean, plus the smallest signs of life
    const h = inPlace({ side: ps.side.step(pose.side, dt), forward: ps.forward.step(pose.forward, dt), rise: ps.rise.step(pose.rise, dt), yaw: ps.yaw.step(pose.yaw, dt) }), effort = seatEffort(pose);
    if (time > nextRest) { nextRest = time + 8 + rand() * 14; if (!act && !forced) { rest = rand() < 0.68 ? 'folded' : 'apart'; shift = (rand() - 0.5) * 2; } }
    const still = act ? 0.35 : 1, E = v(h.x + drift(time, 5) * 0.0045 * still + shift * 0.004, h.y - B.slump + breath * 0.0018 * B.breath - laugh * 0.0045 - Math.min(0.02, Math.abs(ps.side.v) * 0.012), h.z - B.lean + drift(time, 6) * 0.004 * still); E.x += W.x; E.y += W.y + (hop.step(calmed ? 0 : mover.bounce, dt) > 1e-4 ? hop.x * (Math.abs(Math.sin(time * 2 * Math.PI * 1.45)) - 0.35) : 0); E.z += W.z; // on the way from side to side the head dips: he goes over in an arc
    // --- hips: how far he goes over follows from where his head has to be; while he lines up he is never on both cheeks. What the roll does not give, a shuffle on the seat does
    const side = Math.abs(h.x) > 0.02 ? Math.sign(h.x) : (act && Math.sign(lean.x)) || (shooter === 'r' ? 1 : -1), over = Math.asin(clamp(Math.abs(h.x) / 0.8, 0, 0.6)), want = lean.step(side * Math.min(0.42, over * 1.18 + (act ? 0.1 * (1 - over * 2.5) : 0) + ps.rise.x * 0.12) + side * balance(act), dt, 6);
    slide.step(clamp(h.x - 0.8 * Math.sin(want) - CHEEK * Math.sign(want) * (1 - Math.cos(want)), -0.075, 0.075), dt); const tl = lift.step(ps.rise.x * 0.14 * side, dt);
    hip0.set(slide.x, SEAT_TOP + seatUp + HIP_H + 0.018 * ps.rise.x, CHAIR_Z + 0.05 - clamp(0.05 * ps.forward.x + 0.12 * ps.rise.x + 0.05 * Math.abs(ps.side.x), 0, 0.17)); // he shuffles forward on the seat to lean in; never off it
    // --- where he looks decides how the head sits
    const look3 = gazeTarget(), to = look3.clone().sub(eye.lengthSq() ? eye : E), gy = Math.atan2(to.x, -to.z), gp = Math.atan2(-to.y, Math.hypot(to.x, to.z));
    const hy = headYaw.step(clamp(h.yaw + (gy - h.yaw) * 0.55, -0.9, 0.9) + B.yaw + W.yaw, dt, 6.5), hp = headPitch.step(Math.min(clamp(gp * 0.58 - 0.02, -0.25, 0.62) + B.pitch + W.pitch, gp + EYES_UP), dt, gp + 0.1 < headPitch.x ? 10 : 6.5), hr = s.r * 0.3 + B.roll + W.roll + drift(time, 9) * 0.008;
    headQ.setFromAxisAngle(AY, -hy).multiply(tq.setFromAxisAngle(AZ, -hr)).multiply(tq.setFromAxisAngle(AX, -hp + laugh * 0.016));
    // --- shoulders turn into the shot; hinge, curl and roll are solved so that the eyes land exactly on E
    const far = (m: number) => m * hands[m > 0 ? 'r' : 'l'].on.x * clamp((v(h.x + m * 0.2, 0.2, h.z + 0.08).distanceTo(discAt(as.place.x)) - 0.4) * 2.6, 0, 0.62), ty = chest.step(far(1) + far(-1) - hy * 0.22 - W.turn + drift(time, 3) * 0.02 * still, dt);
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
    const pel = rig.part('pelvis'); pel.pos.copy(Pn[0]!);
    const hipQ = q().setFromAxisAngle(AY, ty * TURN[0]!).multiply(tq.setFromAxisAngle(AZ, -s.r * ROLL[0]! - tl)).multiply(tq.setFromAxisAngle(AX, -(s.a * HINGE[0]! + s.c * CURL[0]!) + 0.16));
    for (let i = 0; i < 5; i++) rig.set(SPINE[i]!, i === 0 ? hipQ : D[i]!);
    rig.set('head', headQ);
    const top = rig.has('spine3') ? 'spine3' : 'spine1', br = breath * B.breath, shrug = B.shrug + W.shrug + laugh * 0.0085;
    rig.delta(top).multiply(tq.setFromAxisAngle(AX, br * 0.008 - laugh * 0.03)); // the belly jerks, the chest follows
    for (const sd of ['l', 'r'] as const) rig.set(`clavicle_${sd}`, q().copy(rig.delta(top)).multiply(tq.setFromAxisAngle(AZ, (sd === 'r' ? 1 : -1) * (br * 0.012 + shrug * 5.5 - 0.22 * hands[sd].reach.x * (1 - hands[sd].on.x)))).multiply(tq.setFromAxisAngle(AY, (sd === 'r' ? 1 : -1) * (0.16 + 0.24 * hands[sd].reach.x))));
    // the last millimetres are the give of the cushion and of the back
    eye.copy(rig.carry('head', eyeBind)); const give = E.clone().sub(eye).clampLength(0, 0.03); give.y = clamp(give.y, -0.012, 0.012); pel.pos.add(give); eye.copy(rig.carry('head', eyeBind));

    // --- legs: feet flat under the table, knees apart
    for (const sd of ['l', 'r'] as const) {
      const m = sd === 'r' ? 1 : -1, hipJ = rig.at(`thigh_${sd}`).clone(), foot = v(m * (0.17 + 0.03 * Math.max(0, m * h.x * 4)), FLOOR + 0.085, 0.42 + (sd === 'r' ? 0.03 : -0.02)), pole0 = v(m * 0.12, 1, -0.55), th = rig.bind(`thigh_${sd}`), kn = rig.bind(`calf_${sd}`), an = rig.bind(`foot_${sd}`);
      const L1 = th.distanceTo(kn), L2 = kn.distanceTo(an), dv = foot.clone().sub(hipJ), dl = clamp(dv.length(), 0.2, (L1 + L2) * 0.997); dv.normalize(); const a = (L1 * L1 - L2 * L2 + dl * dl) / (2 * dl), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a)), pole = pole0; pole.addScaledVector(dv, -pole.dot(dv)).normalize();
      const K = hipJ.clone().addScaledVector(dv, a).addScaledVector(pole, hh), F = hipJ.clone().addScaledVector(dv, dl), side0 = v().crossVectors(v(0, -1, 0), v(0, 0, -1)), side1 = v().crossVectors(dv, pole);
      rig.set(`thigh_${sd}`, turn(kn.clone().sub(th), side0, K.clone().sub(hipJ), side1)); rig.set(`calf_${sd}`, turn(an.clone().sub(kn), side0, F.clone().sub(K), side1)); rig.set(`foot_${sd}`, q().setFromAxisAngle(AY, -m * 0.16)); rig.set(`ball_${sd}`, q().setFromAxisAngle(AY, -m * 0.16));
    }

    // --- arms: the left hand first, since the right one may lie on it
    const own = (mover.leaving || (!act && !forced)) && mover.name, name = forced ?? (act || effort > 0.35 ? 'brace' : rest), hold = rests[name]!, sway = h.x * (name === 'brace' ? 0.2 : 0.5); ['pelvis', 'spine1', 'spine2', 'spine3'].forEach((n, i) => trunk[i]!.copy(rig.at(n)));
    const near = (g: Ground): Ground => (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < TABLE_HALF + 0.03 ? g(x, z) : FLOOR);
    moveArm(hands.l, (own && mover.l) || hold.l, sway, dt, ground.table, name === 'brace'); /* only a hand that lies on the table can be lain upon */ below = hands.l.rest.lay > 0.97 && (below ? arms.l.wrist.y < TABLE_TOP + 0.13 : arms.l.wrist.y < TABLE_TOP + 0.075 && (arms.r.wrist.y > arms.l.wrist.y + 0.012 || arms.r.wrist.x - arms.l.wrist.x > 0.3)) /* never slipped in under a hand that is already down: that threw it up */; { const w = arms.l.wrist, still = below && covered.distanceTo(w) < 0.0008 && ++coverAge < 8; if (!still) { ground.clear(); coverAge = 0; if (below) { ground.cover(rig, 'l', arms.l); covered.copy(w); } else covered.set(9, 9, 9); } } moveArm(hands.r, (own && mover.r) || hold.r, sway, dt, ground.any, name === 'brace');

    // --- eyes do the rest of the looking
    const loc = look3.clone().sub(eye).applyQuaternion(headQ.clone().invert());
    eyeYaw.step(clamp(Math.atan2(loc.x, -loc.z), -0.6, 0.6), dt); eyePitch.step(clamp(Math.atan2(-loc.y, Math.hypot(loc.x, loc.z)), -EYES_UP, 0.55), dt, eyePitch.x > 0.12 && loc.y > 0 ? 24 : 75);
    const verge = Math.atan(apart / Math.max(0.3, loc.length())) + (who.face.inward ?? -0.028); // each eye turns in to meet the other on the target; the pupil itself points a little outward of what one looks at
    for (const [n, m] of [['eye_l', 1], ['eye_r', -1]] as const) rig.set(n, q().copy(headQ).multiply(tq.setFromAxisAngle(AY, -eyeYaw.x - m * verge)).multiply(tq.setFromAxisAngle(AX, -eyePitch.x)));
    rig.commit(); face.apply(meshes, look.expr, [-eyePitch.x, -eyePitch.x]);
  }

  /** Reduced motion: only a quarter of what the body does goes with the face. */
  const calm = (b: Body): Body => ({ pitch: b.pitch * 0.25, yaw: b.yaw * 0.25, roll: b.roll * 0.25, slump: b.slump * 0.25, shrug: b.shrug * 0.25, lean: b.lean * 0.25, breath: b.breath });
  const inward = (p: { x: number; y: number; z: number }, o: THREE.Vector3) => o.set(p.x, p.y, p.z).applyQuaternion(tq.copy(root.quaternion).invert()); // he may have been turned round for the far chair
  const view: Opponent = {
    root, light: look.light, expr: look.expr, face, rig, eye, arms,
    setPose(p) { pose = { ...p }; },
    setAim(a) { if (a) { aim = { ...a }; clearAim = false; } else if (flickT >= 0) clearAim = true; else aim = null; },
    flick() { flickT = 0; if (!aim) { aim = { ...last }; clearAim = true; } },
    setCarry(p) { held = p ? v(p.x, p.y, p.z) : null; },
    setMood(m) { mood = m; }, react(r) { face.react(r); }, reactToShot(g, own) { face.shot(g, own); }, setStill(on) { if (on && !calmed) mover.leave(); calmed = on; },
    feel(m) { if (m.kind === 'round' || m.kind === 'match' || m.kind === 'after') later = { m, at: time + (face.busy ? 0.7 : 0.15) }; else if (!aim) face.feel(m); }, // the last shot has its moment first
    watch(all, you) { discs.length = all.length; for (let i = 0; i < all.length; i++) { const p = inward(all[i]!, tmp); discs[i] = Object.assign(discs[i] ?? { id: 0, x: 0, y: 0, z: 0 }, { id: all[i]!.id, x: p.x, y: p.y, z: p.z }); } youKnown = !!you; if (you) inward(you, youAt); },
    anticipate(t) { face.anticipate(t); },
    pause() { if (calmed) return 0; const n = mover.name; if (n && mover.moves[n]!.often === 0) return Math.max(0, mover.moves[n]!.len - mover.time - 0.5); const t = face.gestureIn; return t === null ? 0 : t + 1.2; },
    lookAt(t) { target = t ? inward(t, v()) : null; },
    move(n, flip) { if (n) mover.play(n, flip); else mover.leave(); },
    hold(n) { forced = n && rests[n] ? n : null; },
    update,
    settle(seconds = 2) { for (let t = 0; t < seconds; t += 1 / 30) update(1 / 30); },
    dispose() { for (const m of meshes) { m.geometry.dispose(); m.skeleton.dispose(); } for (const m of new Set(Object.values(look.byName))) m.dispose(); for (const t of look.textures) t.dispose(); root.removeFromParent(); },
  };
  look.light.room('bar'); view.settle(0.5);
  return view;
}
