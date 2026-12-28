import { describe, expect, test } from 'vitest';
import { BENT, Peer } from '../src/game/peer.ts';
import { View } from '../src/game/view.ts';
import * as controls from '../src/game/controls.ts';
import { seatEffort } from '../src/game/core.ts';

const run = (p: Peer, s: number, on = true) => { const seen: string[] = []; for (let t = 0; t < s; t += 1 / 60) { const e = p.update(1 / 60, on); if (e) seen.push(e); } return seen; };
describe('looking closely', () => {
  test('the head goes where the mouse goes, and what is sent always obeys the one-cheek rule', () => {
    const p = new Peer(); for (let x = -1; x <= 1; x += 0.1) for (let y = -1; y <= 1; y += 0.1) { p.to(x, y); const q = p.pose(); expect(seatEffort(q)).toBeLessThanOrEqual(1); if (Math.abs(x) > 0.01) expect(Math.sign(q.side)).toBe(Math.sign(x)); }
  });
  const upTo = (p: Peer, x: number) => { run(p, 0.1); p.to(x, 0); };
  /** Seconds from the first warning to the fall, moving outward at `speed` from the middle until `stop`. */
  const fallAfter = (speed: number, stop = 1) => { const p = new Peer(); run(p, 0.1); let x = 0, warned = 0; for (let t = 0; t < 8; t += 1 / 60) { x = Math.min(stop, x + speed / 60); p.to(x, 0); const e = p.update(1 / 60, true); if (e === 'fell') return t - warned; if (p.warn && !warned) warned = t; } return Infinity; };
  test('one cheek stays down over most of the screen', () => { const p = new Peer(); for (const x of [-0.54, 0, 0.54]) for (const y of [-1, 0, 1]) { p.to(x, y); expect(run(p, 3)).toEqual([]); expect(p.warn).toBe(false); expect(p.tip).toBe(0); } });
  test('just past the edge he teeters for a good second, then goes over', () => { const s = fallAfter(0.5, 0.56); expect(s).toBeGreaterThan(1.05); expect(s).toBeLessThan(1.4); });
  test('moving on outward goes over in about half a second', () => { for (const v of [0.4, 0.8, 1.5]) { const s = fallAfter(v); expect(s).toBeGreaterThan(0.45); expect(s).toBeLessThan(0.8); } });
  test('never sooner than 0.4 s after the warning, however fast the mouse', () => { for (const v of [3, 10, 60]) { const s = fallAfter(v); expect(s).toBeGreaterThanOrEqual(0.4); expect(s).toBeLessThan(0.7); } });
  test('at 0.8 of the way to the side the fall is certain and quick', () => { const p = new Peer(); upTo(p, -0.8); expect(run(p, 0.8)[0]).toBe('fell'); expect(p.side).toBe(-1); run(p, 4); expect(p.fallen).toBe(false); expect(p.fall).toBe(0); expect(p.x).toBe(0); });
  test('back inside is safe at once, and the balance comes back in half a second', () => { const p = new Peer(); upTo(p, 0.7); run(p, 0.5); expect(p.warn).toBe(true); expect(p.tip).toBeGreaterThan(0.3); p.to(0.3, 0); run(p, 1 / 60); expect(p.warn).toBe(false); expect(run(p, 0.5)).toEqual([]); expect(p.tip).toBe(0); });
  test('the balance shows: tip grows steadily to 1', () => { const p = new Peer(); upTo(p, 0.6); let was = 0; for (let i = 0; i < 40; i++) { run(p, 1 / 60); expect(p.tip).toBeGreaterThan(was); was = p.tip; } });
  test('a turn that starts with the mouse parked at the edge tips nobody over', () => { const p = new Peer(); p.begin(); p.to(1, 0); expect(run(p, 5)).toEqual([]); expect(p.warn).toBe(false); });
  test('a quick swing past the edge is forgiven, and so is leaving the table for a button', () => { const p = new Peer(); upTo(p, 1); run(p, 0.3); p.to(0.2, 0); expect(run(p, 2)).toEqual([]); p.to(1, 0); run(p, 0.2); p.settle(); expect(run(p, 2)).toEqual([]); });
});
describe('bringing a disc to either end of the line never warns', () => {
  for (const [w, h] of [[1280, 720], [1024, 768], [800, 800], [2560, 1080], [3440, 1000], [700, 900]] as const) test(`${w} x ${h}`, () => {
    const { Controls } = controls, view = new View(); view.resize(w, h);
    const c = Object.assign(Object.create(Controls.prototype), { h: { canvas: { clientWidth: w, clientHeight: h }, view }, peer: new Peer() }) as { peer: Peer; peerAt(p: { x: number; y: number }): void };
    const end = view.lineEnd({ side: 0, forward: BENT, rise: 0, yaw: 0 }, { x: 0, z: 0.15 });
    for (const s of [-1, 1]) for (const y of [0.5, 0.75, 0.95]) { run(c.peer, 0.1); c.peerAt({ x: (1 + s * Math.min(0.9, end)) * w / 2, y: h * y }); run(c.peer, 0.1); expect(c.peer.warn).toBe(false); }
    c.peerAt({ x: w - 2, y: h * 0.7 }); expect(run(c.peer, 1)[0]).toBe('fell');
  });
});
