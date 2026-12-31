import { describe, expect, it } from 'vitest';
import { THUMB, thumbDial, thumbSpot } from '../../src/game/thumb.ts';
describe('the Shoot button', () => {
  for (const [w, h] of [[475, 605], [932, 560], [390, 844], [844, 390], [360, 640], [667, 375], [820, 1180]] as const) for (const left of [false, true]) it(`${w} by ${h}${left ? ', left hand' : ''}: large, in its corner, with the whole curve on the screen`, () => {
    const b = thumbSpot(w, h, { l: 0, r: 0, b: 0 }, left), d = thumbDial(b, left); expect(b.r * 2).toBeGreaterThanOrEqual(84); expect(b.y + b.r).toBeLessThan(h - 6); expect(left ? b.x < w / 2 : b.x > w / 2).toBe(true); expect(b.y).toBeGreaterThan(h * 0.6);
    for (let u = 0; u <= 1; u += 0.05) { const a = d.from + (d.to - d.from) * u, x = d.x + Math.cos(a) * d.r; expect(x).toBeGreaterThan(8); expect(x).toBeLessThan(w - 8); }
    expect(d.r - b.r).toBeCloseTo(THUMB.out, 6); expect(Math.sin((d.from + d.to) / 2)).toBeLessThan(-0.6); expect(left ? d.tx > b.x : d.tx < b.x).toBe(true);
  });
});
