import { expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { Lids } from '../../src/people/lids.ts';
import type { Opponent } from '../../src/people/opponent.ts';
import { character } from '../../src/people/cast.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));

export function watch(p: Opponent) {
  const meshes: THREE.SkinnedMesh[] = []; p.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isMesh) meshes.push(o as THREE.SkinnedMesh); });
  const lids = new Lids(meshes, p.rig), m = meshes.find((x) => x.name === 'wet' || (x.material as THREE.Material).name === 'wet')!, D = m.morphTargetDictionary!, fw = new THREE.Vector3(), q = new THREE.Quaternion();
  const w = (set: (n: string, k: number) => void) => { for (const n in D) set(n, m.morphTargetInfluences![D[n]!]!); };
  return () => ([0, 1] as const).map((s) => {
    fw.set(0, 0, -1).applyQuaternion(q.copy(p.rig.delta('head')).invert().multiply(p.rig.delta(s ? 'eye_r' : 'eye_l'))); const at = Math.atan2(fw.y, Math.hypot(fw.x, fw.z)), up = lids.edge(s, true, w), low = lids.edge(s, false, w);
    /* in halves of an iris: above 1 white shows over it; and how much is open at all */ return { over: (up - at) / lids.iris, under: (at - low) / lids.iris, open: (up - low) / lids.iris, up, at };
  });
}
test.each(['ray', 'milo', 'vera'] as const)('no white shows above the iris of %s, in any look, and the lids go down with the eyes', async (id) => {
  const { createOpponent } = await import('../../src/people/opponent.ts');
  const who = await character(id), p = await createOpponent('low', { who }), look = watch(p); let over = 0, where = '', lowest = 9; const you = new THREE.Vector3(0, 0.5, 0.9);
  for (const key in who.scripts) for (let v = 0; v < who.scripts[key]!.length; v++) {
    p.settle(0.8); p.watch?.([{ id: 1, x: 0.1, y: 0, z: 0.2 }], you); p.face.play(key, 1, v);
    for (let t = 0; t < 3.6; t += 1 / 30) { p.update(1 / 30); for (const e of look()) { if (e.open > 0.25 && e.over > over) { over = e.over; where = `${key} ${v} at ${t.toFixed(2)}`; } if (e.at < -0.25) lowest = Math.min(lowest, e.over); } }
  }
  expect(over, where).toBeLessThan(1.02); expect(lowest).toBeLessThan(0.8);
}, 120000);
