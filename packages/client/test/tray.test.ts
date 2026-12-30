import { afterEach, describe, expect, test, vi } from 'vitest';
import { REACH, SIGNS, TRAY, Tabletop, desk, dish, signPoint, type Desk } from '../src/game/tabletop.ts';
import { Lean } from '../src/game/lean.ts';
import { Peer } from '../src/game/peer.ts';
import { EDGE, View } from '../src/game/view.ts';
afterEach(() => vi.unstubAllGlobals());

/** The picture on my own turn, before the mouse or a finger has moved it, and on his: played through picture by picture, as the game does it. */
function picture(w: number, h: number, mine: boolean) {
  const v = new View(), lean = new Lean(), peer = new Peer(); v.resize(w, h); v.closeTo = mine ? 1 : 0; v.play = { mine, id: 1, running: false, spent: false, power: false, loading: false, remark: false }; peer.begin(); if (mine) { lean.set(peer.pose()); v.look = peer.look(); }
  for (let i = 0; i < 300; i++) { v.closeTo = mine ? 1 : 0; v.update(1 / 30, lean.update(1 / 30)); } return v;
}
type P3 = [number, number, number];
const signCorners = (d: Desk): P3[] => { const s = SIGNS[d.form]; return [-1, 1].flatMap((x) => [signPoint(d.sign, x! * s.w / 2, 0, 0), signPoint(d.sign, x! * s.w / 2, 0), signPoint(d.sign, x! * s.w / 2, s.d)]); };
const trayCorners = (d: Desk): P3[] => { const [a, b] = d.turn ? [TRAY.d, TRAY.w] : [TRAY.w, TRAY.d]; return [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [TRAY.y, TRAY.y + TRAY.h].map((y): P3 => [d.tx + x * a / 2, y, d.tz + z * b / 2]))); };
/** Does the line from the eye through this point meet the board? */
const overBoard = (v: View, [x, y, z]: P3) => { const c = v.cam.position; return EDGE.some(([r, h]) => { const t = (c.y - h) / (c.y - y); return Math.hypot(c.x + (x - c.x) * t, c.z + (z - c.z) * t) < r; }); };
const along = (a: P3, b: P3) => Array.from({ length: 11 }, (_, i): P3 => [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * i / 10) as P3);
/** Height of a capital, CSS pixels, at the end of the plate where it is smallest. */
function capital(v: View, d: Desk) {
  const px = (x: number, u: number) => v.project(...signPoint(d.sign, x, u)); let least = 1e9;
  for (const [x, u, w] of SIGNS[d.form].plates) for (const line of [0.68, -0.68]) for (const s of [-1, 1]) { const a = px(x + s * w / 2, u + line - 0.5), b = px(x + s * w / 2, u + line + 0.5); least = Math.min(least, Math.hypot(a.x - b.x, a.y - b.y)); } return least;
}

const SCREENS = [[390, 760], [390, 664], [360, 640], [475, 605], [360, 740], [412, 915], [430, 932], [844, 390], [932, 430], [667, 375], [768, 1024], [820, 1180], [1024, 768], [960, 540], [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1080]] as const;
describe('the sign with the score and the tray with the discs', () => {
  for (const [w, h] of SCREENS) test(`${w} by ${h}: one place, good from my chair and while he plays`, () => {
    const d = desk(w, h), S = signCorners(d), T = trayCorners(d);
    for (const p of [...S, ...T]) { expect(Math.abs(p[0])).toBeLessThan(REACH + 0.001); expect(p[2]).toBeLessThan(REACH + 0.001); }
    for (const mine of [true, false]) {
      const v = picture(w, h, mine); for (const p of mine ? [...S, ...T] : S) { const q = v.project(...p); expect(q.x).toBeGreaterThan(1); expect(q.x).toBeLessThan(w - 1); expect(q.y).toBeGreaterThan(0); expect(q.y).toBeLessThan(h - 1); }
      expect(capital(v, d), mine ? 'my turn' : 'his').toBeGreaterThan(mine ? 10.4 : w / h > 0.7 && w / h < 0.8 ? 5.3 /* a tablet held upright: small, but it is a large screen */ : 6.4);
      for (const p of [...along(S[2]!, S[5]!), ...along(T[1]!, T[5]!), ...along(T[5]!, T[7]!)]) expect(overBoard(v, p)).toBe(false);
    }
  });
  test('they never lie on each other, nor on the dish', () => {
    for (const [w, h] of SCREENS) {
      const d = desk(w, h), s = signCorners(d), t = trayCorners(d), box = (a: P3[]) => [Math.min(...a.map((p) => p[0])), Math.max(...a.map((p) => p[0])), Math.min(...a.map((p) => p[2])), Math.max(...a.map((p) => p[2]))] as const, a = box(s), b = box(t); expect(a[1] <= b[0] || b[1] <= a[0] || a[3] <= b[2] || b[3] <= a[2], `${w}x${h}`).toBe(true);
      if (w / h < 0.8) { const o = dish(w / h); for (const q of [a, b]) expect(Math.hypot(o.x - Math.min(q[1], Math.max(q[0], o.x)), o.z - Math.min(q[3], Math.max(q[2], o.z)))).toBeGreaterThan(0.027); }
    }
  });
  test('a phone keeps its own strips along the edges free where there is room for it', () => {
    const inset = { l: 47, r: 47, b: 21 }, d = desk(844, 390, inset), v = picture(844, 390, true); for (const p of [...signCorners(d), ...trayCorners(d)]) { const q = v.project(...p); expect(q.x).toBeGreaterThan(22); expect(q.y).toBeLessThan(390 - 10); }
    const u = desk(390, 844, { l: 0, r: 0, b: 34 }), m = picture(390, 844, true); for (const p of [...signCorners(u), ...trayCorners(u)]) expect(m.project(...p).y).toBeLessThan(844 - 16);
  });
  test('nothing in the code of the table follows the eyes: the class has no other way to move them than a new screen', () => {
    const src = Tabletop.toString(); expect(src).not.toMatch(/keeper|hisAt|mineAt|spread\(/);
  });
});
