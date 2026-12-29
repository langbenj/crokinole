import { expect, test } from 'vitest';
import { simulate } from '../../shared/src/physics.ts';
import { BOARD } from '../../shared/src/constants.ts';
import { discValue } from '../../shared/src/rules.ts';
import { DISC, type Disc } from '../src/game/core.ts';
import { Playback, type DiscPose } from '../src/game/playback.ts';

const board: Disc[] = [{ id: 1, owner: 1, x: 0.02, z: -0.05 }, { id: 2, owner: 1, x: -0.06, z: 0.1 }, { id: 3, owner: 0, x: 0.15, z: 0.03 }];
const zero = (): DiscPose => ({ x: 0, y: 0, z: 0, spin: 0, sx: 0, sz: 0 });

/** The shot is worked out once at a fixed step; drawing only reads it. So 24, 30, 60, 144 and uneven pictures a second must all show the same thing. */
test('the frame rate changes neither where a disc is seen nor where it ends', () => {
  for (let i = 0; i < 25; i++) {
    const sim = simulate(board, 0, { place: Math.sin(i * 7.1) * 0.6, aim: Math.sin(i * 3.3) * 0.35, power: 0.3 + 0.7 * ((i * 0.37) % 1) }, 9), ids = [9, 1, 2, 3];
    const fresh = new Playback(sim, ids), want = zero(), got = zero();
    for (const fps of [24, 30, 60, 144, 0]) {
      const pb = new Playback(sim, ids); let t = 0, n = 0;
      while (t < sim.duration + 0.1) {
        t += fps ? 1 / fps : 0.004 + 0.09 * Math.abs(Math.sin(n++ * 1.7));
        for (const id of ids) { pb.pose(id, t, got); fresh.pose(id, t, want); expect(got).toEqual(want); }
      }
      for (const d of sim.rest) { pb.pose(d.id, t, got); expect(Math.hypot(got.x - d.x, got.z - d.z)).toBeLessThan(1e-4); }
    }
  }
});

test('the value changes exactly where the edge of the disc meets a line, all the way round', () => {
  const e = 1e-7;
  for (let k = 0; k < 720; k++) {
    const a = (k * Math.PI) / 360, at = (r: number) => discValue({ x: r * Math.sin(a), z: r * Math.cos(a) });
    for (const [line, inside, outside] of [[BOARD.line15R, 15, 10], [BOARD.line10R, 10, 5], [BOARD.outerLineR, 5, 0]] as const) {
      expect(at(line - DISC.r - e)).toBe(inside); expect(at(line - DISC.r + e)).toBe(outside);
    }
  }
});
