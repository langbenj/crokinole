/** Walking for people in coats: feet stay where they are put, because every pose follows from the distance walked. */
import * as THREE from 'three';
import type { Actor, ActorPose } from './people.ts';
import { clamp01, smooth } from './gags.ts';

type V3 = [number, number, number];
export interface Gait { /** 0 standing .. 1 walking */ k?: number; /** step length factor */ stride?: number; /** ground height above the root under a point s metres ahead */ ground?: (ahead: number) => number; hunch?: number }

export class Walker {
  /** hip and shoulder joint heights, metres */
  readonly hip: number; readonly sh: number; readonly L: number;
  constructor(readonly actor: Actor) {
    actor.root.updateMatrixWorld(true);
    const y = (n: string) => actor.root.worldToLocal(actor.world(n)).y;
    this.hip = y('root'); this.sh = y('upperarm01_L'); this.L = 0.70 * this.hip;
  }
  place(x: number, y: number, z: number, yaw: number): void { this.actor.root.position.set(x, y, z); this.actor.root.rotation.y = yaw; }
  /** Body and feet after s metres. Arms swing; give hands afterwards to override. */
  pose(s: number, o: Gait = {}): ActorPose {
    const k = o.k ?? 1, L = this.L * (o.stride ?? 1), ph = s / (2 * L), g = o.ground ?? (() => 0), f = this.hip / 0.93;
    const foot = (off: number, side: number): V3 => {
      const c = ph + off - Math.floor(ph + off); let z: number, up = 0;
      if (c < 0.6) z = 0.6 * L - 2 * L * c; else { const u = (c - 0.6) / 0.4; z = -0.6 * L + 1.2 * L * smooth(u); up = 0.085 * Math.sin(Math.PI * u) * f; }
      return [side * (0.085 + 0.03 * (1 - k)) * f, up * k + g(z * k), z * k + 0.03 * side * (1 - k)];
    };
    const a = ph * Math.PI * 2, sw = Math.cos(a + 0.5) * k, hu = o.hunch ?? 0, lf = foot(0, 1), rf = foot(0.5, -1);
    const drop = Math.min(0, Math.min(lf[1], rf[1])) + Math.max(0, Math.min(lf[1], rf[1]));
    return {
      hips: [0.018 * Math.sin(a) * k, this.hip * (0.992 - 0.018 * k) + (0.012 * Math.cos(2 * a) - 0.006) * k + drop, 0], lean: 0.05 * k + 0.06 * hu, turn: 0.05 * sw, tip: 0.015 * Math.sin(a) * k,
      bend: 0.05 + 0.22 * hu, twist: -0.11 * sw, look: [0.02 * Math.sin(a), 0.02 + 0.12 * hu, 0], shrug: 0.5 * hu,
      leftFoot: lf, rightFoot: rf,
      leftHand: [0.25 * f, this.hip * 0.90, (0.05 - 0.17 * sw) * f], rightHand: [-0.25 * f, this.hip * 0.90, (0.05 + 0.17 * sw) * f],
      leftElbow: [0.45, -0.4, -1], rightElbow: [-0.45, -0.4, -1], leftPoint: [-0.05, -1, 0.25 - 0.2 * sw], rightPoint: [0.05, -1, 0.25 + 0.2 * sw], leftPalm: [-1, 0, 0], rightPalm: [1, 0, 0], leftGrip: 0.4, rightGrip: 0.4,
    };
  }
  /** A hand that carries something upright in front of the chest. */
  carry(p: ActorPose, side: 'left' | 'right', h = 0.22, out = 0.26, across = 0.13): ActorPose {
    const s = side === 'left' ? 1 : -1, at: V3 = [s * across, this.sh - h, out];
    return side === 'left' ? { ...p, leftHand: at, leftPoint: [-0.75, 0.25, 0.6], leftPalm: [-0.3, 0, -1], leftGrip: 0.85, leftElbow: [0.5, -1, -0.2] } : { ...p, rightHand: at, rightPoint: [0.75, 0.25, 0.6], rightPalm: [0.3, 0, -1], rightGrip: 0.85, rightElbow: [-0.5, -1, -0.2] };
  }
}

/** A smooth way across the floor. at(s) = where, and which way you face, after s metres. */
export class Path {
  readonly length: number; private readonly pts: THREE.Vector2[] = []; private readonly len: number[] = [0];
  constructor(way: [number, number][]) {
    const c = new THREE.CatmullRomCurve3(way.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), n = way.length * 16;
    for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n); this.pts.push(new THREE.Vector2(p.x, p.z)); if (i) this.len.push(this.len[i - 1]! + this.pts[i]!.distanceTo(this.pts[i - 1]!)); }
    this.length = this.len[n]!;
  }
  private point(s: number): [number, number] {
    const q = Math.max(0, Math.min(this.length, s)); let i = 1; while (i < this.len.length - 1 && this.len[i]! < q) i++;
    const a = this.pts[i - 1]!, b = this.pts[i]!, k = (q - this.len[i - 1]!) / Math.max(1e-6, this.len[i]! - this.len[i - 1]!); return [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k];
  }
  at(s: number): { x: number; z: number; yaw: number } {
    const [x, z] = this.point(s), a = this.point(Math.min(this.length - 0.02, s) - 0.14), b = this.point(Math.max(0.02, s) + 0.14); return { x, z, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  }
}
/** Distance covered on a walk of `len` metres that starts at t0 and takes T seconds, with a soft start and stop; and how much of a walk it is. */
export function stroll(t: number, t0: number, T: number, len: number, soft = 0.5): { s: number; k: number } {
  const u = Math.max(0, Math.min(T, t - t0)), v = len / (T - soft), r = soft;
  const s = u < r ? (v * u * u) / (2 * r) : u > T - r ? len - (v * (T - u) ** 2) / (2 * r) : v * (u - r / 2);
  return { s, k: clamp01(Math.min(u / 0.35, (T - u) / 0.35)) };
}
/** Shortest way round between two headings. */
export const turnTo = (a: number, b: number, k: number): number => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + d * smooth(k); };
