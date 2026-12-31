/** Hair on its springs: it settles, never blows up, swings the same at any rate; and the points: none moves on the scalp, none is swung into neck, face or shoulders. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
import { character } from '../../src/people/cast.ts';
import { createOpponent, type Opponent } from '../../src/people/opponent.ts';
import { FREE, HairSway, Lag } from '../../src/people/sway.ts';

const Y = new THREE.Vector3(0, 1, 0), smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (6 * t - 15) + 10); };
/** Turns the head by 0.9 radians in 0.35 s; answers the lag about the vertical every tenth of a second, and the largest. */
function swing(fps: number, seconds = 1.5, still = false): { at: number[]; most: number; last: number } {
  const s = new HairSway({ give: 1, pace: 7.5, fall: 0.03 }, new THREE.Vector3()), q = new THREE.Quaternion(), p = new THREE.Vector3(0, 0.44, 0.77), at: number[] = []; let most = 0, last = 0; s.step(q, p, 0);
  for (let i = 1; i <= seconds * fps; i++) { q.setFromAxisAngle(Y, 0.9 * smooth(i / fps / 0.35)); last = s.step(q, p, 1 / fps, still); const y = s.uniforms.hTurnA.value.y; most = Math.max(most, Math.abs(y)); if (i % (fps / 10) === 0) at.push(y); }
  return { at, most, last };
}
describe('hair on its springs', () => {
  it('one spring is exact: one long step is many short ones', () => {
    const a = new Lag(9, 0.35), b = new Lag(9, 0.35); a.step(2, 0.1, 0.4); b.step(2, 0.1, 0.001); for (let i = 1; i < 400; i++) b.step(0, 0.1, 0.001); expect(a.x).toBeCloseTo(b.x, 9); expect(a.v).toBeCloseTo(b.v, 8);
  });
  it('swings the same at 30, 60 and 120 pictures a second, stays behind, swings past, and settles', () => {
    const r = [30, 60, 120].map((f) => swing(f, 4)); for (let i = 0; i < r[0]!.at.length; i++) { expect(Math.abs(r[0]!.at[i]! - r[2]!.at[i]!)).toBeLessThan(0.05); expect(Math.abs(r[1]!.at[i]! - r[2]!.at[i]!)).toBeLessThan(0.025); }
    for (const x of r) { expect(x.most).toBeGreaterThan(0.1); expect(x.most).toBeLessThan(0.34); expect(x.at[1]!).toBeLessThan(-0.05); expect(Math.max(...x.at)).toBeGreaterThan(0.02); expect(Math.abs(x.at.at(-1)!)).toBeLessThan(0.016); }
  });
  it('is not thrown about by a jump, a long wait or a still picture, and rests when asked to', () => {
    const s = new HairSway({ give: 1, pace: 19, fall: 0.03 }, new THREE.Vector3()), q = new THREE.Quaternion(), p = new THREE.Vector3(); s.step(q, p, 0.016); q.setFromAxisAngle(Y, 2); expect(s.step(q, p.set(0, 0, 3), 0.016)).toBe(0);
    for (let i = 0; i < 300; i++) { q.setFromAxisAngle(Y, i % 2 ? 0.4 : -0.4); const f = s.step(q, p, [0.1, 0, 0.004][i % 3]!); expect(Number.isFinite(f)).toBe(true); expect(f).toBeLessThan(0.09); } expect(swing(60, 1, true).most).toBe(0);
  });
});
describe('the points', () => {
  const crew: Record<string, Opponent> = {}; beforeAll(async () => { for (const w of ['ray', 'vera', 'milo'] as const) crew[w] = await createOpponent('low', { who: await character(w) }); }, 120_000);
  const mesh = (w: string, n: string) => { let m!: THREE.SkinnedMesh; crew[w]!.root.traverse((o) => { if (o.name === n) m = o as THREE.SkinnedMesh; }); return m; };
  it('are free only away from the scalp, and the strands have a way', () => {
    for (const w in crew) for (const n of ['hair', 'haircard']) {
      const g = mesh(w, n).geometry, L = g.getAttribute('_lock'), P = g.getAttribute('position'), S = mesh(w, 'skin').geometry.getAttribute('position'); let most = 0, held = 0, moved = 0; expect(L.count).toBe(P.count);
      for (let i = 0; i < P.count; i += 7) { const f = L.getW(i) * FREE; most = Math.max(most, f); expect(f).toBeGreaterThanOrEqual(0); if (w !== 'vera' || n !== 'hair') expect(Math.hypot(L.getX(i), L.getY(i), L.getZ(i))).toBeGreaterThan(0.04); if (n === 'haircard') { if (g.getAttribute('_shade').getX(i) < 0) { held++; moved = Math.max(moved, f); } continue; } /* the veil on the scalp; loose tips may lie on skin and still be free */ if (w === 'vera') { if (g.getAttribute('uv').getY(i) > 0) { held++; moved = Math.max(moved, f); } continue; }
        let d = 1; for (let k = 0; k < S.count; k++) d = Math.min(d, Math.hypot(P.getX(i) - S.getX(k), P.getY(i) - S.getY(k), P.getZ(i) - S.getZ(k))); if (d < 0.0025) { held++; moved = Math.max(moved, f); } }
      expect(most, w + n).toBeGreaterThan(0.7); if (w !== 'vera' || n === 'hair') { expect(held, w + n).toBeGreaterThan(0); expect(moved, w + n).toBeLessThan(0.12); }
    }
  }, 60_000);
  it('Vera: no cord is swung into her neck, face or shoulders', () => {
    const o = crew['vera']!, H = mesh('vera', 'hair'), body = ['skin', 'cloth'].map((n) => mesh('vera', n));
    const sway = o.sway.uniforms, v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), rest = new THREE.Vector3(), L = H.geometry.getAttribute('_lock'), P = H.geometry.getAttribute('position'); let far = 0, worse = 0, seen = 0;
    const move = (i: number, out: THREE.Vector3) => { const f = L.getW(i) * FREE * sway.hGive.value, k = 0.5 + 0.5 * Math.sin(P.getX(i) * 83 + P.getY(i) * 47 + P.getZ(i) * 71); out.fromBufferAttribute(P, i); const p = a.copy(out).sub(sway.hPivot.value), d = b.copy(sway.hTurnA.value).lerp(sway.hTurnB.value, k).cross(p).add(n.copy(sway.hGoA.value).lerp(sway.hGoB.value, k)), w = n.set(p.x, 0.0001, p.z).normalize(); d.addScaledVector(w, -Math.min(0, d.dot(w)) * 0.85); return out.addScaledVector(d, f); };
    for (const x of [1.4, -1.4]) {
      o.lookAt({ x: -x, y: 0.2, z: 0.2 } as THREE.Vector3); o.settle(2); o.lookAt({ x, y: 0.2, z: 0.2 } as THREE.Vector3); for (let t = 0; t < 4; t++) { for (let i = 0; i < 4; i++) o.update(1 / 30);
        o.root.updateMatrixWorld(true); const pts: number[] = [], nor: number[] = []; for (const m of body) { const p = m.geometry.getAttribute('position'), q = m.geometry.getAttribute('normal'), e = 0.002; for (let i = 0; i < p.count; i++) { m.applyBoneTransform(i, v.fromBufferAttribute(p, i)); pts.push(v.x, v.y, v.z); m.applyBoneTransform(i, n.fromBufferAttribute(p, i).addScaledVector(a.fromBufferAttribute(q, i), e)); n.sub(v).normalize(); nor.push(n.x, n.y, n.z); } }
        const deep = (q: THREE.Vector3) => { let d = 9, at = 0; for (let i = 0; i < pts.length; i += 3) { const e = (pts[i]! - q.x) ** 2 + (pts[i + 1]! - q.y) ** 2 + (pts[i + 2]! - q.z) ** 2; if (e < d) { d = e; at = i; } } return Math.sqrt(d) > 0.03 ? 0 : Math.max(0, -((q.x - pts[at]!) * nor[at]! + (q.y - pts[at + 1]!) * nor[at + 1]! + (q.z - pts[at + 2]!) * nor[at + 2]!)); };
        for (let i = 0; i < P.count; i += 41) { if (L.getW(i) * FREE < 0.05) continue; H.applyBoneTransform(i, move(i, v)); H.applyBoneTransform(i, rest.fromBufferAttribute(P, i)); far = Math.max(far, v.distanceTo(rest)); seen++; if (deep(v) > deep(rest) + 0.004) worse++; }
      }
    }
    console.log('vera swings', far.toFixed(4), 'points deeper by 4 mm:', worse, 'of', seen); expect(far).toBeGreaterThan(0.008); expect(worse / seen).toBeLessThan(0.02);
  }, 120_000);
});
