import { describe, expect, test } from 'vitest';
import { BENT, Peer, WARN } from '../src/game/peer.ts';
import { View } from '../src/game/view.ts';
import * as controls from '../src/game/controls.ts';
import { seatEffort } from '../src/game/core.ts';

describe('looking closely', () => {
  test('the head goes where the mouse goes, and never further than a body leans', () => {
    const p = new Peer(); for (let x = -1; x <= 1; x += 0.1) for (let y = -1; y <= 1; y += 0.1) { p.to(x, y); const q = p.pose(); expect(seatEffort(q)).toBeLessThanOrEqual(1); if (Math.abs(x) > 0.01) expect(Math.sign(q.side)).toBe(Math.sign(x)); }
  });
});
describe('bringing a disc to either end of the line keeps the view near the middle', () => {
  for (const [w, h] of [[1280, 720], [1024, 768], [800, 800], [2560, 1080], [3440, 1000], [700, 900]] as const) test(`${w} x ${h}`, () => {
    const { Controls } = controls, view = new View(); view.resize(w, h);
    const c = Object.assign(Object.create(Controls.prototype), { h: { canvas: { clientWidth: w, clientHeight: h }, view }, peer: new Peer() }) as { peer: Peer; peerAt(p: { x: number; y: number }): void };
    const end = view.lineEnd({ side: 0, forward: BENT, rise: 0, yaw: 0 }, { x: 0, z: 0.15 });
    for (const s of [-1, 1]) for (const y of [0.5, 0.75, 0.95]) { c.peerAt({ x: (1 + s * Math.min(0.9, end)) * w / 2, y: h * y }); expect(Math.abs(c.peer.x)).toBeLessThanOrEqual(WARN); }
  });
});
