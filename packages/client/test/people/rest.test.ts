/** Hands that rest do rest: on the wood, not in the air above it; and nobody looks up with his chin out. */
import { describe, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { TABLE_TOP } from '../../src/people/motion.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
const { createOpponent } = await import('../../src/people/opponent.ts'), { character } = await import('../../src/people/cast.ts');
for (const id of ['ray', 'vera', 'milo'] as const) describe(id, async () => {
  const m = await createOpponent('low', { who: await character(id) }), go = (s: number, f?: () => void) => { for (let i = 0; i < s * 60; i++) { m.watch?.([{ id: 1, x: 0.05, y: 0, z: 0.05 }], new THREE.Vector3(0, 0.45, -0.66)); m.update(1 / 60); f?.(); } }, mm = (n: string) => (m.rig.at(n).y - TABLE_TOP) * 1000, tips = (s: string) => ['index4', 'middle4', 'ring4', 'pinky4'].map((f) => mm(`${f}_${s}`));
  test('one hand lies on the table and the other on it', () => {
    m.setMood('waiting'); m.hold('folded'); go(4); const low = tips('l'), high = tips('r'); 
    expect(Math.max(...low)).toBeLessThan(16); expect(mm('hand_l')).toBeLessThan(56); expect(mm('hand_r')).toBeLessThan(115); expect(Math.min(...high)).toBeLessThan(65); m.hold(null);
  }, 60000);
  test('looks up at you with the back and the eyes, not with the chin', async () => {
    const f = new THREE.Vector3(), up = (n: string) => { f.set(0, 0, -1).applyQuaternion(m.rig.delta(n as never)); return (Math.atan2(f.y, Math.hypot(f.x, f.z)) * 180) / Math.PI; }; go(3); let most = -99;
    for (const [k, l] of Object.entries((await character(id)).scripts ?? {})) { if (!/Near|gg|laugh|ordinary|Take/.test(k)) continue; m.face.play(k, 1, Math.min(1, l.length - 1)); go(3, () => { most = Math.max(most, up('head') - up('spine3')); }); }
    expect(most).toBeGreaterThan(-20); expect(most).toBeLessThan(18);
  }, 120000);
});
