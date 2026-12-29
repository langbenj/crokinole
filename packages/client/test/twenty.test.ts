import { expect, test } from 'vitest';
import { BOARD, DISC, applyShot, newGame, type Disc, type Shot } from '../src/game/core.ts';
import { Playback, RATTLE, type DiscPose } from '../src/game/playback.ts';
import { GLOW, TwentyGlow } from '../src/game/twenty.ts';

const pose = (): DiscPose => ({ x: 0, y: 0, z: 0, spin: 0, sx: 0, sz: 0 });
const play = (board: Disc[], shot: Shot) => { const id = Math.max(0, ...board.map((d) => d.id)) + 1; return applyShot({ ...newGame(0), board, nextDiscId: id }, shot); };
/** Every shot at an open hole that goes in, soft and hard. */
const sunk = Array.from({ length: 40 }, (_, i) => play([], { place: 0, aim: 0.004 * Math.sin(i), power: 0.3 + i * 0.008 })).filter((r) => r.sim.sunk.length);

test('a sunk disc tips, drops, rattles a hair and lies flat, never through the floor', () => {
  expect(sunk.length).toBeGreaterThan(8);
  for (const { sim } of sunk) {
    const id = sim.sunk[0]!, on = new Playback(sim, [id]), off = new Playback(sim, [id], true), a = pose(), b = pose(), land = sim.events.filter((e) => e.kind === 'hole').pop()!.t; let most = 0;
    for (let t = 0; t <= on.length; t += 1 / 240) {
      on.pose(id, t, a); off.pose(id, t, b); expect([a.x, a.z, a.spin]).toEqual([b.x, b.z, b.spin]); // where it lies is the simulation's business
      if (t <= land) { expect(a).toEqual(b); continue; }
      most = Math.max(most, Math.hypot(a.sx - b.sx, a.sz - b.sz)); expect(a.y - Math.hypot(a.sx, a.sz) * (DISC.r - 0.0022)).toBeGreaterThan(-BOARD.holeDepth - 1.5e-3);
      if (t > land + 0.2) expect(a.y - Math.hypot(a.sx, a.sz) * (DISC.r - 0.0022)).toBeGreaterThanOrEqual(-BOARD.holeDepth - 1e-5);
    }
    expect(most).toBeGreaterThan(0.01); expect(most).toBeLessThanOrEqual(RATTLE.slope); on.pose(id, on.length, a); expect(Math.hypot(a.sx, a.sz)).toBeLessThan(1e-9); expect(a.y).toBeCloseTo(-BOARD.holeDepth, 6); expect(on.length - off.length).toBeLessThan(RATTLE.time);
  }
});

test('the light at the lip lasts under a second, and stands still for those who want little motion', () => {
  const g = new TwentyGlow(); expect(g.update(0.1)).toBe(0); g.start(); let on = 0, top = 0; for (let i = 0; i < 120; i++) { const k = g.update(1 / 60); if (k > 0) on++; top = Math.max(top, k); } expect(on / 60).toBeLessThan(1); expect(top).toBe(1);
  g.start(); const seen = new Set<number>(); for (let i = 0; i < 120; i++) seen.add(g.update(1 / 60, true)); expect([...seen].sort()).toEqual([0, GLOW.still]);
});
