import { describe, expect, test } from 'vitest';
import { FEEL, PullAim, SwipeAim } from '../src/game/aim.ts';
import { Lean, stretch, unstretch } from '../src/game/lean.ts';
import { HEAD_REST, LEAN, clampPose, headTransform, seatEffort } from '../src/game/core.ts';

const pull = (pts: Array<[number, number, number]>, place = 0, touch = false) => { const a = new PullAim(); a.begin(place, touch, 160, 0); for (const [u, v, t] of pts) a.move({ u, v }, t); return a; };
const line = (u: number, v: number, n = 20, dt = 8): Array<[number, number, number]> => Array.from({ length: n }, (_, i) => [(u * (i + 1)) / n, (v * (i + 1)) / n, (i + 1) * dt]);

describe('pull back and let go', () => {
  test('straight back is straight on, at any place', () => { for (const p of [-0.7, 0, 0.4]) { const a = pull([...line(100 * Math.sin(p), 100 * Math.cos(p)), [100 * Math.sin(p), 100 * Math.cos(p), 300]], p); expect(Math.abs(a.release(360)!.aim)).toBeLessThan(0.004); } });
  test('goes opposite the pull', () => { const s = pull([...line(40, 90), [40, 90, 400]]).release(450)!; expect(s.aim).toBeCloseTo(-Math.atan2(40, 90), 1); expect(pull([...line(-40, 90), [-40, 90, 400]]).release(450)!.aim).toBeGreaterThan(0.35); });
  test('back on the disc, or cancelled: no shot', () => { expect(pull([...line(0, 90), [0, 5, 300], [0, 5, 380]]).release(400)).toBeNull(); const a = pull(line(0, 90)); a.cancel(); expect(a.release(200)).toBeNull(); });
  test('the jerk of letting go is ignored', () => { const a = pull([...line(0, 100), [0, 100, 400]]), was = a.aim; a.move({ u: 14, v: 88 }, 420); a.move({ u: 22, v: 80 }, 432); expect(Math.abs(a.aim - was)).toBeGreaterThan(0.01); const s = a.release(436)!; expect(s.aim).toBeCloseTo(was, 6); expect(s.power).toBeGreaterThan(0.56); });
  test('slow movement aims finer than fast, and never strays far from the pull', () => {
    const a = pull([...line(0, 120), [0, 120, 400]]); let t = 400; const x = a.aim; for (let i = 1; i <= 20; i++) a.move({ u: i, v: 120 }, (t += 50)); const slow = Math.abs(a.aim - x) / 20, raw = Math.atan(20 / 120) / 20;
    console.log(`at a 120 px pull: slow ${((slow * 180) / Math.PI).toFixed(3)} deg/px, unscaled ${((raw * 180) / Math.PI).toFixed(3)}`); expect(slow).toBeLessThan(raw * 0.4);
    for (let i = 0; i < 40; i++) a.move({ u: 20 + 60 * Math.sin(i * 0.5), v: 120 }, (t += 8)); expect(Math.abs(a.aim + Math.atan2(20 + 60 * Math.sin(39 * 0.5), 120))).toBeLessThan(0.13);
  });
  test('a still hand gives a still aim', () => { const a = pull([...line(0, 110), [0, 110, 400]]); let t = 400, lo = 9, hi = -9; for (let i = 0; i < 200; i++) { a.move({ u: ((i * 7919) % 3) - 1, v: 110 + (((i * 104729) % 3) - 1) }, (t += 8)); if (i > 20) { lo = Math.min(lo, a.aim); hi = Math.max(hi, a.aim); } } console.log(`1 px shake becomes ${(((hi - lo) * 180) / Math.PI).toFixed(3)} deg peak to peak`); expect(hi - lo).toBeLessThan(0.012); });
  test('a fast move is not held back', () => { const a = pull([]); let worst = 0; for (let i = 1; i <= 25; i++) { a.move({ u: 0, v: i * 6 }, i * 8); const want = (i * 6 - FEEL.deadMouse) / (160 - FEEL.deadMouse); if (i > 4) worst = Math.max(worst, want - (a.power ?? 0)); } console.log(`lag of the filter at 750 px/s: ${((worst * (160 - 12)) / 0.75).toFixed(1)} ms`); expect((worst * 148) / 0.75).toBeLessThan(8); });
  test('fine aim by notches', () => { const a = pull([...line(0, 90), [0, 90, 400]]), x = a.aim; a.nudge(FEEL.notch); a.nudge(FEEL.notch); expect(a.release(500)!.aim - x).toBeCloseTo((0.2 * Math.PI) / 180, 6); });
  test('nonsense input is harmless', () => { const a = pull([[NaN, 5, 5], [Infinity, 3, 6], [50, 90, 7], [50, 90, 3], [1e9, -1e9, 8]]); const s = a.release(-5); if (s) { expect(Number.isFinite(s.aim)).toBe(true); expect(s.power).toBeLessThanOrEqual(1); } });
});
test('real flick: speed is power, line is direction', () => {
  const go = (v: number, slant: number) => { const a = new SwipeAim(); a.begin(0, { u: slant * 0.05, v: 0.05 }, 0, 0); let s = null; for (let t = 8; t < 900 && !s; t += 8) { const d = 0.05 - (v * t) / 1000; s = a.move({ u: slant * d, v: d }, t, 1000); } return s!; };
  expect(go(0.4, 0).power).toBeLessThan(go(1.2, 0).power); expect(Math.abs(go(1, 0).aim)).toBeLessThan(0.01); expect(go(1, 0.3).aim).toBeCloseTo(-Math.atan(0.3), 1);
});

describe('the seated head', () => {
  test('stretch and unstretch agree', () => { for (let y = -1; y <= 1; y += 0.05) expect(stretch(unstretch(y))).toBeCloseTo(y, 9); });
  test('200 000 hostile pushes never beat the limits', () => {
    const l = new Lean(); let seed = 1; const r = () => ((seed = (seed * 48271) % 2147483647) / 2147483647); const odd = [NaN, Infinity, -Infinity, 1e300, -1e300, 0]; let top = 0;
    for (let i = 0; i < 200000; i++) {
      const v = () => (r() < 0.05 ? odd[Math.floor(r() * 6)]! : (r() - 0.5) * (r() < 0.1 ? 1000 : 0.4)); const k = r();
      if (k < 0.6) l.add({ side: v(), forward: v(), rise: v(), yaw: v() }); else if (k < 0.7) l.hold(r() < 0.5); else if (k < 0.72) l.set({ side: v(), forward: v(), rise: v(), yaw: v() }); else if (k < 0.73) l.recentre();
      const p = l.update(r() < 0.03 ? odd[Math.floor(r() * 6)]! : r() * (r() < 0.05 ? 5 : 0.03)), h = headTransform(clampPose(p));
      top = Math.max(top, seatEffort(p), Math.hypot(p.side, p.forward, p.rise, p.yaw));
      if (!(Math.abs(h.x) <= LEAN.side && h.y >= HEAD_REST.y && h.y <= HEAD_REST.y + LEAN.rise && h.z <= HEAD_REST.z && h.z >= HEAD_REST.z - LEAN.forward && Math.abs(h.yaw) <= LEAN.yaw)) throw new Error(`out at ${i}: ${JSON.stringify(p)}`);
    }
    expect(top).toBeLessThanOrEqual(1 + 1e-9); expect(top).toBeGreaterThan(0.999);
  });
});
