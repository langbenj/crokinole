import { describe, expect, test } from 'vitest';
import { EDGE, PACE, View, type Play } from '../src/game/view.ts';
import { BOARD } from '../src/game/core.ts';
import { UPRIGHT } from '../src/game/lean.ts';

const REST: Play = { mine: false, id: 1, running: false, spent: false, power: false, loading: false, remark: false };
/** A match of parts: what holds for how many seconds. Reads the camera after every picture. */
function film(w: number, h: number, fps: number, parts: Array<[number, Partial<Play>]>, o: { reduced?: boolean; hurry?: number } = {}) {
  const v = new View(); v.resize(w, h); v.reduced = !!o.reduced; v.kind = 'home'; for (let i = 0; i < 2 * fps; i++) v.update(1 / fps, UPRIGHT); v.kind = 'match';
  const out: Array<{ t: number; c: number[]; station: string; play: Play }> = []; let t = 0, n = 0;
  for (const [s, p] of parts) { v.play = { ...REST, ...p }; v.closeTo = v.play.mine ? 1 : 0; for (const end = n + Math.round(s * fps); n < end; n++) { if (o.hurry !== undefined && Math.abs(t - o.hurry) < 0.5 / fps) v.hurry(); v.update(1 / fps, UPRIGHT); t += 1 / fps; out.push({ t, c: [v.cam.position.x, v.cam.position.y, v.cam.position.z, v.cam.rotation.x, v.cam.rotation.y, v.cam.fov / 57.3], station: v.station, play: v.play }); } }
  return { v, out, at: (s: number) => out[Math.min(out.length - 1, Math.round(s * fps) - 1)]!.c };
}
const step = (a: number[], b: number[]) => Math.max(...a.map((x, i) => Math.abs(x - b[i]!)));
function board(v: View, w: number, h: number) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [r, y] of EDGE) for (let i = 0; i < 180; i++) { const q = v.project(r * Math.sin(i * Math.PI / 90), y, r * Math.cos(i * Math.PI / 90)); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  return { share: (x1 - x0) / w, inside: x0 >= 0 && y0 >= 0 && x1 <= w && y1 <= h, middle: (x0 + x1) / 2 / w };
}
/** My shot runs, his turn: looks, aims, draws back at 2.9 s, shoots; then mine. */
const TURN: Array<[number, Partial<Play>]> = [[3, { mine: true, id: 1 }], [1.6, { mine: true, id: 1, loading: true }], [1.4, { mine: true, id: 1, running: true }], [2.9, { id: 2 }], [0.7, { id: 2, power: true }], [1.5, { id: 2, running: true }], [0.62, { id: 2, spent: true }], [3, { mine: true, id: 3 }]];

describe('the board while he plays', () => {
  for (const [w, h, lo, hi] of [[960, 540, 0.46, 0.7], [1920, 1080, 0.46, 0.7], [1024, 768, 0.55, 0.76], [800, 800, 0.55, 0.8], [768, 1024, 0.55, 0.8], [2560, 1080, 0.34, 0.6]] as const) test(`${w} x ${h}`, () => {
    const { v } = film(w, h, 30, [[2, { mine: true }], [5, { id: 2 }]]), b = board(v, w, h); expect(v.station).toBe('play'); expect(b.inside).toBe(true); expect(b.share).toBeGreaterThan(lo); expect(b.share).toBeLessThan(hi); expect(b.middle).toBeCloseTo(0.5, 6);
    const eyes = v.project(0, 0.49, -0.55); expect(eyes.y).toBeGreaterThan(0); // his eyes, measured in a picture
    if (process.env.SHOW) console.log(`${w}x${h}: board ${(b.share * 100).toFixed(1)}% of the width`);
  });
});

describe('when the eyes move', () => {
  test('not from the moment I give power, or he does his last half second, until the discs have rested', () => {
    for (const [w, h] of [[960, 540], [390, 760]] as const) for (const fps of [30, 60, 144]) {
      const { out } = film(w, h, fps, TURN); let moved = 0; for (let i = 1; i < out.length; i++) { const { t, play } = out[i]!, d = step(out[i]!.c, out[i - 1]!.c); if (play.loading || play.running || (play.power && t > 8.9 + PACE.power + 1 / fps) || (play.spent && t < 11.1 + PACE.hold)) expect(d, `${fps} at ${t}`).toBeLessThan(1e-9); moved = Math.max(moved, d * fps); }
      expect(moved).toBeGreaterThan(0.1); expect(moved).toBeLessThan(3);
    }
  });
  test('there before he draws back, at his quickest', () => { const { out } = film(960, 540, 60, TURN); const a = out.find((x) => x.t > 8.9)!, b = out.find((x) => x.t > 9.5)!; expect(step(a.c, b.c)).toBeLessThan(1e-9); expect(a.station).toBe('play'); });
  test('the same at 30, 60 and 144 pictures a second', () => { const [a, b, c] = [30, 60, 144].map((f) => film(960, 540, f, TURN)); for (let t = 0.5; t < 14.5; t += 0.5) { expect(step(a!.at(t), b!.at(t)), `at ${t}`).toBeLessThan(0.02); expect(step(b!.at(t), c!.at(t)), `at ${t}`).toBeLessThan(0.02); } });
  test('a turn cut short at any moment never makes them jump, or go past the end', () => {
    const most = (parts: Array<[number, Partial<Play>]>) => { const { out } = film(960, 540, 120, parts); let d = 0, a = 0; for (let i = 2; i < out.length; i++) { const u = step(out[i]!.c, out[i - 1]!.c); d = Math.max(d, u); a = Math.max(a, Math.abs(u - step(out[i - 1]!.c, out[i - 2]!.c))); } return [d * 120, a * 120] as const; };
    for (let cut = 0.1; cut < 3; cut += 0.13) { const [v, kink] = most([[3, { mine: true }], [cut, { id: 2 }], [3, { mine: true, id: 3 }]]); expect(v, `cut at ${cut}`).toBeLessThan(4); expect(kink, `cut at ${cut}`).toBeLessThan(0.35); }
    for (let cut = 0.1; cut < 3; cut += 0.13) { const [v] = most([[3, { mine: true }], [cut, { id: 2 }], [0.1, { id: 2, power: true }], [2, { id: 2, running: true }]]); expect(v, `shot at ${cut}`).toBeLessThan(8); }
  });
  test('a hand on the disc brings them home at once', () => { const { v, out } = film(960, 540, 60, [[3, { id: 1 }], [1, { mine: true, id: 2 }]], { hurry: 3.1 }), end = out[out.length - 1]!.c; expect(v.station).toBe('seat'); expect(step(out.find((x) => x.t > 3.1 + PACE.hurry + 0.05)!.c, end)).toBeLessThan(1e-9); });
  test('from my shot straight up to him: never further off than where he is watched from, and he never shrinks on the way', () => {
    for (const [w, h] of [[960, 540], [1920, 1080], [1024, 768], [390, 760]] as const) {
      const v = new View(); v.resize(w, h); v.closeTo = 1; v.play = { ...REST, mine: true }; for (let i = 0; i < 180; i++) v.update(1 / 60, UPRIGHT); v.hurry(); for (let i = 0; i < 60; i++) v.update(1 / 60, UPRIGHT);
      const size = () => Math.abs(v.project(0, 0.49, -0.55).y - v.project(0, 0.12, -0.55).y), seen: number[] = [], back: number[] = []; const seat = size(); v.closeTo = 0; v.play = { ...REST, id: 2 }; for (let i = 0; i < 300; i++) { v.update(1 / 60, UPRIGHT); seen.push(size()); back.push(v.cam.position.z); }
      const end = seen[seen.length - 1]!; expect(Math.min(...seen), `${w}x${h}`).toBeGreaterThan(Math.min(seat, end) * 0.97); expect(Math.max(...back)).toBeLessThan(back[back.length - 1]! + 1e-6); expect(Math.abs(seen[90]! - end)).toBeLessThan(0.5); // there after a second and a half, and it stays
    }
  });
  test('no glance and no slide for somebody who wants no movement', () => { const { out } = film(960, 540, 60, TURN, { reduced: true }); expect(out.some((x) => x.station === 'look')).toBe(false); let moves = 0; for (let i = 150; i < out.length; i++) if (step(out[i]!.c, out[i - 1]!.c) > 1e-6) moves++; expect(moves).toBeLessThanOrEqual(2); });
  test('an upright phone ends just above his head, whoever it is, and stays where it is for the count', () => {
    for (const [w, h] of [[390, 760], [430, 932], [360, 640]] as const) for (const crown of [0.49, 0.6]) {
      const v = new View(); v.resize(w, h); v.tall = crown; v.play = { ...REST, id: 2 }; for (let i = 0; i < 240; i++) v.update(1 / 60, UPRIGHT); const top = v.project(0, crown, -0.7).y, b = board(v, w, h); expect(top).toBeGreaterThan(78); expect(top).toBeLessThan(96); /* under the buttons */
      const R = BOARD.surfaceR, x = Array.from({ length: 63 }, (_, i) => v.project(Math.sin(i / 10) * R, 0, Math.cos(i / 10) * R)); /* the round board is whole but for a sliver outside its outer line, which is all there; the rim may reach past the sides */ for (const q of x) { expect(q.x).toBeGreaterThan(-w * 0.07); expect(q.x).toBeLessThan(w * 1.07); expect(q.y).toBeLessThan(h - 100); }
      const wide = v.project(0.24, 0.3, -0.7).x - v.project(-0.24, 0.3, -0.7).x; expect(wide, 'his shoulders').toBeGreaterThan(w * 0.5); void b; for (const s of [-1, 1]) { const q = v.project(s * BOARD.outerLineR, 0, 0); expect(q.x).toBeGreaterThan(0); expect(q.x).toBeLessThan(w); }
      const at = [...v.cam.position.toArray(), v.cam.rotation.x]; v.play = { ...REST, id: null }; v.covered = { left: 0, bottom: h * 0.4 }; for (let i = 0; i < 120; i++) v.update(1 / 60, UPRIGHT); expect(step(at, [...v.cam.position.toArray(), v.cam.rotation.x])).toBeLessThan(1e-9); expect(v.upright).toBe(true);
    }
  });
  test('on an upright phone he, the room and the board are one view', () => { const { out } = film(390, 760, 60, [[3, { mine: true }], [6, { id: 2 }]]); const a = out.find((x) => x.t > 4.4)!, b = out[out.length - 1]!; expect(step(a.c, b.c)).toBeLessThan(1e-9); });
});
