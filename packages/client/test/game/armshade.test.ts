import { expect, it } from 'vitest';
import * as THREE from 'three';
import { ArmShade, HALF, hides, TOP } from '../../src/game/armshade.ts';

const BONES = ['lowerarm', 'hand', 'index_01', 'index_04', 'middle_01', 'middle_04', 'pinky_01', 'pinky_04', 'thumb_02', 'thumb_04'];
/** A straight arm at this height over the table, fingers to -z. */
const arm = (y: number, x = 0.3, z = 0.5) => { const r = new THREE.Group(); BONES.forEach((n) => { const b = new THREE.Bone(); b.name = `${n}_r`; b.position.set(x, TOP + y, z + (n === 'lowerarm' ? 0.25 : n === 'hand' ? 0 : n.endsWith('4') ? -0.17 : -0.09)); r.add(b); }); r.updateMatrixWorld(true); return r; };
const count = (s: ArmShade) => (s.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount;

it('a stick hides the more the nearer it is, and nothing far off', () => {
  const at = (h: number, x: number) => hides(x, 0, [0, h, -0.05], [0, h, 0.05], 0.009);
  expect(at(0.009, 0)).toBeGreaterThan(0.8); expect(at(0.03, 0)).toBeLessThan(at(0.015, 0)); expect(at(0.009, 0.02)).toBeLessThan(at(0.009, 0.01)); expect(at(0.009, 0.06)).toBeLessThan(0.01); expect(at(0.15, 0)).toBeLessThan(0.01);
});
it('an arm on the table is drawn, one high above it or away from it is not, and nothing hangs over the edge', () => {
  const s = new ArmShade(), box = ((s.mesh.material as THREE.ShaderMaterial).uniforms['uBox']!.value as THREE.Vector4[])[0]!;
  s.set('mine', arm(0.02), ['r']); s.update(); expect(count(s)).toBe(1); expect(box.w).toBeLessThanOrEqual(HALF); expect(box.x).toBeLessThan(0.3); expect(box.z).toBeGreaterThan(0.3);
  s.set('mine', arm(0.3), ['r']); s.update(); expect(count(s)).toBe(0); expect(s.mesh.visible).toBe(false);
  s.set('mine', arm(0.02, 0.3, 1.2), ['r']); s.update(); expect(count(s)).toBe(0);
  const a = arm(0.02); s.set('mine', a, ['r']); a.visible = false; s.update(); expect(count(s)).toBe(0); s.set('his', new THREE.Group()); s.update(); expect(count(s)).toBe(0);
});
