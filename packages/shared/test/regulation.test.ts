import { expect, test } from 'vitest';
import { BOARD, DISC, PEGS, PLACE_MAX, QUADRANT_HALF, placePosition, seatDir } from '../src/index.ts';

const inch = 0.0254;
test('regulation sizes', () => {
  expect(2 * BOARD.surfaceR).toBeCloseTo(26 * inch, 9);
  expect(BOARD.line15R).toBeCloseTo(4 * inch, 9);
  expect(BOARD.line10R).toBeCloseTo(8 * inch, 9);
  expect(BOARD.outerLineR).toBeCloseTo(12 * inch, 9);
  expect(2 * BOARD.holeR).toBeCloseTo(1.375 * inch, 9);
  expect(2 * DISC.r).toBeCloseTo(0.032, 9);
  expect(DISC.h).toBeCloseTo(0.01, 9);
  expect(BOARD.holeR - DISC.r).toBeCloseTo(0.00146, 4);
});
test('eight pegs on the 15 line, 22.5 degrees either side of each centre line', () => {
  expect(PEGS).toHaveLength(8);
  expect(BOARD.pegCount).toBe(8);
  for (const p of PEGS) expect(Math.hypot(p.x, p.z)).toBeCloseTo(4 * inch, 12);
  const angles = PEGS.map((p) => (Math.atan2(p.x, p.z) * 180) / Math.PI);
  for (const seat of [0, 1] as const) {
    const s = seatDir(seat), centre = (Math.atan2(s.x, s.z) * 180) / Math.PI;
    const off = angles.map((a) => ((((a - centre) % 360) + 540) % 360) - 180);
    expect(off.filter((o) => Math.abs(o - 22.5) < 1e-9)).toHaveLength(1);
    expect(off.filter((o) => Math.abs(o + 22.5) < 1e-9)).toHaveLength(1);
    expect(off.every((o) => Math.abs(o) > 22.4)).toBe(true);
  }
  angles.sort((a, b) => a - b).forEach((a, i) => expect(a).toBeCloseTo(-157.5 + 45 * i, 9));
});
test('dividing lines at 45 degrees; each player centred on a quadrant; seats exactly opposite', () => {
  expect((QUADRANT_HALF * 180) / Math.PI).toBeCloseTo(45, 12);
  const a = seatDir(0), b = seatDir(1);
  expect(a.x + b.x).toBe(0); expect(a.z + b.z).toBe(0);
  for (const seat of [0, 1] as const) {
    const s = seatDir(seat), p = placePosition(seat, 0);
    expect(p.x).toBeCloseTo(s.x * 12 * inch, 12); expect(p.z).toBeCloseTo(s.z * 12 * inch, 12);
    for (const side of [-1, 1]) {
      // Distance of the outermost placed disc from the dividing line: touching it, not over it.
      const q = placePosition(seat, side * PLACE_MAX), gap = Math.abs(Math.abs(q.z) - Math.abs(q.x)) / Math.SQRT2;
      expect(gap).toBeGreaterThanOrEqual(DISC.r); expect(gap).toBeLessThan(DISC.r + 2e-6);
    }
  }
});
