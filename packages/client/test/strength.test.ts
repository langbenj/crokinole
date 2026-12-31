import { describe, expect, test } from 'vitest';
import { FlickAim, pullFor, strength } from '../src/game/aim.ts';
import { powerToSpeed, simulate } from '../src/game/core.ts';
const sinks = (pull: number) => simulate([], 0, { place: 0, aim: 0, power: strength(pull) }, 1).sunk.length > 0;
describe('how hard a pull shoots', () => {
  test('always harder with more pull, from nothing to a hard shot, and there and back', () => { let was = -1; for (let p = 0; p <= 1.0001; p += 0.02) { const s = strength(p); expect(s).toBeGreaterThan(was); was = s; expect(pullFor(s)).toBeCloseTo(Math.min(1, p), 4); } expect(strength(0)).toBeLessThan(0.1); expect(powerToSpeed(strength(1))).toBeGreaterThan(3); });
  test('the middle hole wants about two thirds of the pull, and half of it does not throw the disc off', () => { const l = Array.from({ length: 101 }, (_, i) => i / 100).filter(sinks); expect(l[0]!).toBeGreaterThan(0.55); expect(l[l.length - 1]!).toBeLessThan(0.9); expect(l.length).toBeGreaterThan(5); expect(powerToSpeed(strength(0.5))).toBeLessThan(1.02); });
  test('an ordinary flick forward is a playable shot, a wild one a hard one', () => { expect(strength(FlickAim.power(1000))).toBeCloseTo(0.37, 1); expect(FlickAim.power(4000)).toBeCloseTo(1, 1); });
});
