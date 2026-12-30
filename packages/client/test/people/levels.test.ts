/** The coarser levels: which one is drawn, that nothing of him can leave the balls that stand for him, and how far they lie from the real thing. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
import { Balls, CALM, MOST, pick, type Level } from '../../src/people/levels.ts';
import { createHand } from '../../src/people/hand.ts';
import { createOpponent, type Opponent } from '../../src/people/opponent.ts';
import { character } from '../../src/people/cast.ts';

interface State { parts: Level[]; shade: Level; now: number }
describe('levels', () => {
  const L = [0, 0.0002, 0.0004, 0.001].map((err) => ({ err }));
  it('takes the coarsest whose mistake nobody can see, and keeps still at the border', () => {
    expect(pick(L, 0, 100)).toBe(3); expect(pick(L, 0, 1000)).toBe(2); expect(pick(L, 3, 8000)).toBe(0);
    const edge = MOST / 0.0004; expect(pick(L, 2, edge * 0.99)).toBe(2); expect(pick(L, 2, edge * 1.01)).toBe(1); expect(pick(L, 1, edge * 0.99)).toBe(1); expect(pick(L, 1, edge * CALM * 0.99)).toBe(2);
    for (let px = 50; px < 9000; px += 37) for (let n = 0; n < 4; n++) expect(L[pick(L, n, px)]!.err * px).toBeLessThanOrEqual(MOST);
  });
  const crew: Record<string, Opponent> = {}; beforeAll(async () => { for (const w of ['ray', 'vera', 'milo'] as const) crew[w] = await createOpponent('high', { who: await character(w) }); }, 120_000);
  const each = (f: (m: THREE.SkinnedMesh, who: string) => void) => { for (const w in crew) crew[w]!.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) f(o as THREE.SkinnedMesh, w); }); };
  it('lists stay inside the index and point at points that are there', () => each((m, w) => {
    const s = m.userData['levels'] as State | undefined; if (!s) return; const ix = m.geometry.index!, n = m.geometry.getAttribute('position').count; let top = 0; for (let i = 0; i < ix.count; i++) top = Math.max(top, ix.getX(i)); expect(top, `${w} ${m.name}`).toBeLessThan(n);
    for (const p of [...s.parts, s.shade]) { expect(p.count % 3).toBe(0); expect(p.count).toBeGreaterThan(0); expect(p.start + p.count).toBeLessThanOrEqual(ix.count); } expect(s.shade.count).toBeLessThanOrEqual(s.parts[0]!.count);
  }));
  it('no point ever leaves the balls', () => {
    const v = new THREE.Vector3(); for (const w in crew) { const p = crew[w]!; p.setPose({ side: 0.8, forward: 0.8, rise: 0.4, yaw: -0.4 }); p.setAim({ place: 0.5, aim: 0.2, drag: 0.8 }); p.settle(2); p.root.updateMatrixWorld(true); }
    each((m, w) => { const b = new Balls(m) as unknown as { bones: THREE.Object3D[]; r: number[] }; m.skeleton.update(); const at = b.bones.map((x) => new THREE.Vector3().setFromMatrixPosition(x.matrixWorld));
      const n = m.geometry.getAttribute('position').count; for (let i = 0; i < n; i += 37) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.6, 0.8, 0]]) { const s = v.x * d[0]! + v.y * d[1]! + v.z * d[2]!; expect(s, `${w} ${m.name}`).toBeLessThanOrEqual(Math.max(...at.map((c, k) => c.x * d[0]! + c.y * d[1]! + c.z * d[2]! + b.r[k]!)) + 1e-4); } } });
  });
  it('an arm divided less often lies as near as forearm.ts says', () => {
    let n = 0; each((m, w) => { if (m.name !== 'hands') return; const s = m.userData['levels'] as State, P = m.geometry.getAttribute('position'), ix = m.geometry.index!;
      for (const l of s.parts.slice(1)) { const far = off(P, ix, s.parts[0]!, l); expect(far[1], w).toBeLessThan(l.err); expect(far[2], w).toBeLessThan(l.err * 2); n++; } }); expect(n).toBe(6);
  }, 60_000);
  it('the player\'s hand has them too', async () => { const h = await createHand('high'); let n = 0; h.root.traverse((o) => { if (o.userData['levels']) n++; }); expect(n).toBe(2); });
});
/** Distances of the finest level's points from the surface of another: middle, 99 of 100, largest. */
function off(P: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, ix: THREE.BufferAttribute, a: Level, b: Level): number[] {
  const S = 0.02, cells = new Map<string, number[]>(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], q = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Triangle(), box = new THREE.Box3();
  for (let i = b.start; i < b.start + b.count; i += 3) { box.makeEmpty(); for (let k = 0; k < 3; k++) box.expandByPoint(v[k]!.fromBufferAttribute(P, ix.getX(i + k))); box.expandByScalar(0.004); for (let x = Math.floor(box.min.x / S); x <= box.max.x / S; x++) for (let y = Math.floor(box.min.y / S); y <= box.max.y / S; y++) for (let z = Math.floor(box.min.z / S); z <= box.max.z / S; z++) { const k = `${x},${y},${z}`; const l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); } }
  const seen = new Set<number>(), out: number[] = []; for (let i = a.start; i < a.start + a.count; i++) seen.add(ix.getX(i));
  for (const i of seen) { q.fromBufferAttribute(P, i); let d = 0.004; for (const j of cells.get(`${Math.floor(q.x / S)},${Math.floor(q.y / S)},${Math.floor(q.z / S)}`) ?? []) { t.a.fromBufferAttribute(P, ix.getX(j)); t.b.fromBufferAttribute(P, ix.getX(j + 1)); t.c.fromBufferAttribute(P, ix.getX(j + 2)); d = Math.min(d, t.closestPointToPoint(q, c).distanceTo(q)); } out.push(d); }
  out.sort((x, y) => x - y); return [out[out.length >> 1]!, out[Math.floor(out.length * 0.99)]!, out[out.length - 1]!];
}
