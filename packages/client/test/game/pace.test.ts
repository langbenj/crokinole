import { describe, expect, it, test } from 'vitest';
import * as THREE from 'three';
import { PIXELS, Pace, beatOf, budget, ladder } from '../../src/game/pace.ts';
import { STAY, Sight, way } from '../../src/game/backdrop.ts';

const mk = (phone: boolean) => { const l = ladder(true, true); return new Pace(l.levels, l.last60, phone ? 2 : 0, phone); };
const feed = (p: Pace, seconds: number, ms: (p: Pace) => number, held = false) => { let n = 0; for (let t = 0; t < seconds * 1000;) { const m = ms(p); t += m; if (p.note(m, held)) n++; } return n; };
describe('how finely it is drawn', () => {
  it('stays at its best where the machine holds 60', () => { const p = mk(false); expect(feed(p, 60, () => 8.4)).toBe(0); expect(p.level).toBe(0); expect(p.every).toBe(1); });
  it('goes down step by step and stops where it is even', () => { const p = mk(true); feed(p, 60, (q) => (q.now.scale > 0.8 ? 33.4 : 16.7)); expect(p.half).toBe(false); expect(p.now.scale).toBeLessThan(0.8); });
  it('settles on a steady 30 and never goes to and fro', () => { const p = mk(true); feed(p, 60, (q) => (q.half ? 33.3 : 25)); expect(p.half).toBe(true); const l = p.level; feed(p, 120, () => 33.3); expect(p.half).toBe(true); expect(Math.abs(p.level - l)).toBeLessThanOrEqual(l); });
  it('changes nothing while a disc is held or the camera moves', () => { const p = mk(true); expect(feed(p, 60, () => 50, true)).toBe(0); });
  it('knows the display', () => { expect(beatOf(Array(60).fill(8.33))).toBeCloseTo(1000 / 120); expect(beatOf(Array(60).fill(16.7))).toBeCloseTo(1000 / 60); const p = mk(true); p.beat = 1000 / 120; expect(p.every).toBe(2); });
});
test('a phone on its side draws no more than upright', () => { expect(budget(400, 800)).toBe(1); const k = budget(1632, 980); expect(1632 * k * 980 * k).toBeCloseTo(PIXELS, -2); });
describe('the kept room', () => {
  const same = { calm: 9, has: true, off: 0, age: 99, changed: () => false };
  it('is kept while the eyes stand still and nothing in it moves', () => { expect(way(same)).toBe('keep'); expect(way({ ...same, changed: () => true })).toBe('again'); expect(way({ ...same, age: 5, changed: () => { throw new Error('asked too early'); } })).toBe('keep'); expect(way({ ...same, has: false })).toBe('again'); });
  it('is never kept while the camera moves', () => {
    expect(way({ ...same, calm: 0 })).toBe('whole'); const c = new THREE.PerspectiveCamera(50, 1.6, 0.05, 60), s = new Sight(); c.updateMatrixWorld(); expect(s.shift(c, 1280, 800)).toBe(Infinity); s.take(c); expect(s.shift(c, 1280, 800)).toBe(0); c.rotation.x = 0.001; c.updateMatrixWorld(); expect(s.shift(c, 1280, 800)).toBeGreaterThan(STAY.off);
  });
});
