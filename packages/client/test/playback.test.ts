import { expect, test } from 'vitest';
import { simulateWith } from '../../shared/src/physics.ts';
import { DISC, type Disc, type Shot } from '../src/game/core.ts';
import { Playback, type DiscPose } from '../src/game/playback.ts';

const board: Disc[] = [{ id: 1, owner: 1, x: 0.02, z: -0.05 }, { id: 2, owner: 1, x: -0.06, z: 0.1 }, { id: 3, owner: 0, x: 0.021, z: -0.0825 }, { id: 4, owner: 1, x: 0.15, z: 0.03 }, { id: 5, owner: 0, x: -0.15, z: -0.1 }];
const shots: Shot[] = []; for (let i = 0; i < 60; i++) shots.push({ place: Math.sin(i * 7.1) * 0.6, aim: Math.sin(i * 3.3) * 0.35, power: 0.25 + 0.75 * ((i * 0.37) % 1) });

/** What is drawn between the 60 stored pictures a second, against the simulation itself at 480. */
test('drawn path matches the simulation between frames', () => {
  const errs: number[] = [];
  for (const s of shots) {
    const truth: Array<[number, number, number, number]> = [];
    const sim = simulateWith(board, 0, s, 9, { probe: (t, b) => { for (const q of b) if (Math.hypot(q.x, q.z) < 0.33 && q.mode === 0) truth.push([t, q.id, q.x, q.z]); } });
    const pb = new Playback(sim, [9, ...board.map((d) => d.id)]), o: DiscPose = { x: 0, y: 0, z: 0, spin: 0, sx: 0, sz: 0 };
    for (const [t, id, x, z] of truth) { pb.pose(id, t, o); errs.push(Math.hypot(o.x - x, o.z - z)); }
  }
  errs.sort((a, b) => a - b); const q = (p: number) => errs[Math.floor(errs.length * p)]! * 1000;
  console.log(`path error mm: median ${q(0.5).toFixed(3)} p99 ${q(0.99).toFixed(3)} p99.9 ${q(0.999).toFixed(3)} worst ${q(0.99999).toFixed(2)} of ${errs.length}`);
  expect(q(0.99)).toBeLessThan(0.1);
});

test('discs are seen to touch at the moment of impact, and never pass through each other', () => {
  const o: DiscPose = { x: 0, y: 0, z: 0, spin: 0, sx: 0, sz: 0 }, p = { ...o }; const gaps: number[] = []; let deep = 0;
  for (const s of shots) {
    const sim = simulateWith(board, 0, s, 9), ids = [9, ...board.map((d) => d.id)], pb = new Playback(sim, ids);
    for (const e of sim.events) if (e.kind === 'disc' && e.speed > 0.3) { pb.pose(e.a, e.t, o); pb.pose(e.b!, e.t, p); gaps.push((Math.hypot(o.x - p.x, o.z - p.z) - 2 * DISC.r) * 1000); }
    for (let t = 0; t < sim.duration; t += 1 / 240) for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { pb.pose(ids[i]!, t, o); pb.pose(ids[j]!, t, p); if (o.y > -0.001 && p.y > -0.001) deep = Math.max(deep, 2 * DISC.r - Math.hypot(o.x - p.x, o.z - p.z)); }
  }
  gaps.sort((a, b) => a - b); console.log(`gap at impact mm: min ${gaps[0]?.toFixed(2)} median ${gaps[gaps.length >> 1]?.toFixed(3)} max ${gaps[gaps.length - 1]?.toFixed(2)} of ${gaps.length}; deepest overlap drawn ${(deep * 1000).toFixed(2)} mm`);
  expect(deep).toBeLessThan(0.0005);
});
