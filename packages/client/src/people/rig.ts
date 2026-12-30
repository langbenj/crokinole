/**
 * Drives any humanoid skeleton through a bone map. Every part is posed by a DELTA: the root-space rotation away from
 * its bind pose. Bone-local axes, bone roll and bind pose (A, T or seated) therefore never leak into animation code.
 */
import * as THREE from 'three';
import { resolveMap, type BoneMap } from './bonemap.ts';

const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), V = new THREE.Vector3();
interface Part { name: string; bone: THREE.Object3D; bindQ: THREE.Quaternion; bindP: THREE.Vector3; pos: THREE.Vector3; delta: THREE.Quaternion; up: Part | null; /** where the file has the joint, seen from where it turns */ off: THREE.Vector3 | null }

export class Rig {
  readonly parts = new Map<string, Part>();
  private order: Part[] = [];
  readonly missing: string[];
  private inv = new THREE.Matrix4();
  /** `root` is the person's root (seat-0 space); `model` must already hang under it in its final bind placement. */
  constructor(readonly root: THREE.Object3D, readonly model: THREE.Object3D, own: BoneMap = {}) {
    root.updateWorldMatrix(true, true);
    this.inv.copy(root.matrixWorld).invert();
    const bones: THREE.Object3D[] = [];
    model.traverse((o) => { if ((o as THREE.Bone).isBone) bones.push(o); });
    const { map, missing } = resolveMap(bones.map((b) => b.name), own);
    this.missing = missing;
    const byBone = new Map<THREE.Object3D, Part>();
    const nameOf = new Map(Object.entries(map).map(([k, v]) => [v, k]));
    for (const b of bones) { // traverse order is parent first
      const name = nameOf.get(b.name); if (!name) continue;
      const p: Part = { name, bone: b, bindQ: new THREE.Quaternion(), bindP: new THREE.Vector3(), pos: new THREE.Vector3(), delta: new THREE.Quaternion(), up: null, off: null };
      M.multiplyMatrices(this.inv, b.matrixWorld).decompose(p.bindP, p.bindQ, S);
      for (let o = b.parent; o; o = o.parent) { const u = byBone.get(o); if (u) { p.up = u; break; } }
      byBone.set(b, p); this.parts.set(name, p); this.order.push(p); p.pos.copy(p.bindP);
    }
  }
  has(n: string): boolean { return this.parts.has(n); }
  part(n: string): Part { const p = this.parts.get(n); if (!p) throw new Error(`people: skeleton has no ${n}`); return p; }
  bind(n: string): THREE.Vector3 { return this.part(n).bindP; }
  /** Posed root-space position, valid after setting every part above it. */
  at(n: string): THREE.Vector3 {
    const p = this.part(n);
    return p.up ? p.pos.copy(p.bindP).sub(p.up.bindP).applyQuaternion(p.up.delta).add(this.at(p.up.name)) : p.pos;
  }
  /** Moves the point a part turns about (root space, bind pose), the skin staying where it is: for a joint that the file has in the wrong place. Before anything is measured. */
  move(n: string, by: THREE.Vector3): void { const p = this.part(n); p.off = (p.off ?? new THREE.Vector3()).sub(by); p.bindP.add(by); }
  delta(n: string): THREE.Quaternion { return this.part(n).delta; }
  set(n: string, q: THREE.Quaternion): void { this.parts.get(n)?.delta.copy(q); }
  /** Where a point fixed to a part in the bind pose is now. */
  carry(n: string, bindPoint: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    const p = this.part(n), at = this.at(n); return out.copy(bindPoint).sub(p.bindP).applyQuaternion(p.delta).add(at);
  }
  /** Writes the pose into the bones. Parts nobody set this frame keep their last delta. */
  commit(): void {
    for (const p of this.order) {
      this.at(p.name);
      // parent's root-space matrix; bones between mapped parts are rare, so the walk is cheap
      M.identity(); for (let o: THREE.Object3D | null = p.bone.parent; o && o !== this.root; o = o.parent) { o.updateMatrix(); M.premultiply(o.matrix); }
      M.decompose(V, Q, S);
      p.bone.quaternion.copy(Q.invert()).multiply(p.delta).multiply(p.bindQ);
      p.bone.position.copy(p.pos); if (p.off) p.bone.position.add(V.copy(p.off).applyQuaternion(p.delta)); p.bone.position.applyMatrix4(M2.copy(M).invert());
    }
  }
}

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), MA = new THREE.Matrix4(), QA = new THREE.Quaternion();
/** Orientation whose x runs along `dir` and whose z is as near `side` as it can be. */
export function frame(dir: THREE.Vector3, side: THREE.Vector3, out = new THREE.Quaternion()): THREE.Quaternion {
  X.copy(dir).normalize(); Y.crossVectors(side, X).normalize(); Z.crossVectors(X, Y);
  return out.setFromRotationMatrix(MA.makeBasis(X, Y, Z));
}
/** Rotation that takes the frame (dir0, side0) to (dir1, side1). */
export function turn(dir0: THREE.Vector3, side0: THREE.Vector3, dir1: THREE.Vector3, side1: THREE.Vector3, out = new THREE.Quaternion()): THREE.Quaternion {
  frame(dir0, side0, QA).invert(); return frame(dir1, side1, out).multiply(QA);
}
/** Signed twist of q about a unit axis. */
export function twistOf(q: THREE.Quaternion, axis: THREE.Vector3): number {
  const d = q.x * axis.x + q.y * axis.y + q.z * axis.z; let a = 2 * Math.atan2(d, q.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a;
}
