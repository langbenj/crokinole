import { afterEach, describe, expect, test, vi } from 'vitest';
import { BOARD, DISC } from '../src/game/core.ts';
import { Keeper, type Kept, type Things } from '../src/game/keep.ts';
import { REACH, SIGNS, TRAY, desk, frame, signPoint, things, type Desk } from '../src/game/tabletop.ts';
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

describe('the sign with the score and the tray with the discs', () => {
  for (const [w, h] of [[390, 760], [390, 664], [360, 640], [360, 740], [412, 915], [844, 390], [932, 430], [667, 375], [768, 1024], [820, 1180], [1024, 768], [960, 540], [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1080]] as const) for (const mine of [true, false]) test(`${w} by ${h}, ${mine ? 'my' : 'his'} turn: whole, readable, clear of the board and on the table`, () => {
    const v = picture(w, h, mine), d = desk(w, h)[mine ? 0 : 1], S = signCorners(d), T = trayCorners(d);
    for (const p of [...S, ...T]) { const q = v.project(...p); expect(q.x).toBeGreaterThan(3); expect(q.x).toBeLessThan(w - 3); expect(q.y).toBeGreaterThan(0); expect(q.y).toBeLessThan(h - 3); expect(Math.abs(p[0])).toBeLessThan(REACH + 0.001); expect(p[2]).toBeLessThan(REACH + 0.001); }
    expect(capital(v, d)).toBeGreaterThan(w / h < 0.6 && !mine ? 10.4 /* while he plays he and the board have the screen; the sign only has to be legible */ : 11.95);
    for (const p of [...along(S[2]!, S[5]!), ...along(S[3]!, S[5]!), ...along(T[0]!, T[2]!), ...along(T[2]!, T[6]!), ...along(T[1]!, T[5]!), ...along(T[5]!, T[7]!)]) expect(overBoard(v, p)).toBe(false);
  });
  test('they never lie on each other', () => {
    for (const [w, h] of [[390, 760], [844, 390], [768, 1024], [1280, 800], [960, 540]] as const) for (const d of desk(w, h)) {
      const s = signCorners(d), t = trayCorners(d), box = (a: P3[]) => [Math.min(...a.map((p) => p[0])), Math.max(...a.map((p) => p[0])), Math.min(...a.map((p) => p[2])), Math.max(...a.map((p) => p[2]))] as const, a = box(s), b = box(t); expect(a[1] <= b[0] || b[1] <= a[0] || a[3] <= b[2] || b[3] <= a[2]).toBe(true);
    }
  });
  test('a phone keeps its own strips along the edges free where there is room for it', () => {
    const inset = { l: 47, r: 47, b: 21 }, [me] = desk(844, 390, inset), v = picture(844, 390, true); for (const p of [...signCorners(me), ...trayCorners(me)]) { const q = v.project(...p); expect(q.x).toBeGreaterThan(47); expect(q.y).toBeLessThan(390 - 21); }
    const up = { l: 0, r: 0, b: 34 }; desk(390, 844, up).forEach((d, i) => { const u = picture(390, 844, i === 0); for (const p of [...signCorners(d), ...trayCorners(d)]) expect(u.project(...p).y).toBeLessThan(844 - 34); });
  });
});

/** My own turn with the disc or the mouse here: the head follows, and with it the picture. */
function leaning(w: number, h: number, x: number, y: number) {
  const v = new View(), lean = new Lean(), peer = new Peer(); v.reduced = true; v.resize(w, h); v.play = { ...v.play, mine: true, id: 1 }; peer.to(x, y); lean.set(peer.pose()); v.look = peer.look(); for (let i = 0; i < 80; i++) { v.closeTo = 1; v.update(0.05, lean.update(0.05)); } return v;
}
const NONE = { l: 0, r: 0, b: 0 }, SPOTS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
/** A point where it is drawn. */
const moved = (o: Kept, t: Things, [x, y, z]: P3): P3 => { const g = [t.ax + o.x + (x - t.ax) * o.g, TRAY.y + (y - TRAY.y) * o.g, t.az + o.z + (z - t.az) * o.g] as const; return [o.ex + (g[0] - o.ex) * o.s, o.ey + (g[1] - o.ey) * o.s, o.ez + (g[2] - o.ez) * o.s]; };
const triples = (a: Float64Array) => Array.from({ length: a.length / 3 }, (_, i): P3 => [a[i * 3]!, a[i * 3 + 1]!, a[i * 3 + 2]!]);
describe('while I lean', () => {
  for (const [w, h] of [[390, 760], [390, 664], [360, 640], [844, 390], [932, 430], [768, 1024], [1024, 768], [960, 540], [1280, 720], [1920, 1080], [2560, 1080]] as const) test(`${w} by ${h}: sign and tray stay whole, readable and off the shooting line`, () => {
    const d = desk(w, h)[0], t = things(d), f = frame(d, w, h, NONE), k = new Keeper(), line = BOARD.outerLineR + DISC.r;
    for (const x of SPOTS) for (const y of SPOTS) {
      const v = leaning(w, h, x, y), o = k.keep(v.cam, 0, w, h, f, t), at = `${x} ${y}`, c = v.cam.position;
      for (const p of triples(t.hull)) { const q = v.project(...moved(o, t, p)); expect(q.x, at).toBeGreaterThan(f.l - 0.6); expect(q.x, at).toBeLessThan(f.r + 0.6); expect(q.y, at).toBeLessThan(f.b + 0.6); expect(q.y, at).toBeGreaterThan(0); }
      const caps = triples(t.caps).map((p) => v.project(...moved(o, t, p))); for (let i = 0; i < caps.length; i += 2) expect(Math.hypot(caps[i]!.x - caps[i + 1]!.x, caps[i]!.y - caps[i + 1]!.y), at).toBeGreaterThan(y >= -0.25 ? 11.4 : 10.2);
      for (const p of triples(t.top)) { const [X, Y, Z] = moved(o, t, p), n = c.y / (c.y - Y); expect(Math.hypot(c.x + (X - c.x) * n, c.z + (Z - c.z) * n), at).toBeGreaterThan(line); } // the disc on its line is never covered
      for (const p of triples(t.foot)) { const [X, Y, Z] = moved(o, t, p); if (Math.hypot(X, Z) < EDGE[1][0] - 0.002) expect(Y, at).toBeGreaterThan(EDGE[0][1]); } // nothing sticks in the board
      if (x === 0 && y === 0) expect(Math.abs(o.x) + Math.abs(o.z)).toBe(0);
    }
  });
  test('they move as smoothly as the eyes, and the same from the other chair', () => {
    for (const [w, h] of [[390, 760], [1280, 720]] as const) { const d = desk(w, h)[0], t = things(d), f = frame(d, w, h, NONE), k = new Keeper(); let was: number[] | null = null;
      for (let i = -100; i <= 100; i++) { const v = leaning(w, h, i / 100, -i / 200), o = k.keep(v.cam, 0, w, h, f, t), q = v.project(...moved(o, t, triples(t.hull)[2]!)); if (was) expect(Math.hypot(q.x - was[0]!, q.y - was[1]!), `${w} ${i}`).toBeLessThan(w * 0.02); was = [q.x, q.y]; } }
    const v = leaning(1280, 720, -0.5, -0.5), d = desk(1280, 720)[0], a = { ...new Keeper().keep(v.cam, 0, 1280, 720, frame(d, 1280, 720, NONE), things(d)) }; v.seat = 1; v.update(0, { side: 0, forward: 0, rise: 0, yaw: 0 }); const lean = new Lean(), peer = new Peer(); peer.to(-0.5, -0.5); lean.set(peer.pose()); for (let i = 0; i < 80; i++) { v.closeTo = 1; v.update(0.05, lean.update(0.05)); } const b = new Keeper().keep(v.cam, 1, 1280, 720, frame(d, 1280, 720, NONE), things(d)); expect(b.x).toBeCloseTo(a.x, 4); expect(b.z).toBeCloseTo(a.z, 4);
  });
});
