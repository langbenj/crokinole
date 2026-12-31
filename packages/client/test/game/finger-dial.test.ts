import { describe, expect, it } from 'vitest';
import { FINGER, curve, fingerDial } from '../../src/game/meter.ts';
describe('the meter round a finger', () => {
  for (const [w, h] of [[475, 605], [932, 560], [390, 844], [844, 390]] as const) for (const [fx, fy] of [[0.5, 0.75], [0.5, 1], [0.04, 0.8], [0.96, 0.8], [0.5, 0.45], [0.3, 0.97]] as const) it(`${w} by ${h}, finger at ${fx}, ${fy}`, () => {
    const d = fingerDial(w * fx, h * fy, w, h); expect(d.r).toBeGreaterThanOrEqual(FINGER.least); expect(Math.abs(d.to - d.from)).toBeGreaterThan(1.7);
    for (let u = 0; u <= 1; u += 0.1) { const a = d.from + (d.to - d.from) * u, x = d.x + Math.cos(a) * d.r, y = d.y + Math.sin(a) * d.r; expect(x, `${u}`).toBeGreaterThan(8); expect(x).toBeLessThan(w - 8); expect(y).toBeLessThan(h - 8); expect(y).toBeGreaterThan(8); }
    expect(curve(d, 1)).toMatch(/^M/); expect(d.tx).toBeGreaterThanOrEqual(22); expect(d.tx).toBeLessThanOrEqual(w - 22);
  });
  it('is on the left for a right hand, and on the right where the left has no room', () => { expect(fingerDial(240, 450, 475, 605).tx).toBeLessThan(240); expect(fingerDial(60, 450, 475, 605).tx).toBeGreaterThan(60); expect(fingerDial(240, 450, 475, 605, true).tx).toBeGreaterThan(240); });
});
