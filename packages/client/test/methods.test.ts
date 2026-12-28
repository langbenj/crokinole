import { describe, expect, test } from 'vitest';
import { HoldMethod, LockMethod, METHOD, MeterMethod, makeMethod, turnBy } from '../src/game/methods.ts';

const DEG = Math.PI / 180;
describe('pointing', () => {
  test('the line runs from the disc through the cursor, near or far, from any place', () => {
    for (const id of ['lock', 'point', 'meter'] as const) { const m = makeMethod(id); m.begin(0, 0); m.point({ u: 0, v: -0.3 }, 10); expect(m.aim).toBeCloseTo(0, 9); m.point({ u: 0.1, v: -0.1 }, 20); expect(m.aim).toBeCloseTo(45 * DEG, 9); m.point({ u: 1, v: -1 }, 30); expect(m.aim).toBeCloseTo(45 * DEG, 9);
      m.begin(0.5, 0); m.point({ u: -Math.sin(0.5) * 0.3, v: -Math.cos(0.5) * 0.3 }, 5); expect(m.aim).toBeCloseTo(0, 9); }
  });
  test('on top of the disc the last line stands; behind it the line stops at its end', () => { const m = new HoldMethod(); m.begin(0, 0, 0.2); m.point({ u: 0.01, v: 0.01 }, 5); expect(m.aim).toBe(0.2); m.point({ u: 0.1, v: 0.1 }, 6); expect(m.aim).toBeCloseTo(80 * DEG, 6); });
  test('the jerk of the finger does not move the line, a real move does', () => {
    const m = new HoldMethod(); m.begin(0, 0); for (let t = 0; t < 300; t += 8) m.point({ u: 0, v: -0.3 }, t); m.point({ u: 0.003, v: -0.3 }, 302); m.press(304); expect(m.aim).toBeCloseTo(0, 9);
    m.begin(0, 0); for (let t = 0; t <= 100; t += 8) m.point({ u: t * 0.001, v: -0.3 }, t); m.press(101); expect(m.aim).toBeCloseTo(Math.atan2(0.096, 0.3), 6);
  });
  test('bad numbers are ignored', () => { const m = new LockMethod(); m.begin(0, 0); m.point({ u: NaN, v: 1 }, 1); m.nudge(NaN); expect(m.aim).toBe(0); });
});
describe('hold', () => {
  const at = (ms: number) => { const m = new HoldMethod(); m.begin(0, 0); m.press(100); m.point({ u: 9, v: -1 }, 150); return m.release(100 + ms); };
  test('power grows with the time held, slowly at the soft end, waits at full, then sinks', () => {
    expect(at(METHOD.rise * 0.5)!.power).toBeCloseTo(0.5 ** METHOD.bend, 6); expect(at(1400)!.power).toBe(1); expect(at(1900)!.power).toBe(1); expect(at(3000)!.power).toBeLessThan(0.85); expect(at(60_000)!.power).toBe(METHOD.least); let was = 0; for (let t = 0; t <= 1400; t += 20) { const p = HoldMethod.at(t); expect(p).toBeGreaterThanOrEqual(was); was = p; }
  });
  test('the line stands from the press on, and a short tap is no shot', () => { expect(at(500)!.aim).toBe(0); expect(at(60)).toBeNull(); });
  test('taking it back leaves the line and shoots nothing', () => { const m = new HoldMethod(); m.begin(0, 0, 0.3); m.press(50); expect(m.undo()).toBe(true); expect(m.release(800)).toBeNull(); expect(m.active).toBe(true); expect(m.aim).toBe(0.3); });
});
describe('lock', () => {
  const load = (px: number) => { const m = new LockMethod(); m.begin(0, 0, 0.1); m.press(10, 400, 300); for (let i = 1; i <= 20; i++) m.slide(400 + (px * i) / 20, 10 + i * 16); return m; };
  test('the first click fixes the line, travel toward the player is power, sideways is nothing, the second click shoots', () => { const m = load(154); m.point({ u: 5, v: -1 }, 340); expect(m.aim).toBe(0.1); const p = m.power()!; expect(p).toBeCloseTo((146 / 292) ** METHOD.curve, 3); for (let t = 340; t < 500; t += 16) m.slide(554, t); const s = m.press(505, 554)!; expect(s.aim).toBe(0.1); expect(s.power).toBeCloseTo(p, 6); });
  test('forward again is less, all the way back is no shot', () => { const m = load(200), p = m.power()!; m.slide(480, 400); expect(m.power()!).toBeLessThan(p); m.slide(398, 420); expect(m.power()).toBeNull(); expect(m.press(600, 398)).toBeNull(); expect(m.active).toBe(true); });
  test('the soft end is fine: from 25 to 45 percent takes at least a sixth of the way', () => { const px = (p: number) => 8 + 292 * p ** (1 / METHOD.curve); expect(px(0.45) - px(0.25)).toBeGreaterThan(45); });
  test('the shake of the click changes nothing', () => { const m = load(150); for (let t = 340; t < 500; t += 16) m.slide(550, t); const p = m.power()!; m.slide(554, 503); expect(m.press(506, 554)!.power).toBeCloseTo(p, 6); });
  test('travel: long in a normal window, never more than there is room for, never cramped', () => { expect(LockMethod.travel(1080, 900)).toBeGreaterThanOrEqual(220); expect(LockMethod.travel(1080, 200)).toBe(200); expect(LockMethod.travel(400, 30)).toBeGreaterThanOrEqual(150); expect(LockMethod.travel(1080, 900, 2)).toBeLessThan(200); });
});
test('meter: up and down once in 1.8 s, the second click stops it, a double click does not', () => { expect(MeterMethod.at(900)).toBe(1); expect(MeterMethod.at(0)).toBe(0); expect(MeterMethod.at(450)).toBeCloseTo(MeterMethod.at(1350), 9); const m = new MeterMethod(); m.begin(0, 0); expect(m.press(10)).toBeNull(); expect(m.press(60)).toBeNull(); expect(m.press(910)!.power).toBe(1); });
test('a finger turns the line finely when it is slow', () => { expect(turnBy(10, 200)).toBeCloseTo(0.009, 6); expect(turnBy(10, 8)).toBeGreaterThan(0.035); expect(turnBy(-10, 8)).toBeLessThan(0); });
