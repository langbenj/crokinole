import { afterEach, describe, expect, test, vi } from 'vitest';
import { BOARD } from '../src/game/core.ts';
import { Lean } from '../src/game/lean.ts';
import { Peer } from '../src/game/peer.ts';
import { TRAY, trayPlace } from '../src/game/tabletop.ts';
import { View } from '../src/game/view.ts';
afterEach(() => vi.unstubAllGlobals());

/** The picture on my own turn, before the mouse or a finger has moved it. */
function myTurn(w: number, h: number) {
  const v = new View(), lean = new Lean(), peer = new Peer(); v.resize(w, h); v.closeTo = 1; v.play = { mine: true, id: 1, running: false, spent: false, power: false, loading: false, remark: false }; peer.begin(); lean.set(peer.pose()); v.look = peer.look();
  for (let i = 0; i < 300; i++) { v.closeTo = 1; v.update(1 / 30, lean.update(1 / 30)); } return v;
}
const corners = (a: number) => { const p = trayPlace(a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [p.x + x! * TRAY.w / 2 * p.k, TRAY.y + TRAY.h * p.k, p.z + z! * TRAY.d / 2 * p.k] as const); };
describe('the tray with the score', () => {
  for (const [w, h] of [[1280, 720], [1024, 768], [390, 760], [390, 664], [360, 740], [844, 390], [932, 430], [1366, 768], [1440, 900], [1920, 1080]] as const) test(`is whole on a screen of ${w} by ${h}`, () => {
    const v = myTurn(w, h); for (const [x, y, z] of corners(w / h)) { const q = v.project(x, y, z); expect(q.x).toBeGreaterThan(4); expect(q.x).toBeLessThan(w - 4); expect(q.y).toBeLessThan(h - 4); }
  });
  test('never touches the rim, and changes its place without a leap between shapes of the same view', () => {
    const rim = BOARD.surfaceR + BOARD.ditchWidth + BOARD.railWidth; let was = trayPlace(0.82);
    for (let a = 0.4; a < 3; a += 0.01) {
      const p = trayPlace(a); for (let i = -10; i <= 10; i++) expect(Math.hypot(p.x + (i / 10) * TRAY.w / 2 * p.k, p.z - TRAY.d / 2 * p.k), `${a}`).toBeGreaterThan(rim + 0.003);
      if (a > 0.83 && Math.abs(a - 1.5) > 0.02) expect(Math.hypot(p.x - was.x, p.z - was.z)).toBeLessThan(0.012); was = p;
    }
  });
});
