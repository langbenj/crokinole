import { describe, expect, it } from 'vitest';
import { FINGER, curve, fingerDial } from '../../src/game/meter.ts';
describe('the meter round a finger', () => {
  for (const [w, h] of [[475, 605], [932, 560], [390, 844], [844, 390]] as const) for (const [fx, fy] of [[0.5, 0.75], [0.5, 1], [0.04, 0.8], [0.96, 0.8], [0.5, 0.45], [0.3, 0.97]] as const) it(`${w} by ${h}, finger at ${fx}, ${fy}`, () => {
    const d = fingerDial(w * fx, h * fy, w, h); expect(d.r).toBeGreaterThanOrEqual(FINGER.tight); expect(Math.abs(d.to - d.from)).toBeGreaterThan(1.7);
    for (let u = 0; u <= 1; u += 0.1) { const a = d.from + (d.to - d.from) * u, x = d.x + Math.cos(a) * d.r, y = d.y + Math.sin(a) * d.r; expect(x, `${u}`).toBeGreaterThan(8); expect(x).toBeLessThan(w - 8); expect(y).toBeLessThan(h - 8); expect(y).toBeGreaterThan(8); }
    expect(curve(d, 1)).toMatch(/^M/); expect(d.tx).toBeGreaterThanOrEqual(22); expect(d.tx).toBeLessThanOrEqual(w - 22);
  });
  it('stays to the left of the finger wherever there is room, at the foot of the screen too', () => { for (const [x, y] of [[237, 405], [237, 603], [90, 350], [430, 420], [200, 560]] as const) { const d = fingerDial(x, y, 475, 605); for (let u = 0; u <= 1; u += 0.1) expect(d.x + Math.cos(d.from + (d.to - d.from) * u) * d.r, `${x} ${y}`).toBeLessThan(x - 20); } });
  it('goes to the right of a finger that is all the way on the left', () => { for (const x of [20, 60, 80]) { const d = fingerDial(x, 420, 475, 605); for (let u = 0; u <= 1; u += 0.1) expect(d.x + Math.cos(d.from + (d.to - d.from) * u) * d.r).toBeGreaterThan(x); expect(d.tx).toBeGreaterThan(x + 80); } });
  it('is the other way round for a left hand', () => { expect(fingerDial(240, 450, 475, 605, true).tx).toBeGreaterThan(240); expect(fingerDial(440, 450, 475, 605, true).tx).toBeLessThan(440); });
});
