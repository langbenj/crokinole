import { describe, expect, test } from 'vitest';
import { Peer } from '../src/game/peer.ts';
import { seatEffort } from '../src/game/core.ts';

const run = (p: Peer, s: number, on = true) => { const seen: string[] = []; for (let t = 0; t < s; t += 1 / 60) { const e = p.update(1 / 60, on); if (e) seen.push(e); } return seen; };
describe('looking closely', () => {
  test('the head goes where the mouse goes, and what is sent always obeys the one-cheek rule', () => {
    const p = new Peer(); for (let x = -1; x <= 1; x += 0.1) for (let y = -1; y <= 1; y += 0.1) { p.to(x, y); const q = p.pose(); expect(seatEffort(q)).toBeLessThanOrEqual(1); if (Math.abs(x) > 0.01) expect(Math.sign(q.side)).toBe(Math.sign(x)); }
  });
  test('one cheek stays down over most of the screen; the second lifts only near the edge', () => { const p = new Peer(); for (const x of [-0.6, 0, 0.6]) { p.to(x, 0); expect(p.tip).toBe(0); expect(run(p, 3)).toEqual([]); } p.to(0.8, 0); run(p, 0.1); expect(p.warn).toBe(true); expect(p.tip).toBeGreaterThan(0); expect(p.tip).toBeLessThan(1); expect(run(p, 5)).toEqual([]); });
  test('too far for too long ends on the floor, then back in the chair', () => { const p = new Peer(); run(p, 0.1); p.to(-1, 0); expect(run(p, 0.4)).toEqual([]); expect(run(p, 4)[0]).toBe('fell'); expect(p.side).toBe(-1); expect(p.fallen).toBe(false); expect(p.fall).toBe(0); expect(p.x).toBe(0); });
  test('the warning comes well before the fall', () => { const p = new Peer(); run(p, 0.1); let warn = 0, off = 0; for (let x = 0; x <= 1; x += 0.01) { p.to(x, 0); if (!warn && p.warn) warn = x; if (!off && p.tip >= 1) off = x; } expect(warn).toBeGreaterThan(0.45); expect(off - warn).toBeGreaterThan(0.2); });
  test('a turn that starts with the mouse parked at the edge tips nobody over', () => { const p = new Peer(); p.begin(); p.to(1, 0); expect(run(p, 5)).toEqual([]); expect(p.warn).toBe(false); });
  test('a quick swing past the edge is forgiven, and so is leaving the table for a button', () => { const p = new Peer(); run(p, 0.1); p.to(1, 0); run(p, 0.3); p.to(0.2, 0); expect(run(p, 2)).toEqual([]); p.to(1, 0); p.settle(); expect(run(p, 2)).toEqual([]); });
});
