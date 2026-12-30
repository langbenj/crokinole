import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DISC, placePosition, simulate } from '../../src/game/core.ts';
import { shotDir } from '../../src/game/aim.ts';
import { Playback, type DiscPose } from '../../src/game/playback.ts';
import { Guides } from '../../src/game/guides.ts';
import { SWEEP, curve, dial, tint } from '../../src/game/meter.ts';

const lineOf = (g: Guides) => (g.root.children as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]).find((x) => x.material.uniforms.len)!;
describe('the line', () => {
  it('points where the disc goes', () => {
    const g = new Guides(), line = lineOf(g);
    for (const seat of [0, 1] as const) for (const place of [-0.6, 0, 0.5]) for (const aim of [-0.5, 0, 0.7]) {
      g.aim(seat, place, aim); g.root.updateMatrixWorld(true); const d = shotDir(seat, place, aim), w = new THREE.Vector3(0, 0, -1).transformDirection(line.matrixWorld); expect(w.x).toBeCloseTo(d.x, 6); expect(w.z).toBeCloseTo(d.z, 6);
    }
  });
  it('is where the real shot goes', () => {
    const g = new Guides(), line = lineOf(g); g.aim(0, 0.3, 0.15); g.root.updateMatrixWorld(true); const w = new THREE.Vector3(0, 0, -1).transformDirection(line.matrixWorld);
    const play = new Playback(simulate([], 0, { place: 0.3, aim: 0.15, power: 0.6 }, 1), [1]), p = placePosition(0, 0.3), q: DiscPose = { x: 0, y: 0, z: 0, spin: 0, sx: 0, sz: 0 };
    for (const t of [0.02, 0.04]) { expect(play.pose(1, t, q)).toBeTruthy(); const x = q.x - p.x, z = q.z - p.z, r = Math.hypot(x, z); expect(r).toBeGreaterThan(DISC.r); expect((x * w.x + z * w.z) / r).toBeGreaterThan(0.99999); }
  });
});
describe('the power meter', () => {
  const end = (s: string) => s.split(' ').slice(-2).map(Number) as [number, number];
  it('curves round the disc, clear of it, and leaves the arrow free', () => {
    for (const way of [{ x: 0, y: -1 }, { x: 0.7, y: -0.7 }, { x: -0.7, y: -0.7 }]) for (const left of [false, true]) {
      const d = dial(195, 480, way, 15, 390, left), a = Math.atan2(way.y, way.x); expect(d.r).toBeGreaterThan(15 * 2);
      for (let u = 0; u <= 1; u += 0.1) { const b = Math.abs(d.from + (d.to - d.from) * u - a); expect(Math.min(b, 2 * Math.PI - b)).toBeGreaterThan(0.6); }
    }
    expect(SWEEP.from - SWEEP.to).toBeGreaterThan(150);
  });
  it('lies on the side where the hand is not', () => { expect(dial(195, 480, { x: 0, y: -1 }, 15, 390).tx).toBeLessThan(150); expect(dial(195, 480, { x: 0, y: -1 }, 15, 390, true).tx).toBeGreaterThan(240); });
  it('grows with the power, from behind the disc forward', () => { const d = dial(195, 480, { x: 0, y: -1 }, 15, 390); let y = Infinity; for (let u = 0.2; u <= 1; u += 0.1) { const e = end(curve(d, u)); expect(e[1]).toBeLessThan(y); y = e[1]; expect(Math.hypot(e[0] - 195, e[1] - 480)).toBeCloseTo(d.r, 0); } });
  it('keeps the number on the screen', () => { expect(dial(30, 480, { x: 0, y: -1 }, 15, 390).tx).toBeGreaterThanOrEqual(22); expect(dial(370, 480, { x: 0, y: -1 }, 15, 390, true).tx).toBeLessThanOrEqual(368); });
  it('goes from pale to red', () => { expect(tint(0)).toBe('rgb(255,240,205)'); expect(tint(1)).toBe('rgb(240,66,24)'); });
});
