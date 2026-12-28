import { describe, expect, it } from 'vitest';
import { planWalk, seeded, turnTo, wander, type Place } from '../../src/rooms/life.ts';

const from: Place = { x: -2.4, z: 0.1, yaw: Math.PI };
const walks = [
  planWalk({ from, via: [[-1.5, -1.4], [1.5, -1.4]], to: { x: 2.4, z: 0.1, yaw: 0 }, speed: 1.1 }),
  planWalk({ from, to: { x: -2.1, z: -0.2 }, speed: 0.6 }),
  planWalk({ from, to: { ...from, yaw: 0.4 } }), // on the spot
];
describe('planWalk', () => {
  it('never moves a foot that is on the floor', () => {
    for (const w of walks) for (let t = 0; t < w.duration; t += 1 / 60) {
      const a = w.at(t), b = w.at(t + 1 / 60);
      a.feet.forEach((f, i) => { const g = b.feet[i]!; if (f.up === 0 && g.up === 0) expect(Math.hypot(f.x - g.x, f.z - g.z)).toBeLessThan(1e-6); });
    }
  });
  it('always has a foot on the floor, near the body, and no jumps', () => {
    for (const w of walks) for (let t = 0; t < w.duration; t += 1 / 60) {
      const a = w.at(t), b = w.at(t + 1 / 60);
      expect(Math.min(a.feet[0].up, a.feet[1].up)).toBe(0);
      for (const [f, g] of [[a.feet[0], b.feet[0]], [a.feet[1], b.feet[1]]] as const) { expect(Math.hypot(f.x - a.x, f.z - a.z)).toBeLessThan(0.62); expect(Math.hypot(f.x - g.x, f.z - g.z)).toBeLessThan(0.09); expect(Math.abs(turnTo(f.yaw, g.yaw))).toBeLessThan(0.35); }
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.025); expect(Math.abs(turnTo(a.yaw, b.yaw))).toBeLessThan(0.2);
    }
  });
  it('ends where it was sent, both feet down and side by side', () => {
    for (const w of walks) { const e = w.at(w.duration + 1); expect(e.x).toBeCloseTo(w.to.x, 3); expect(e.z).toBeCloseTo(w.to.z, 3); expect(turnTo(e.yaw, w.to.yaw)).toBeCloseTo(0, 3); for (const f of e.feet) { expect(f.up).toBe(0); expect(Math.hypot(f.x - e.x, f.z - e.z)).toBeCloseTo(0.092, 2); } }
  });
});
it('chance is repeatable and stays in range', () => {
  const a = seeded(5), b = seeded(5); for (let i = 0; i < 200; i++) { const v = a(); expect(v).toBe(b()); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  for (let t = 0; t < 60; t += 0.1) expect(Math.abs(wander(t, 3))).toBeLessThanOrEqual(1);
});
