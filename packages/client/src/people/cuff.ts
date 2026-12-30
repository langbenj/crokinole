/**
 * Rolled sleeves that somebody's arms come out of. The scanned cuff is a wide ring that hangs where the elbow is and turns with the upper arm as much as with the lower;
 * the forearm came out of it off the middle, like a stick from a pipe, and one could see where it had been cut off. Here the cuff is drawn round the arm that is there, goes wherever that goes, and gets dark inside, the deeper the darker.
 */
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import { frame, thickness, type Build } from './forearm.ts';
import type { Rig } from './rig.ts';

const ease = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Room between skin and cloth and how far back it is drawn in, metres. */
const GAP = 0.0055, BACK = 0.075;

export function fitCuffs(skin: THREE.SkinnedMesh, cloth: THREE.SkinnedMesh, rig: Rig, arms: Arm[], build: Build): THREE.SkinnedMesh | null {
  rig.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(rig.root.matrixWorld).invert(), toS = inv.clone().multiply(skin.matrixWorld), toC = inv.clone().multiply(cloth.matrixWorld), fromC = toC.clone().invert(), fromS = toS.clone().invert();
  const g = cloth.geometry; for (const [n, k] of [['position', 3], ['skinWeight', 4]] as const) { const o = g.attributes[n]!, f = new Float32Array(o.count * k); for (let i = 0; i < o.count; i++) for (let c = 0; c < k; c++) f[i * k + c] = o.getComponent(i, c); g.setAttribute(n, new THREE.BufferAttribute(f, k)); } // packed files are too coarse for this
  const P = g.attributes.position!, J = g.attributes.skinIndex!, W = g.attributes.skinWeight!, Ps = skin.geometry.attributes.position!, Js = skin.geometry.attributes.skinIndex!, Ws = skin.geometry.attributes.skinWeight!, v = new THREE.Vector3(), q = new THREE.Vector3();
  const at = cloth.skeleton.bones.map((b) => b.name), same = skin.skeleton.bones.map((b) => at.indexOf(b.name)); // the skin's bones in the cloth's own order
  // for the shader: how dark the cloth is where it faces the arm, and where one sees its wrong side
  const N3 = g.attributes.normal!, sleeve = new Float32Array(P.count * 2), turn = new THREE.Matrix3().setFromMatrix4(toC);
  const lining = { p: [] as number[], j: [] as number[], w: [] as number[], i: [] as number[] };
  for (const arm of arms) {
    const F = frame(rig, arm), of = (x: THREE.Vector3) => { q.copy(x).sub(F.E); return [q.dot(F.along), q.dot(F.rd), q.dot(F.bk)] as const; };
    const mine: number[] = [], S: number[] = [], X: number[] = [], Y: number[] = []; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(toC); if (v.x * F.side < 0) continue; const [s, x, y] = of(v); if (s < -0.16 || Math.hypot(x, y) > 0.12) continue; let on = 0; for (let k = 0; k < 4; k++) if (/arm|hand/.test(at[J.getComponent(i, k)]!)) on += W.getComponent(i, k); if (on < 0.8) continue; mine.push(i); S.push(s); X.push(x); Y.push(y); }
    if (mine.length < 40) continue; const end = [...S].sort((a, b) => b - a)[Math.min(12, S.length >> 3)]!;
    // the ring as it came: its middle, and how wide the inside is, for every centimetre back from its edge
    const N = 18, cx: number[] = [], cy: number[] = [], R: number[] = []; for (let n = 0; n < N; n++) { const s = end - n * 0.01, near = S.map((_, i) => i).filter((i) => Math.abs(S[i]! - s) < 0.011); if (near.length < 8) { cx.push(cx[n - 1] ?? 0); cy.push(cy[n - 1] ?? 0); R.push(R[n - 1] ?? 0.05); continue; }
      const mid = (A: number[]) => { const a = near.map((i) => A[i]!).sort((p, r) => p - r); return (a[Math.floor(a.length * 0.04)]! + a[Math.floor(a.length * 0.96)]!) / 2; }, mx = mid(X), my = mid(Y), r = near.map((i) => Math.hypot(X[i]! - mx, Y[i]! - my)).sort((p, t) => p - t); cx.push(mx); cy.push(my); R.push(r[Math.floor(r.length * 0.12)]!); }
    const get = (A: number[], s: number) => { const n = Math.min(N - 1.001, Math.max(0, (end - s) / 0.01)), i = Math.floor(n); return A[i]! + (A[i + 1]! - A[i]!) * (n - i); };
    // skin near by, in slices, to take the weights from
    const slices = new Map<number, number[]>(); const sk: Array<readonly [number, number, number]> = []; for (let i = 0; i < Ps.count; i++) { v.fromBufferAttribute(Ps, i).applyMatrix4(toS); if (v.x * F.side < 0) { sk.push([9, 9, 9]); continue; } const o = of(v); sk.push(o); if (o[0] < end - 0.17 || o[0] > end + 0.03 || Math.hypot(o[1], o[2]) > 0.08) continue; const k = Math.round(o[0] / 0.008), l = slices.get(k); if (l) l.push(i); else slices.set(k, [i]); }
    const skinAt = (s: number, x: number, y: number) => { let best = -1, d = 9; const k = Math.round(s / 0.008); for (let n = 0; n < 6 && best < 0; n++) for (const z of n ? [k - n, k + n] : [k - 1, k, k + 1]) for (const i of slices.get(z) ?? []) { const o = sk[i]!, l = Math.hypot(Math.atan2(Math.sin(Math.atan2(o[2], o[1]) - Math.atan2(y, x)), Math.cos(Math.atan2(o[2], o[1]) - Math.atan2(y, x))) * 0.035, o[0] - s); if (l < d) { d = l; best = i; } } return best; };
    for (let n = 0; n < mine.length; n++) { const i = mine[n]!, d = ease(end - S[n]!, 0.002, 0.034), mx = X[n]! - get(cx, S[n]!), my = Y[n]! - get(cy, S[n]!); v.fromBufferAttribute(N3, i).applyMatrix3(turn).normalize(); const faces = -(v.dot(F.rd) * mx + v.dot(F.bk) * my) / (Math.hypot(mx, my) + 1e-6); sleeve[i * 2] = d * ease(faces, 0.1, 0.6); sleeve[i * 2 + 1] = d; }
    for (let n = 0; n < mine.length; n++) {
      const i = mine[n]!, s = S[n]!, [ax, ay, a, b] = thickness(s / F.L, build), k = ease(s, end - BACK, end - 0.032); if (k <= 0) continue;
      const mx = get(cx, s), my = get(cy, s), r0 = get(R, s), x = X[n]! - mx, y = Y[n]! - my, f = Math.atan2(y, x), r = Math.hypot(x, y), skinR = (a * b) / Math.hypot(b * Math.cos(f), a * Math.sin(f)), wall = Math.min(0.012, Math.max(-0.002, r - r0)) , to = skinR + GAP + wall * 0.85, X1 = ax + Math.cos(f) * to, Y1 = ay + Math.sin(f) * to;
      const dx = (X1 - X[n]!) * k, dy = (Y1 - Y[n]!) * k; v.fromBufferAttribute(P, i).applyMatrix4(toC).addScaledVector(F.rd, dx).addScaledVector(F.bk, dy).applyMatrix4(fromC); P.setXYZ(i, v.x, v.y, v.z);
      const h = skinAt(s, X[n]! + dx - ax, Y[n]! + dy - ay); if (h < 0) continue; const c = ease(s, end - BACK, end - 0.045), w = new Map<number, number>(); for (let m = 0; m < 4; m++) { const o = J.getComponent(i, m), u = same[Js.getComponent(h, m)]!; w.set(o, (w.get(o) ?? 0) + W.getComponent(i, m) * (1 - c)); if (u >= 0) w.set(u, (w.get(u) ?? 0) + Ws.getComponent(h, m) * c); }
      const top = [...w].filter((e) => e[1] > 0).sort((p, t) => t[1] - p[1]).slice(0, 4), sum = top.reduce((z, e) => z + e[1], 0) || 1; for (let m = 0; m < 4; m++) { J.setComponent(i, m, top[m]?.[0] ?? 0); W.setComponent(i, m, (top[m]?.[1] ?? 0) / sum); }
    }
    // a dark lining behind the cloth, seen only from the arm's side: the scanned sleeve has holes, and the floor shone through them
    const M = 28, ROWS = 6, base = lining.p.length / 3; for (let q0 = 0; q0 < ROWS; q0++) { const s = end - 0.012 - q0 * 0.011, [ax, ay, a, b] = thickness(s / F.L, build); for (let m = 0; m < M; m++) { const f = (m / M) * Math.PI * 2, r = (a * b) / Math.hypot(b * Math.cos(f), a * Math.sin(f)) + GAP + 0.003; v.copy(F.E).addScaledVector(F.along, s).addScaledVector(F.rd, ax + Math.cos(f) * r).addScaledVector(F.bk, ay + Math.sin(f) * r).applyMatrix4(fromS); lining.p.push(v.x, v.y, v.z); const h = Math.max(0, skinAt(s, Math.cos(f), Math.sin(f))); for (let c = 0; c < 4; c++) { lining.j.push(Js.getComponent(h, c)); lining.w.push(Ws.getComponent(h, c)); }
      if (q0) { const n = (m + 1) % M, o = base + (q0 - 1) * M, u = o + M; const tri = [o + m, o + n, u + m, o + n, u + n, u + m]; lining.i.push(...(F.rd.clone().cross(F.bk).dot(F.along) > 0 ? tri : tri.reverse())); } } }
  }
  P.needsUpdate = true; J.needsUpdate = true; W.needsUpdate = true; g.setAttribute('_sleeve', new THREE.BufferAttribute(sleeve, 2));
  if (!lining.i.length) return null; const d = new THREE.BufferGeometry(); d.setAttribute('position', new THREE.Float32BufferAttribute(lining.p, 3)); d.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(lining.j, 4)); d.setAttribute('skinWeight', new THREE.Float32BufferAttribute(lining.w, 4)); d.setIndex(lining.i);
  const mesh = new THREE.SkinnedMesh(d, new THREE.MeshBasicMaterial({ color: 0x0d0c0b, side: THREE.FrontSide })); mesh.name = 'lining'; mesh.frustumCulled = false; skin.parent!.add(mesh); mesh.position.copy(skin.position); mesh.quaternion.copy(skin.quaternion); mesh.scale.copy(skin.scale); mesh.updateMatrixWorld(true); mesh.bind(skin.skeleton, skin.bindMatrix); return mesh;
}
