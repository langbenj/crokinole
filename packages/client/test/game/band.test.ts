import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BOARD, DISC, PLACE_MAX, placePosition, simulate } from '../../src/game/core.ts';
import { shotDir } from '../../src/game/aim.ts';
import { Playback, type DiscPose } from '../../src/game/playback.ts';
import { BAND, Guides, bandAt } from '../../src/game/guides.ts';

const parts = (g: Guides) => { const m = g.root.children as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]; return { band: m.find((x) => x.material.uniforms.side)!, line: m.find((x) => x.material.uniforms.len)! }; };
describe('line and power band', () => {
  it('show the very numbers of the shot, and point where the disc goes', () => {
    const g = new Guides(), { band, line } = parts(g);
    for (const seat of [0, 1] as const) for (const place of [-0.6, 0, 0.5]) for (const aim of [-0.5, 0, 0.7]) for (const power of [0, 0.31, 1]) {
      g.aim(seat, place, aim, power); expect(band.material.uniforms.p!.value).toBe(power); g.root.updateMatrixWorld(true);
      const p = placePosition(seat, place), d = shotDir(seat, place, aim), way = new THREE.Vector3(0, 0, -1); expect(band.position.x).toBeCloseTo(p.x, 9); expect(band.position.z).toBeCloseTo(p.z, 9);
      for (const m of [band, line]) { const w = way.clone().transformDirection(m.matrixWorld); expect(w.x).toBeCloseTo(d.x, 6); expect(w.z).toBeCloseTo(d.z, 6); }
    }
    g.aim(0, 0, 0, 0.4); g.aim(0, 0, 0, null); expect(band.material.uniforms.p!.value).toBe(0.4); // fades with what it said
  });
  it('is where the real shot goes', () => {
    const g = new Guides(), { line } = parts(g); g.aim(0, 0.3, 0.15, 0.6); g.root.updateMatrixWorld(true); const w = new THREE.Vector3(0, 0, -1).transformDirection(line.matrixWorld);
    const play = new Playback(simulate([], 0, { place: 0.3, aim: 0.15, power: 0.6 }, 1), [1]), p = placePosition(0, 0.3), q: DiscPose = { x: 0, y: 0, z: 0, spin: 0, sx: 0, sz: 0 };
    for (const t of [0.02, 0.04]) { expect(play.pose(1, t, q)).toBeTruthy(); const x = q.x - p.x, z = q.z - p.z, r = Math.hypot(x, z); expect(r).toBeGreaterThan(0.02); expect((x * w.x + z * w.z) / r).toBeGreaterThan(0.99999); }
  });
  it('lies round the disc and on the board, wherever the disc stands and whichever way it points', () => {
    expect(BAND.r0).toBeGreaterThan(DISC.r); expect(Math.hypot(0, BOARD.outerLineR) + BAND.r1 + BAND.bed).toBeLessThan(BOARD.surfaceR + 1e-3); void PLACE_MAX;
    expect(bandAt(0)).toBeCloseTo(BAND.from, 9); expect(bandAt(1)).toBeCloseTo(BAND.to, 9); const deg = ((BAND.from - BAND.to) * 180) / Math.PI; expect(deg).toBeGreaterThan(99); expect(deg).toBeLessThan(141);
  });
});
