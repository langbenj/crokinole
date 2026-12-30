/** Two-bone arm with a searched elbow, a posable hand, and flick poses. Works on parts, so it serves both the opponent and the player's own arm. */
import * as THREE from 'three';
import { FINGERS, type Finger, type Side } from './bonemap.ts';
import { turn, twistOf, type Rig } from './rig.ts';
import { clamp, lerp, smooth, solidAt, Spring, TABLE_HALF, TABLE_TOP } from './motion.ts';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), q = () => new THREE.Quaternion();
const DEG = Math.PI / 180;
const DIGITS = ['thumb', ...FINGERS];

/** Finger flexion in degrees at the three joints, plus sideways spread (index: toward the thumb; others: toward the little finger). */
export type Curl = [number, number, number, number];
/** Thumb segment directions in hand axes: [forward, out of the back of the hand, toward the index side]. */
export type Thumb = [[number, number, number], [number, number, number], [number, number, number]];
export interface HandShape { index: Curl; middle: Curl; ring: Curl; pinky: Curl; thumb: Thumb }

export const SHAPES: Record<'relaxed' | 'flat' | 'loaded' | 'released' | 'drape' | 'over' | 'under' | 'chin' | 'offer', HandShape> = {
  relaxed: { index: [16, 26, 14, 2], middle: [22, 32, 16, 0], ring: [26, 36, 18, 1], pinky: [28, 38, 20, 6], thumb: [[0.66, -0.3, 0.69], [0.84, -0.26, 0.48], [0.93, -0.24, 0.28]] },
  flat: { index: [3, 8, 5, 5], middle: [2, 7, 5, 0], ring: [3, 8, 5, 4], pinky: [4, 10, 6, 11], thumb: [[0.55, -0.12, 0.83], [0.72, -0.1, 0.69], [0.82, -0.08, 0.57]] },
  drape: { index: [14, 18, 10, 2], middle: [16, 20, 10, 0], ring: [18, 24, 12, 1], pinky: [20, 26, 14, 4], thumb: [[0.7, -0.22, 0.68], [0.86, -0.22, 0.46], [0.93, -0.2, 0.3]] },
  // index and thumb close a ring, the others stay loosely open and out of the way (the thumb is solved onto the nail at run time)
  loaded: { index: [56, 46, 22, 0], middle: [-4, 20, 10, 0], ring: [-6, 24, 12, 2], pinky: [-12, 24, 12, 7], thumb: [[0.62, -0.62, 0.48], [0.8, -0.6, 0.05], [0.82, -0.5, -0.28]] },
  released: { index: [2, 6, 4, 1], middle: [-2, 16, 8, 0], ring: [0, 20, 10, 2], pinky: [-4, 22, 11, 8], thumb: [[0.55, -0.42, 0.72], [0.74, -0.36, 0.56], [0.86, -0.26, 0.42]] },
  // lying across the back of the other hand: fingers together, bending down over its edge
  over: { index: [22, 28, 13, -4], middle: [26, 32, 15, 0], ring: [30, 36, 17, -3], pinky: [33, 40, 19, -7], thumb: [[0.78, -0.3, 0.55], [0.9, -0.3, 0.3], [0.94, -0.3, 0.1]] },
  // and the one that lies on the table under it
  under: { index: [18, 28, 14, -3], middle: [21, 31, 15, 0], ring: [24, 34, 16, -3], pinky: [27, 36, 17, -7], thumb: [[0.78, -0.26, 0.57], [0.91, -0.26, 0.32], [0.96, -0.22, 0.12]] },
  // a loose fist to lean the chin on, index a little straighter
  chin: { index: [48, 62, 30, 1], middle: [58, 74, 38, 0], ring: [63, 78, 40, 0], pinky: [64, 74, 38, 1], thumb: [[0.68, -0.34, 0.65], [0.86, -0.36, 0.36], [0.94, -0.33, 0.1]] },
  // palm up in a shrug
  offer: { index: [8, 18, 9, 5], middle: [14, 24, 12, 0], ring: [19, 30, 14, 2], pinky: [18, 32, 16, 9], thumb: [[0.6, -0.16, 0.78], [0.76, -0.14, 0.63], [0.85, -0.16, 0.5]] },
};

export function mix(a: HandShape, b: HandShape, t: number): HandShape {
  const c = (x: Curl, y: Curl) => x.map((n, i) => lerp(n, y[i]!, t)) as Curl;
  return { index: c(a.index, b.index), middle: c(a.middle, b.middle), ring: c(a.ring, b.ring), pinky: c(a.pinky, b.pinky), thumb: a.thumb.map((d, i) => d.map((n, j) => lerp(n, b.thumb[i]![j]!, t))) as Thumb };
}

/** What a wrist and a forearm can do, in radians: palm-ward, backward, toward the little finger, toward the thumb, palm turned down, palm turned up (from thumb-up). */
export interface Limits { flex: number; ext: number; ulnar: number; radial: number; pron: number; sup: number }
/** Comfortable at rest, and the most anybody at this table does while holding or shooting: a wrist that bends further than this looks broken, whatever it is doing. */
export const EASY: Limits = { flex: 0.36, ext: 0.5, ulnar: 0.32, radial: 0.26, pron: 1.45, sup: 1.2 }, REACH: Limits = { flex: 0.42, ext: 0.42, ulnar: 0.32, radial: 0.24, pron: 1.5, sup: 1.2 };
/** For an arm of which only hand and cuff are ever seen: the turn that a real shoulder would give may come out of the sleeve. */
const SLEEVE: Limits = { ...REACH, pron: 2.3 };
/** Follows x near zero and eases into the limit k, so a joint never slams into its stop. */
const soft = (x: number, k: number) => x / Math.pow(1 + (Math.abs(x) / k) ** 4, 0.25);
export type Ground = (x: number, z: number) => number;
/** Skin points of a hand shape in the hand's own space: x, y, z and the digit (0 palm, 1 thumb .. 5 little finger). */
export type Cloud = Float32Array[];

export class Arm {
  /** Hand axes in the bind pose: forward along the hand, out of the back, and from little finger to index. */
  readonly fwd = v(); readonly back = v(); readonly radial = v();
  private hinge = v(); private upDir = v(); private loDir = v(); private hingeUp = v();
  readonly L1: number; readonly L2: number;
  private bindDir = new Map<string, { dir: THREE.Vector3; len: number }>();
  private swivel = new Spring(0, 9); private started = false;
  readonly elbow = v(); readonly wrist = v(); /** how far the trunk reaches forward of the spine, metres, with room for the arm: elbow and forearm stay out of it */ front = 0.215;
  readonly n: (p: string) => string;
  /** `forward` is where the person faces in the bind pose, root space. */
  constructor(private rig: Rig, readonly side: Side, forward: THREE.Vector3) {
    this.n = (p) => `${p}_${side}`;
    const b = (p: string) => rig.bind(this.n(p));
    const S = b('upperarm'), E = b('lowerarm'), W = b('hand');
    this.L1 = S.distanceTo(E); this.L2 = E.distanceTo(W);
    this.upDir.subVectors(E, S).normalize(); this.loDir.subVectors(W, E).normalize();
    this.hinge.crossVectors(this.upDir, this.loDir);
    if (this.hinge.length() < 0.2) this.hinge.crossVectors(this.upDir, forward); // nearly straight in the bind pose
    this.hinge.addScaledVector(this.upDir, -this.hinge.dot(this.upDir)).normalize();
    this.hingeUp.copy(this.hinge);
    this.hinge.addScaledVector(this.loDir, -this.hinge.dot(this.loDir)).normalize();
    if (!DIGITS.every((d) => rig.has(this.n(`${d}1`)))) throw new Error('people: the hand needs finger bones');
    this.radial.subVectors(b('index1'), b('pinky1'));
    this.fwd.addVectors(b('index1'), b('middle1')).add(b('ring1')).multiplyScalar(1 / 3).sub(W).normalize();
    this.radial.addScaledVector(this.fwd, -this.radial.dot(this.fwd)).normalize();
    this.back.crossVectors(this.fwd, this.radial).multiplyScalar(side === 'r' ? 1 : -1);
    for (const d of DIGITS) for (let i = 1; i <= 3; i++) {
      const nx = rig.has(this.n(`${d}${i + 1}`)) ? b(`${d}${i + 1}`) : null, dir = v();
      if (nx) dir.subVectors(nx, b(`${d}${i}`)); else { const p = this.bindDir.get(`${d}${i - 1}`)!; dir.copy(p.dir).multiplyScalar(p.len * 0.85); }
      this.bindDir.set(`${d}${i}`, { len: dir.length(), dir: dir.clone().normalize() });
    }
  }
  /** Hand delta for given root-space forward and back-of-hand directions. */
  orient(fwd: THREE.Vector3, back: THREE.Vector3, out = q()): THREE.Quaternion { return turn(this.fwd, this.back, fwd, back, out); }

  /** Per-phalanx rotation in bind space, before the hand's own delta. */
  private local(shape: HandShape, d: string, i: number, flexBefore: number): { q: THREE.Quaternion; flex: number } {
    const bd = this.bindDir.get(`${d}${i}`)!, m = this.side === 'r' ? 1 : -1;
    if (d === 'thumb') {
      const t = shape.thumb[i - 1]!, to = v().addScaledVector(this.fwd, t[0]).addScaledVector(this.back, t[1]).addScaledVector(this.radial, t[2]).normalize();
      // the nail keeps facing up and out as the segments swing
      const nail0 = v().copy(this.back).addScaledVector(this.radial, 0.9), nail1 = v().copy(this.back).addScaledVector(this.radial, i === 1 ? 0.8 : 0.55).addScaledVector(this.fwd, i === 3 ? 0.35 : 0.1);
      return { q: turn(bd.dir, nail0, to, nail1), flex: 0 };
    }
    const c = shape[d as Finger], flex = flexBefore + c[i - 1]! * DEG;
    // closing the hand turns `fwd` toward the palm; spread turns it within the plane of the hand
    const ax = v().crossVectors(this.back, this.fwd);
    const closeSign = Math.sign(v().copy(this.fwd).applyAxisAngle(ax, 0.1).dot(this.back)) * -1;
    const sideSign = Math.sign(v().copy(this.fwd).applyAxisAngle(this.back, 0.1).dot(this.radial)) * (d === 'index' ? 1 : -1);
    const sp = c[3] * DEG * sideSign;
    ax.applyAxisAngle(this.back, sp);
    const to = this.fwd.clone().applyAxisAngle(this.back, sp).applyAxisAngle(ax, flex * closeSign);
    const ax0 = ax.clone().addScaledVector(bd.dir, -ax.dot(bd.dir)).normalize();
    return { q: turn(bd.dir, ax0, to, ax), flex };
  }
  /** Joint position (i = 4 is the fingertip) relative to the wrist for a shape under a hand delta. */
  reach(shape: HandShape, d: string, hand: THREE.Quaternion, joint = 4): THREE.Vector3 {
    const p = this.rig.bind(this.n(`${d}1`)).clone().sub(this.rig.bind(this.n('hand')));
    let flex = 0;
    for (let i = 1; i < joint; i++) { const l = this.local(shape, d, i, flex), bd = this.bindDir.get(`${d}${i}`)!; flex = l.flex; p.addScaledVector(bd.dir.clone().applyQuaternion(l.q), bd.len); }
    return p.applyQuaternion(hand);
  }
  /** Thumb directions that bring its tip to a point given relative to the wrist in the bind pose (a short chain solve from a natural start). */
  thumbTo(goal: THREE.Vector3, from: Thumb): Thumb {
    const dirs = from.map((t) => v().addScaledVector(this.fwd, t[0]).addScaledVector(this.back, t[1]).addScaledVector(this.radial, t[2]).normalize()), len = [1, 2, 3].map((i) => this.bindDir.get(`thumb${i}`)!.len);
    const base = this.rig.bind(this.n('thumb1')).clone().sub(this.rig.bind(this.n('hand'))), p = [base.clone()]; dirs.forEach((d, i) => p.push(p[i]!.clone().addScaledVector(d, len[i]!)));
    for (let it = 0; it < 10; it++) {
      p[3]!.copy(goal); for (let i = 2; i >= 0; i--) p[i]!.sub(p[i + 1]!).setLength(len[i]!).add(p[i + 1]!);
      p[0]!.copy(base); for (let i = 0; i < 3; i++) p[i + 1]!.sub(p[i]!).setLength(len[i]!).add(p[i]!);
    }
    return [0, 1, 2].map((i) => { const d = p[i + 1]!.clone().sub(p[i]!).normalize(); return [d.dot(this.fwd), d.dot(this.back), d.dot(this.radial)]; }) as unknown as Thumb;
  }
  /** Where the thumb presses to hold the curled index finger: on its nail, a little to the thumb side. */
  nailHold(shape: HandShape): THREE.Vector3 {
    const id = q(), tip = this.reach(shape, 'index', id), knuckle = this.reach(shape, 'index', id, 3), along = tip.clone().sub(knuckle).normalize(), nail = v().crossVectors(along, this.radial).normalize();
    if (nail.dot(this.fwd) < 0) nail.negate();
    return tip.addScaledVector(along, -0.004).addScaledVector(nail, this.skin.length ? 0.0165 : 0.0125).addScaledVector(this.radial, 0.007);
  }
  /** How far the hand must rise at this wrist place so that no finger is inside board, rail or table. */
  clearance(shape: HandShape, hand: THREE.Quaternion, wrist: THREE.Vector3, skip: string[] = []): number {
    let up = 0;
    for (const d of DIGITS) if (!skip.includes(d)) for (let j = 1; j <= 4; j++) {
      const p = this.reach(shape, d, hand, j).add(wrist);
      up = Math.max(up, solidAt(p.x, p.z) + [0, 0.013, 0.0095, 0.009, 0.0072][j]! - p.y);
    }
    const palm = this.fwd.clone().multiplyScalar(0.05).applyQuaternion(hand).add(wrist);
    return Math.max(up, solidAt(wrist.x, wrist.z) + 0.024 - wrist.y, solidAt(palm.x, palm.z) + 0.019 - palm.y);
  }

  /**
   * Poses shoulder to fingertips. The elbow is found by trying the whole circle it can lie on and scoring each place:
   * out of the table, rail, board and ribs first, then a natural elbow-down-and-out look, then staying where it was.
   */
  solve(wrist: THREE.Vector3, hand: THREE.Quaternion, shape: HandShape, dt: number, torso: { c: THREE.Vector3; r: number } | null, sleeve = 0.047, prefer = v(this.side === 'r' ? 0.62 : -0.62, -0.7, 0.35), k: Limits = SLEEVE): void {
    const rig = this.rig, S = rig.at(this.n('upperarm')).clone(), W = this.wrist, n = v(), e1 = v(), e2 = v(), C = v(), E = v(), P = v(), u = v(), l = v(), hinge = v(), over = { x: 0 }; let h = 0;
    const aim = (to: THREE.Vector3) => {
      const d = v().subVectors(to, S); d.clampLength(0.12, (this.L1 + this.L2) * 0.994); W.copy(S).add(d); const dist = d.length(); n.copy(d).normalize();
      const a = (this.L1 ** 2 - this.L2 ** 2 + dist * dist) / (2 * dist); h = Math.sqrt(Math.max(0, this.L1 ** 2 - a * a)); C.copy(S).addScaledVector(n, a);
      e1.copy(prefer).normalize(); e1.addScaledVector(n, -e1.dot(n)).normalize(); e2.crossVectors(n, e1);
    };
    const place = (w: number) => { E.copy(C).addScaledVector(e1, Math.cos(w) * h).addScaledVector(e2, Math.sin(w) * h); u.subVectors(E, S).normalize(); l.subVectors(W, E).normalize(); hinge.copy(e1).multiplyScalar(Math.cos(w)).addScaledVector(e2, Math.sin(w)).cross(n).normalize(); };
    // the place between fingertip and thumb is what the caller really asked for: the wrist gives way round it when the hand cannot be turned as far as he wished
    const touch = (H: THREE.Quaternion) => this.reach(shape, 'index', H).add(this.reach(shape, 'thumb', H)).multiplyScalar(0.5), mark = touch(hand).add(wrist);
    const give = (H: THREE.Quaternion) => { const w = mark.clone().sub(touch(H)); w.y += this.clearance(shape, H, w, ['index', 'thumb']); return w; };
    aim(this.started ? give(this.given) : wrist);
    const cost = (w: number) => {
      place(w); this.limit(hand, hinge, u, l, k, over);
      let c = over.x * 6;
      for (let k = 0; k <= 6; k++) { const t = k / 6; P.lerpVectors(E, W, t); c += Math.max(0, solidAt(P.x, P.z) + lerp(sleeve, 0.027, t) - P.y) * 60; }
      for (let k = 3; k <= 6; k++) { P.lerpVectors(S, E, k / 6); c += Math.max(0, solidAt(P.x, P.z) + 0.05 - P.y) * 60; }
      if (torso) for (let k = 4; k <= 8; k++) { if (k <= 6) P.lerpVectors(S, E, k / 6); else P.lerpVectors(E, W, (k - 6) / 6); c += Math.max(0, torso.r + 0.045 - Math.hypot(P.x - torso.c.x, (P.z - torso.c.z) * 1.25)) * 14; }
      return c + (1 - Math.cos(w)) * 0.45;
    };
    let best = 0, bc = Infinity;
    for (let i = 0; i < 36; i++) { const w = (i / 36) * 2 * Math.PI - Math.PI, c = cost(w) + (this.started ? (1 - Math.cos(w - this.swivel.x)) * 0.12 : 0); if (c < bc) { bc = c; best = w; } }
    for (let s = 0.08; s > 0.005; s /= 2) for (const w of [best - s, best + s]) { const c = cost(w); if (c < bc) { bc = c; best = w; } }
    if (!this.started) { this.swivel.snap(best); this.started = true; }
    while (best - this.swivel.x > Math.PI) this.swivel.x += 2 * Math.PI;
    while (best - this.swivel.x < -Math.PI) this.swivel.x -= 2 * Math.PI;
    this.swivel.step(best, dt, 16);
    let Q = this.given; for (let i = 0; i < 4; i++) { place(this.swivel.x); Q = this.limit(hand, hinge, u, l, k); aim(give(Q)); } place(this.swivel.x);
    this.given.copy(Q); this.elbow.copy(E); this.write(S, E, W, hinge, Q, shape);
  }
  private write(S: THREE.Vector3, E: THREE.Vector3, W: THREE.Vector3, hinge: THREE.Vector3 | null, hand: THREE.Quaternion, shape: HandShape, C = E): void {
    const rig = this.rig;
    const u = v().subVectors(E, S).normalize(), l = v().subVectors(W, E).normalize();
    const hg = hinge ? hinge.clone() : v().crossVectors(u, l); if (hg.lengthSq() < 1e-6) hg.crossVectors(u, v().subVectors(C, E)); hg.normalize();
    const qU = turn(this.upDir, this.hingeUp, u, hg), qL = turn(this.loDir, this.hinge, l, hg);
    // twist is spread along the limb instead of wringing the skin at one joint
    const clav = rig.has(this.n('clavicle')) ? rig.delta(this.n('clavicle')).clone() : q(), rot = q();
    const tU = twistOf(clav.invert().multiply(qU), this.upDir);
    const twU = rig.has(this.n('upperarm_twist'));
    let tL = twistOf(qL.clone().invert().multiply(hand), this.loDir); if (this.roll.upper) { while (tL - this.lastRoll > Math.PI) tL -= 2 * Math.PI; while (tL - this.lastRoll < -Math.PI) tL += 2 * Math.PI; if (Math.abs(tL) > 1.25 * Math.PI) tL -= Math.sign(tL) * 2 * Math.PI; this.lastRoll = tL; } // no jump from one half turn to the other
    rig.set(this.n('upperarm'), qU.clone().multiply(rot.setFromAxisAngle(this.upDir, -tU * (twU ? 0.55 : 0.25) + tL * this.roll.upper)));
    if (twU) rig.set(this.n('upperarm_twist'), qU);
    const twL = rig.has(this.n('lowerarm_twist'));
    rig.set(this.n('lowerarm'), qL.clone().multiply(rot.setFromAxisAngle(this.loDir, tL * (twL ? this.roll.lower : 0.45))));
    if (twL) rig.set(this.n('lowerarm_twist'), qL.clone().multiply(rot.setFromAxisAngle(this.loDir, tL * this.roll.twist)));
    rig.set(this.n('hand'), hand);
    for (const f of DIGITS) { let flex = 0; for (let i = 1; i <= 3; i++) { const r = this.local(shape, f, i, flex); flex = r.flex; rig.set(this.n(`${f}${i}`), hand.clone().multiply(r.q)); } }
  }
  /** How much of the forearm's roll is already there at the elbow, at mid-forearm and before the wrist. A bare arm turns along its length; the player's own is sleeved, so his can turn at the elbow and arrive at the wrist whole. */
  private lastRoll = 0;
  roll = { upper: 0, lower: 0.22, twist: 0.8 };
  reset(): void { this.started = false; }

  // ---- the opponent's arm: skin contact and joint limits
  private skin: Float32Array[][] = []; private top: { part: string; p: Float32Array }[] = [];
  /** Takes sample points from the drawn skin: for every segment the points that stick out most in many directions. `top` keeps all of them, forearm too, for the other hand to lie on. */
  fit(mesh: THREE.SkinnedMesh): void {
    const g = mesh.geometry, P = g.attributes.position!, J = g.attributes.skinIndex!, W = g.attributes.skinWeight!, p = v(), toRoot = new THREE.Matrix4().copy(this.rig.root.matrixWorld).invert().multiply(mesh.matrixWorld), names = new Map([...this.rig.parts.values()].map((x) => [x.bone.name, x.name]));
    const seg = new Map<string, THREE.Vector3[]>(); const dirs: THREE.Vector3[] = []; for (let i = 0; i < 40; i++) { const y = 1 - (2 * i + 1) / 40, a = i * 2.39996, r = Math.sqrt(1 - y * y); dirs.push(v(Math.cos(a) * r, y, Math.sin(a) * r)); }
    for (let i = 0; i < P.count; i++) {
      let b = -1, bw = 0; for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > bw) { bw = W.getComponent(i, k); b = J.getComponent(i, k); }
      const n = names.get(mesh.skeleton.bones[b]!.name); if (!n?.endsWith(`_${this.side}`) || bw < 0.55) continue;
      p.fromBufferAttribute(P, i).applyMatrix4(toRoot).sub(this.rig.bind(n)); const a = seg.get(n) ?? []; a.push(p.clone()); seg.set(n, a);
    }
    const pick = (n: string) => { const all = seg.get(this.n(n)) ?? [], set = new Set<THREE.Vector3>(); for (const d of dirs) { let m = -9, q: THREE.Vector3 | null = null; for (const x of all) { const t = x.dot(d); if (t > m) { m = t; q = x; } } if (q) set.add(q); } if (n === 'hand') { const seen = new Set<string>(); for (const x of all) { const k = `${Math.round(x.x / 0.011)},${Math.round(x.y / 0.011)},${Math.round(x.z / 0.011)}`; if (!seen.has(k)) { seen.add(k); set.add(x); } } } /* the palm is broad: the sharp edge of the rail fits between its corners */ return Float32Array.from([...set].flatMap((x) => x.toArray())); };
    this.top = [...seg].map(([part, a]) => ({ part, p: Float32Array.from(a.flatMap((x) => x.toArray())) }));
    this.skin = [[pick('hand')], ...DIGITS.map((d) => [1, 2, 3].map((i) => pick(`${d}${i}`)))];
  }
  /** Skin points of one digit (0 = palm). */
  private digitCloud(shape: HandShape, k: number): Float32Array {
    if (k === 0) return this.skin[0]![0]!;
    const d = DIGITS[k - 1]!, p = this.rig.bind(this.n(`${d}1`)).clone().sub(this.rig.bind(this.n('hand'))), out: number[] = [], t = v(); let flex = 0;
    for (let i = 1; i <= 3; i++) { const l = this.local(shape, d, i, flex), bd = this.bindDir.get(`${d}${i}`)!, s = this.skin[k]![i - 1]!; flex = l.flex; for (let j = 0; j < s.length; j += 3) { t.set(s[j]!, s[j + 1]!, s[j + 2]!).applyQuaternion(l.q).add(p); out.push(t.x, t.y, t.z); } p.addScaledVector(t.copy(bd.dir).applyQuaternion(l.q), bd.len); }
    return Float32Array.from(out);
  }
  /** Every skin point of hand and forearm as they are posed now, root space. */
  each(f: (x: number, y: number, z: number) => void): void {
    const t = v(); for (const { part, p } of this.top) { const o = this.rig.at(part), d = this.rig.delta(part); for (let j = 0; j < p.length; j += 3) { t.set(p[j]!, p[j + 1]!, p[j + 2]!).applyQuaternion(d).add(o); f(t.x, t.y, t.z); } }
  }
  cloud(shape: HandShape): Cloud { // fingers that have not moved by a tenth of a degree keep their points
    return [0, 1, 2, 3, 4, 5].map((k) => { if (!k) return this.digitCloud(shape, 0); const now = k === 1 ? shape.thumb.flat() : [...shape[DIGITS[k - 1] as Finger]], old = this.kept[k]; if (old && now.every((x, i) => Math.abs(x - old.at[i]!) < (k === 1 ? 0.002 : 0.1))) return old.cloud; const cloud = this.digitCloud(shape, k); this.kept[k] = { at: now, cloud }; return cloud; });
  }
  private kept: ({ at: number[]; cloud: Float32Array } | undefined)[] = [];
  /** How far the skin must rise (or, below 0, may sink) at this wrist place until it just touches the ground. */
  lift(c: Cloud, hand: THREE.Quaternion, wrist: THREE.Vector3, ground: Ground, digits: number[] = [0, 1, 2, 3, 4, 5]): number {
    let up = -9; const t = v(); for (const k of digits) { const s = c[k]!; for (let j = 0; j < s.length; j += 3) { t.set(s[j]!, s[j + 1]!, s[j + 2]!).applyQuaternion(hand); up = Math.max(up, ground(t.x + wrist.x, t.z + wrist.z) - t.y - wrist.y); } } return up;
  }
  /** Bends each finger at its knuckle until its skin just lies on what is under it, within what the finger can do. Returns the change of bend in degrees. */
  drape(shape: HandShape, hand: THREE.Quaternion, wrist: THREE.Vector3, ground: Ground, lo = -30, hi = 22): number[] {
    return FINGERS.map((f, k) => {
      const at = (x: number) => this.lift([[] as unknown as Float32Array, [] as unknown as Float32Array, ...FINGERS.map((g, i) => (i === k ? this.digitCloud({ ...shape, [f]: bend(shape[f], x) } as HandShape, k + 2) : new Float32Array()))], hand, wrist, ground, [k + 2]);
      let a = Math.max(lo, -18 - shape[f][0]), b = hi; for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (at(m) > 0) b = m; else a = m; } return a;
    }).map((x, i, a) => Math.min(x, (x + (a[Math.max(0, i - 1)]! + a[Math.min(3, i + 1)]!) * 0.25) / 1.5)); // neighbours pull on each other
  }
  /** Turns the wanted hand into one this forearm can hold: twist and bend are held inside the limits. `h` is the elbow's hinge, given because a straight arm does not show it. Writes how far over the limits the wish was into `over`. */
  limit(goal: THREE.Quaternion, h: THREE.Vector3, u: THREE.Vector3, l: THREE.Vector3, k: Limits, over?: { x: number }): THREE.Quaternion {
    const m = this.side === 'r' ? 1 : -1, f = v().copy(this.fwd).applyQuaternion(goal), N = q().setFromUnitVectors(f, l).multiply(goal), r = v().copy(this.radial).applyQuaternion(N), b = v().copy(this.back).applyQuaternion(N);
    const up = v().crossVectors(l, h).normalize(); if (up.dot(u) > 0) up.negate();
    const pron = Math.atan2(-m * r.dot(h), r.dot(up)), flex = Math.atan2(-f.dot(b), f.dot(l)), dev = Math.asin(clamp(-f.dot(r), -1, 1));
    const P = clamp(pron, -k.sup, k.pron), F = soft(flex, flex < 0 ? k.ext : k.flex), D = soft(dev, dev < 0 ? k.radial : k.ulnar);
    if (over) over.x = (pron - P) ** 2 + (flex - F) ** 2 + (dev - D) ** 2;
    // the same turn about l that raises the angle by P - pron
    const N2 = q().setFromAxisAngle(l, (P - pron) * m * (v().crossVectors(l, up).dot(h) > 0 ? -1 : 1)).multiply(N), r2 = v().copy(this.radial).applyQuaternion(N2), b2 = v().copy(this.back).applyQuaternion(N2);
    const g = l.clone().multiplyScalar(Math.cos(D) * Math.cos(F)).addScaledVector(b2, -Math.cos(D) * Math.sin(F)).addScaledVector(r2, -Math.sin(D)).normalize();
    return q().setFromUnitVectors(l, g).multiply(N2);
  }
  /**
   * Like solve, but the hand is asked for as a wish and the arm gives what it can: `hand` proposes an orientation for a forearm
   * direction, `at` says where the wrist must be for the orientation it really gets, so that a fingertip still meets its mark.
   */
  pose(hand: (l: THREE.Vector3) => THREE.Quaternion, at: (h: THREE.Quaternion) => THREE.Vector3, shape: HandShape, dt: number, trunk: THREE.Vector3[], k: Limits, prefer: THREE.Vector3, /** 1: the hand is up at the head, so the elbow may go as high as it likes and keeps to where it is wanted */ raised = 0): THREE.Quaternion {
    const rig = this.rig, S = rig.at(this.n('upperarm')).clone(), W = this.wrist, E = v(), P = v(), n = v(), e1 = v(), e2 = v(), C = v(), u = v(), l = v(), hinge = v(), over = { x: 0 }, m = this.side === 'r' ? 1 : -1; let h = 0;
    const aim = (w: THREE.Vector3) => {
      W.copy(w); const d = v().subVectors(W, S), L = this.L1 + this.L2, far = d.length() / L; if (far > 0.955) d.multiplyScalar((0.955 + 0.037 * (1 - Math.exp((0.955 - far) / 0.037))) / far); /* the last bit of a stretch comes slowly: near straight the elbow would snap */ else if (far * L < 0.14) d.setLength(0.14); W.copy(S).add(d); const dist = d.length(); n.copy(d).normalize();
      const a = (this.L1 ** 2 - this.L2 ** 2 + dist * dist) / (2 * dist); h = Math.sqrt(Math.max(0, this.L1 ** 2 - a * a)); C.copy(S).addScaledVector(n, a); e1.copy(prefer).normalize(); e1.addScaledVector(n, -e1.dot(n)).normalize(); e2.crossVectors(n, e1);
    };
    const place = (w: number) => { E.copy(C).addScaledVector(e1, Math.cos(w) * h).addScaledVector(e2, Math.sin(w) * h); u.subVectors(E, S).normalize(); l.subVectors(W, E).normalize(); hinge.copy(e1).multiplyScalar(Math.cos(w)).addScaledVector(e2, Math.sin(w)).cross(n).normalize(); };
    const cost = (w: number) => {
      place(w); let c = 0;
      for (let i = 0; i <= 6; i++) { const t = i / 6; P.lerpVectors(E, W, t); const r = lerp(0.05, 0.034, t), e = Math.max(Math.abs(P.x), Math.abs(P.z)) - TABLE_HALF; c += Math.max(0, (e > 0 ? (e < r ? TABLE_TOP + Math.sqrt(r * r - e * e) : -9) : solidAt(P.x, P.z) + r) - P.y) * 80; } // beside the edge of the table an arm is still as thick as it is
      for (let i = 3; i <= 10; i++) { if (i <= 5) P.lerpVectors(S, E, i / 5); else P.lerpVectors(E, W, (i - 5) / 5); const y = inTrunk(P); c += Math.max(0, y) * (i < 5 ? 10 : 45); }
      c += Math.max(0, E.y - S.y + 0.03) * 20 * (1 - raised) + Math.max(0, (S.x - E.x) * m - 0.02) * 8; // elbow never above the shoulder, nor across the chest
      this.limit(hand(l), hinge, u, l, k, over); return c + over.x * (6 - 4 * raised) + (1 - Math.cos(w)) * (0.35 + 2.6 * raised);
    };
    const inTrunk = (p: THREE.Vector3): number => { let i = 0; while (i < trunk.length - 2 && p.y > trunk[i + 1]!.y) i++; const a = trunk[i]!, b = trunk[i + 1]!, t = clamp((p.y - a.y) / (b.y - a.y || 1)), x = p.x - lerp(a.x, b.x, t), z = p.z - lerp(a.z, b.z, t); const r = Math.hypot(x, z); return lerp(0.215, this.front, smooth(-z / (r || 1) / 0.6)) - r; };
    if (!this.started) aim(at(hand(v(0, -0.3, -1).normalize()))); else aim(at(this.given));
    let best = 0, bc = Infinity;
    for (let i = 0; i < 24; i++) { const w = (i / 24) * 2 * Math.PI - Math.PI, c = cost(w) + (this.started ? (1 - Math.cos(w - this.swivel.x)) * 0.12 : 0); if (c < bc) { bc = c; best = w; } }
    for (let s = 0.12; s > 0.004; s /= 2) for (const w of [best - s, best + s]) { const c = cost(w); if (c < bc) { bc = c; best = w; } }
    if (!this.started) { this.swivel.snap(best); this.started = true; }
    while (best - this.swivel.x > Math.PI) this.swivel.x += 2 * Math.PI; while (best - this.swivel.x < -Math.PI) this.swivel.x -= 2 * Math.PI;
    this.swivel.step(best, dt, 10);
    let Q = this.given; for (let i = 0; i < 4; i++) { place(this.swivel.x); Q = this.limit(hand(l), hinge, u, l, k); aim(at(Q)); } place(this.swivel.x);
    this.given.copy(Q); this.elbow.copy(E); this.write(S, E, W, hinge, Q, shape); return Q;
  }
  private given = q();
}
/** A finger bent further at the knuckle, with the next joint going along a little. */
export const bend = (c: Curl, x: number): Curl => [c[0] + x, clamp(c[1] + x * 0.35, 2, 105), clamp(c[2] + x * 0.2, 0, 75), c[3]];
