import { expect, it } from 'vitest';
import * as THREE from 'three';
import { loadPerson } from './node-man.ts';
import { EAR, earsAndNose, FAR, FINGER, thinness, thinSkin, through } from '../../src/people/thin.ts';
import { skinShadows } from '../../src/people/materials.ts';

const box = (w: number, h: number, d: number) => { const g = new THREE.BoxGeometry(w, h, d, 12, 12, 2); return [g.attributes.position!.array, g.attributes.normal!.array, g.index!.array] as const; };
it('thin flesh lets more light through than thick, and beyond what is measured nothing', () => {
  expect(through(0.003, EAR)).toBeGreaterThan(through(0.008, EAR)); expect(through(0.012, FINGER)).toBeGreaterThan(through(0.012, EAR)); expect(through(FAR, EAR)).toBe(0); expect(through(FAR - 1e-6, EAR)).toBeLessThan(0.001);
  const most = (d: number) => Math.max(...thinness(...box(0.06, 0.06, d), () => 1, EAR)); expect(most(0.004)).toBeGreaterThan(0.5); expect(most(0.012)).toBeLessThan(0.3); expect(most(0.04)).toBe(0);
});
it('nothing is measured where it is not wanted', () => { expect(Math.max(...thinness(...box(0.06, 0.06, 0.004), () => 0, EAR))).toBe(0); });
it('ears count, lids and lips do not', () => { expect(earsAndNose(0.08, -0.02, 0.09)).toBe(1); expect(earsAndNose(-0.08, -0.02, 0.09)).toBe(1); expect(earsAndNose(0.032, 0, 0)).toBe(0); expect(earsAndNose(0, -0.062, -0.02)).toBe(0); });
it("a man's fingers let some light through", async () => {
  const { meshes } = (await loadPerson('hand_low')) as { meshes: THREE.SkinnedMesh[] }, m = meshes.find((x) => (x.material as THREE.Material).name === 'myhand')!; thinSkin(m, FINGER); const t = m.geometry.getAttribute('_thin'); let n = 0, top = 0; for (let i = 0; i < t.count; i++) { if (t.getX(i) > 0.1) n++; top = Math.max(top, t.getX(i)); }
  expect(t.count).toBe(m.geometry.getAttribute('position').count); expect(n).toBeGreaterThan(40); expect(n).toBeLessThan(t.count * 0.7); expect(top).toBeLessThan(0.9);
});
it('every kind of lamp has its warm shadow rim', () => { expect(skinShadows.match(/skinShade\(/g)?.length).toBe(skinShadows.match(/get\w*Shadow\(/g)?.length); expect(skinShadows).toContain('skinShade(' ); });
