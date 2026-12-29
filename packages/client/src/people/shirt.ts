/**
 * The shirt came with an armhole 23 cm deep: sleeve and side were one sheet down to half the upper arm. Hanging, nobody sees it; reaching, the arm seemed to grow out of his ribs.
 * This cuts it to size once, in the bind pose: the armpit comes up to where one is, the sleeve narrows toward it, and the chest no longer goes along with the arm so far in.
 */
import * as THREE from 'three';

const s01 = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The armhole in metres of the file: middle x from his centre line, top and bottom; and how far the armpit goes up and the sleeve in. */
export interface Tailoring { x: number; top: number; foot: number; up: number; in: number }

/** Where a point of the cloth goes. Upright, looking along z; both sides alike. */
export function tailor(p: THREE.Vector3, out: THREE.Vector3, HOLE: Tailoring): THREE.Vector3 {
  const m = p.x < 0 ? -1 : 1, o = p.x * m - HOLE.x, wide = o > 0 ? 1 - s01(0, 0.17, o) : 1 - s01(0, 0.13, -o);
  const deep = p.y > HOLE.foot ? Math.max(0, (HOLE.top - p.y) / (HOLE.top - HOLE.foot)) : 1 - s01(0, 0.24, HOLE.foot - p.y);
  return out.set(p.x - m * HOLE.in * wide * deep, p.y + HOLE.up * wide * deep, p.z);
}

export function tailorShirt(cloth: THREE.SkinnedMesh, hole: Tailoring): void {
  const g = cloth.geometry, P = g.attributes.position!, N = g.attributes.normal!, J = g.attributes.skinIndex!, W = g.attributes.skinWeight!, n = P.count, names = cloth.skeleton.bones.map((b) => b.name);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), wt = new Float32Array(n * 4), p = new THREE.Vector3(), q = new THREE.Vector3(), a = new THREE.Vector3(), nn = new THREE.Vector3(), e = 1e-4, M = new THREE.Matrix3(), c = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(P, i); tailor(p, q, hole); q.toArray(pos, i * 3);
    c.forEach((v, k) => { a.copy(p).setComponent(k, p.getComponent(k) + e); tailor(a, v, hole).sub(q).divideScalar(e); });
    M.set(c[0]!.x, c[1]!.x, c[2]!.x, c[0]!.y, c[1]!.y, c[2]!.y, c[0]!.z, c[1]!.z, c[2]!.z).invert().transpose(); nn.fromBufferAttribute(N, i).applyMatrix3(M).normalize().toArray(nor, i * 3);
    // how far the cloth goes with the arm: a narrower change from chest to sleeve, over the joint
    let arm = 0, all = 0; const is = [0, 1, 2, 3].map((k) => { const w = W.getComponent(i, k), on = /arm|hand/.test(names[J.getComponent(i, k)]!); all += w; if (on) arm += w; return on; }); arm /= all || 1;
    const want = arm + (s01(0.12, 0.88, arm) - arm) * 0.85, up = arm > 1e-4 ? want / arm : 1, rest = arm < 0.9999 ? (1 - want) / (1 - arm) : 1; let sum = 0; for (let k = 0; k < 4; k++) sum += wt[i * 4 + k] = W.getComponent(i, k) * (is[k] ? up : rest); for (let k = 0; k < 4; k++) wt[i * 4 + k]! /= sum || 1;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
}
