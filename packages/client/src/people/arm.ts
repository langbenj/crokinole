/** Two-bone arm with a searched elbow, a posable hand, and flick poses. Works on parts, so it serves both the opponent and the player's own arm. */
import * as THREE from 'three';
import { FINGERS, type Finger, type Side } from './bonemap.ts';
import { turn, twistOf, type Rig } from './rig.ts';
import { clamp, lerp, solidAt, Spring } from './motion.ts';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), q = () => new THREE.Quaternion();
const DEG = Math.PI / 180;
const DIGITS = ['thumb', ...FINGERS];

/** Finger flexion in degrees at the three joints, plus sideways spread (index: toward the thumb; others: toward the little finger). */
export type Curl = [number, number, number, number];
/** Thumb segment directions in hand axes: [forward, out of the back of the hand, toward the index side]. */
export type Thumb = [[number, number, number], [number, number, number], [number, number, number]];
export interface HandShape { index: Curl; middle: Curl; ring: Curl; pinky: Curl; thumb: Thumb }

export const SHAPES: Record<'relaxed' | 'flat' | 'loaded' | 'released' | 'fist' | 'drape', HandShape> = {
  relaxed: { index: [16, 26, 14, 2], middle: [22, 32, 16, 0], ring: [26, 36, 18, 1], pinky: [28, 38, 20, 6], thumb: [[0.66, -0.3, 0.69], [0.84, -0.26, 0.48], [0.93, -0.24, 0.28]] },
  flat: { index: [3, 8, 5, 5], middle: [2, 7, 5, 0], ring: [3, 8, 5, 4], pinky: [4, 10, 6, 11], thumb: [[0.55, -0.12, 0.83], [0.72, -0.1, 0.69], [0.82, -0.08, 0.57]] },
  drape: { index: [14, 18, 10, 2], middle: [16, 20, 10, 0], ring: [18, 24, 12, 1], pinky: [20, 26, 14, 4], thumb: [[0.7, -0.22, 0.68], [0.86, -0.22, 0.46], [0.93, -0.2, 0.3]] },
  // index and thumb close a ring, the others stay loosely open and out of the way (the thumb is solved onto the nail at run time)
  loaded: { index: [56, 46, 22, 0], middle: [-4, 20, 10, 0], ring: [-6, 24, 12, 2], pinky: [-12, 24, 12, 7], thumb: [[0.62, -0.62, 0.48], [0.8, -0.6, 0.05], [0.82, -0.5, -0.28]] },
  released: { index: [2, 6, 4, 1], middle: [-2, 16, 8, 0], ring: [0, 20, 10, 2], pinky: [-4, 22, 11, 8], thumb: [[0.55, -0.42, 0.72], [0.74, -0.36, 0.56], [0.86, -0.26, 0.42]] },
  fist: { index: [78, 98, 60, 0], middle: [82, 100, 62, 0], ring: [84, 98, 60, 0], pinky: [84, 94, 56, 0], thumb: [[0.62, -0.5, 0.6], [0.6, -0.72, 0.34], [0.42, -0.55, -0.72]] },
};

export function mix(a: HandShape, b: HandShape, t: number): HandShape {
  const c = (x: Curl, y: Curl) => x.map((n, i) => lerp(n, y[i]!, t)) as Curl;
  return { index: c(a.index, b.index), middle: c(a.middle, b.middle), ring: c(a.ring, b.ring), pinky: c(a.pinky, b.pinky), thumb: a.thumb.map((d, i) => d.map((n, j) => lerp(n, b.thumb[i]![j]!, t))) as Thumb };
}

export class Arm {
  /** Hand axes in the bind pose: forward along the hand, out of the back, and from little finger to index. */
  readonly fwd = v(); readonly back = v(); readonly radial = v();
  private hinge = v(); private upDir = v(); private loDir = v(); private hingeUp = v();
  readonly L1: number; readonly L2: number;
  private bindDir = new Map<string, { dir: THREE.Vector3; len: number }>();
  private swivel = new Spring(0, 9); private started = false;
  readonly elbow = v(); readonly wrist = v();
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
    return tip.addScaledVector(along, -0.004).addScaledVector(nail, 0.0125).addScaledVector(this.radial, 0.007);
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
  solve(wrist: THREE.Vector3, hand: THREE.Quaternion, shape: HandShape, dt: number, torso: { c: THREE.Vector3; r: number } | null, sleeve = 0.047, prefer = v(this.side === 'r' ? 0.62 : -0.62, -0.7, 0.35)): void {
    const rig = this.rig, S = rig.at(this.n('upperarm')).clone();
    const d = v().subVectors(wrist, S), max = (this.L1 + this.L2) * 0.998;
    if (d.length() > max) d.setLength(max);
    const dist = d.length(), W = this.wrist.copy(S).add(d), n = d.clone().normalize();
    const a = clamp((this.L1 ** 2 - this.L2 ** 2 + dist * dist) / (2 * dist), -this.L1, this.L1), h = Math.sqrt(Math.max(0, this.L1 ** 2 - a * a));
    const e1 = v().copy(prefer).normalize();
    e1.addScaledVector(n, -e1.dot(n)).normalize(); const e2 = v().crossVectors(n, e1);
    const C = S.clone().addScaledVector(n, a), E = v(), P = v();
    const place = (w: number) => E.copy(C).addScaledVector(e1, Math.cos(w) * h).addScaledVector(e2, Math.sin(w) * h);
    const cost = (w: number) => {
      place(w);
      let c = 0;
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
    place(this.swivel.x); this.elbow.copy(E);

    const u = v().subVectors(E, S).normalize(), l = v().subVectors(W, E).normalize();
    const hg = v().crossVectors(u, l); if (hg.lengthSq() < 1e-6) hg.crossVectors(u, v().subVectors(C, E)); hg.normalize();
    const qU = turn(this.upDir, this.hingeUp, u, hg), qL = turn(this.loDir, this.hinge, l, hg);
    // twist is spread along the limb instead of wringing the skin at one joint
    const clav = rig.has(this.n('clavicle')) ? rig.delta(this.n('clavicle')).clone() : q(), rot = q();
    const tU = twistOf(clav.invert().multiply(qU), this.upDir);
    const twU = rig.has(this.n('upperarm_twist'));
    rig.set(this.n('upperarm'), qU.clone().multiply(rot.setFromAxisAngle(this.upDir, -tU * (twU ? 0.55 : 0.25))));
    if (twU) rig.set(this.n('upperarm_twist'), qU);
    const tL = twistOf(qL.clone().invert().multiply(hand), this.loDir), twL = rig.has(this.n('lowerarm_twist'));
    rig.set(this.n('lowerarm'), qL.clone().multiply(rot.setFromAxisAngle(this.loDir, tL * (twL ? 0.22 : 0.45))));
    if (twL) rig.set(this.n('lowerarm_twist'), qL.clone().multiply(rot.setFromAxisAngle(this.loDir, tL * 0.8)));
    rig.set(this.n('hand'), hand);
    for (const f of DIGITS) { let flex = 0; for (let i = 1; i <= 3; i++) { const r = this.local(shape, f, i, flex); flex = r.flex; rig.set(this.n(`${f}${i}`), hand.clone().multiply(r.q)); } }
  }
  reset(): void { this.started = false; }
}
