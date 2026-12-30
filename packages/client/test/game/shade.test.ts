import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Shade, cover, fitLamp, moved, share } from '../../src/game/shade.ts';

const lamp = (o: { y?: number; angle?: number } = {}) => { const l = new THREE.SpotLight(0xffffff, 6, 0, o.angle ?? 1.02, 0.5, 2); l.position.set(0, o.y ?? 1.02, 0); l.target.position.set(0, -0.052, 0); l.castShadow = true; l.shadow.mapSize.setScalar(2048); l.shadow.camera.near = 0.15; l.shadow.camera.far = 3.2; l.shadow.radius = 7; l.shadow.normalBias = 0.006; return l; };
const table = () => { const s = new THREE.Scene(), l = lamp(), disc = new THREE.Mesh(new THREE.CylinderGeometry(0.0159, 0.0159, 0.0095)), bone = new THREE.Bone(), arm = new THREE.SkinnedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.1)); arm.add(bone); arm.bind(new THREE.Skeleton([bone])); disc.castShadow = arm.castShadow = true; arm.position.set(0, 0.1, -0.6); s.add(l, l.target, disc, arm); s.updateMatrixWorld(); return { s, l, disc, bone, arm }; };
const next = (s: THREE.Scene, d: Shade) => { s.updateMatrixWorld(); return d.look(s); };

describe('shadows', () => {
  it('are drawn once and then stand while nothing moves', () => { const { s } = table(), d = new Shade(); expect(next(s, d)).toBe(true); for (let i = 0; i < 20; i++) expect(next(s, d)).toBe(false); expect(d.count).toEqual({ seen: 21, drawn: 1 }); });
  it('never lag behind a disc: a tenth of a millimeter is drawn in the same picture', () => { const { s, disc } = table(), d = new Shade(); next(s, d); disc.position.x += 1e-4; expect(next(s, d)).toBe(true); disc.position.y += 1e-4; expect(next(s, d)).toBe(true); expect(next(s, d)).toBe(false); });
  it('a slow drift adds up and is not forgotten', () => { const { s, disc } = table(), d = new Shade(); next(s, d); let n = 0; for (let i = 0; i < 100; i++) { disc.position.x += 1e-5; if (next(s, d)) n++; } expect(n).toBeGreaterThan(15); expect(n).toBeLessThan(60); });
  it('breathing is followed less often than it is drawn, a hand that moves in every picture', () => {
    const { s, bone } = table(), d = new Shade(); next(s, d); let n = 0; for (let i = 0; i < 120; i++) { bone.position.y = 0.002 * Math.sin(i / 60 * 1.55); if (next(s, d)) n++; } expect(n).toBeGreaterThan(3); expect(n).toBeLessThan(40);
    n = 0; for (let i = 0; i < 30; i++) { bone.position.x += 0.004; if (next(s, d)) n++; } expect(n).toBe(30);
  });
  it('something new, gone, hidden or changed counts at once', () => {
    const { s, disc, l } = table(), d = new Shade(); next(s, d); const more = disc.clone(); s.add(more); expect(next(s, d)).toBe(true); more.visible = false; expect(next(s, d)).toBe(true); s.remove(more); expect(next(s, d)).toBe(false); disc.geometry.attributes['position']!.needsUpdate = true; expect(next(s, d)).toBe(true); l.position.x = 0.05; expect(next(s, d)).toBe(true); expect(next(s, d)).toBe(false);
  });
  it('a machine that is far too slow waits, but not long for a disc', () => { const { s, disc, bone } = table(), d = new Shade(); d.slow = true; next(s, d); let n = 0; for (let i = 0; i < 24; i++) { disc.position.x += 0.01; if (next(s, d)) n++; } expect(n).toBe(12); n = 0; for (let i = 0; i < 24; i++) { bone.position.y += 0.0005; if (next(s, d)) n++; } expect(n).toBeLessThanOrEqual(5); expect(n).toBeGreaterThan(2); });
  it('turning on the spot is a move too', () => { const a = new THREE.Matrix4(), b = new THREE.Matrix4().makeRotationY(0.01); expect(moved(a.elements, b.elements, 0.1)).toBeCloseTo(0.001, 5); });
});
describe('what the lamp covers', () => {
  it('shares the texels out over the part that is wanted', () => { const t = share(2048, 0.5, 1); expect(t.w * t.h).toBeLessThanOrEqual(2048 * 2048); expect(t.w * t.h).toBeGreaterThan(2048 * 2048 * 0.98); expect(t.h / t.w).toBeCloseTo(2, 1); expect(share(2048, 0.1, 1).h).toBeLessThanOrEqual(4096); expect(share(1024, 1, 1)).toEqual({ w: 1024, h: 1024, finer: 1 }); });
  it('everything on the table, both chairs and whoever sits there stays inside, wherever the lamp shines', () => {
    for (const [y, angle] of [[1.02, 1.02], [1.228, 0.8], [2.008, 0.62]] as const) {
      const l = lamp({ y, angle }); fitLamp(l); const c = l.shadow.camera, M = new THREE.Matrix4(); (l.shadow as unknown as { updateMatrices(l: THREE.Light): void }).updateMatrices(l); M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      expect(l.shadow.mapSize.x * l.shadow.mapSize.y).toBeLessThanOrEqual(2048 * 2048); expect(l.shadow.radius).toBeGreaterThan(7);
      for (const p of [[0.55, -0.05, 0.55], [-0.55, -0.05, -0.55], [0, 0.6, -0.72], [0, 0.6, 0.72], [0.45, 0.05, 0.6], [-0.45, 0.05, -0.6], [0.24, 0.45, -0.9], [0, 0, 0]] as const) { const v = new THREE.Vector3(...p), a = v.clone().sub(l.position).angleTo(new THREE.Vector3(0, -1, 0)); if (a > angle) continue; v.applyMatrix4(M); expect(Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)), `${y} ${p}`).toBeLessThan(1); }
      const before = l.shadow.mapSize.clone(); fitLamp(l); expect(l.shadow.mapSize).toEqual(before);
    }
  });
  it('is the whole square where nothing is found', () => expect(cover(() => false)).toEqual({ x: [-1, 1], y: [-1, 1] }));
});
