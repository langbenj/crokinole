import { describe, expect, test } from 'vitest';
import { applyShot, newGame, resolveShot, simulate, speedToPower } from '../src/index.ts';

const run = (speed: number, wax?: true) => { const s = simulate([], 0, { place: 0.3, aim: 0.5, power: speedToPower(speed), ...(wax ? { wax } : {}) }, 1).trajectory.discs[1]!, n = s.length; return Math.hypot(s[n - 3]! - s[0]!, s[n - 2]! - s[1]!); };
describe('gliding powder', () => {
  test('the same flick carries a powdered disc about 45 % further', () => { for (const v of [0.6, 0.8, 0.95]) { const k = run(v, true) / run(v); expect(k).toBeGreaterThan(1.4); expect(k).toBeLessThan(1.5); } });
  test('the powder is part of the shot, and only when it was used', () => {
    expect(resolveShot([], 0, { place: 0, aim: 0, power: 0.4 })).toEqual({ place: 0, aim: 0, power: 0.4 }); expect(resolveShot([], 0, { place: 0, aim: 0, power: 0.4, wax: true }).wax).toBe(true);
    const g = newGame(0), a = applyShot(g, { place: 0, aim: 0.3, power: 0.3 }), b = applyShot(g, { place: 0, aim: 0.3, power: 0.3, wax: true }); expect(b.sim.duration).toBeGreaterThan(a.sim.duration);
  });
  test('discs that are hit keep the grip they had', () => {
    const still = [{ id: 1, owner: 1 as const, x: 0, z: 0.2 }], shot = { place: 0, aim: 0, power: speedToPower(1.2) }, dry = simulate(still, 0, shot, 2), wet = simulate(still, 0, { ...shot, wax: true }, 2);
    const go = (s: typeof dry) => { const d = s.trajectory.discs[1]!; return Math.hypot(d[d.length - 3]!, d[d.length - 2]! - 0.2); }, v = (s: typeof dry) => s.events.find((e) => e.kind === 'disc')!.speed;
    expect(go(wet) / v(wet) ** 2).toBeCloseTo(go(dry) / v(dry) ** 2, 1);
  });
});
