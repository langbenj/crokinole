import { describe, expect, it } from 'vitest';
import { BOARD, placePosition } from '@crok/shared';
import { shotDir } from '../../src/game/aim.ts';
import { lineLength } from '../../src/game/guides.ts';

describe('the aiming line', () => {
  it('never goes inside the first circle, from any place in any direction', () => {
    for (const seat of [0, 1] as const) for (let place = -0.78; place <= 0.78; place += 0.06) for (let aim = -1.4; aim <= 1.4; aim += 0.02) {
      const p = placePosition(seat, place), d = shotDir(seat, place, aim), len = lineLength(p, d);
      for (let k = 0; k <= 1; k += 0.05) expect(Math.hypot(p.x + d.x * len * k, p.z + d.z * len * k)).toBeGreaterThan(BOARD.line10R - 1e-6);
    }
  });
  it('reaches the ring when aimed at the hole', () => {
    const p = placePosition(0, 0), r = Math.hypot(p.x, p.z); expect(lineLength(p, { x: -p.x / r, z: -p.z / r })).toBeCloseTo(r - BOARD.line10R, 6);
  });
});
