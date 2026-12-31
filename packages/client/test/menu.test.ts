import { describe, expect, test } from 'vitest';
import { menu } from '../src/game/tabletop.ts';
/** The start screen under a finger: every button large enough, inside the screen, and clear of its neighbors. */
describe('the start screen for a finger', () => {
  for (const [w, h] of [[475, 605], [932, 560], [390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]] as const) test(`${w} by ${h}`, () => {
    const m = menu(w, h, { l: 0, r: 0, b: 0 }), pair = m.rack.w * 1.07, all = [...Object.entries(m).filter(([k]) => k !== 'rack'), ['play', { ...m.rack, x: m.rack.x - pair / 2 }] as const, ['online', { ...m.rack, x: m.rack.x + pair / 2 }] as const];
    for (const [k, r] of all) { expect(r.w, k).toBeGreaterThanOrEqual(46); expect(r.h, k).toBeGreaterThanOrEqual(46); expect(r.x - r.w / 2, k).toBeGreaterThanOrEqual(6); expect(r.x + r.w / 2, k).toBeLessThanOrEqual(w - 6); expect(r.y, k).toBeLessThanOrEqual(h - 6); expect(r.y - r.h, k).toBeGreaterThan(h * 0.4); }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const [a, p] = all[i]!, [b, q] = all[j]!, x = Math.abs(p.x - q.x) - (p.w + q.w) / 2, y = Math.max(p.y - p.h, q.y - q.h) - Math.min(p.y, q.y); expect(Math.max(x, y), `${a} and ${b}`).toBeGreaterThanOrEqual(5); }
  });
});
