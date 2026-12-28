import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { stroll } from '../../src/rooms/bar.street.walk.ts';
import { WAY_IN, wayIn } from '../../src/rooms/bar.street.door.ts';
import { Marks } from '../../src/rooms/bar.street.drops.ts';

describe('bar street', () => {
  it('a stroll starts and ends where it should and never goes back', () => {
    let last = 0; for (let t = 0; t <= 6; t += 0.02) { const { s } = stroll(t, 1, 4, 5, 0.6); expect(s).toBeGreaterThanOrEqual(last - 1e-9); last = s; }
    expect(stroll(0.5, 1, 4, 5).s).toBe(0); expect(last).toBeCloseTo(5, 6);
  });
  it('nobody comes in while somebody stands inside the door', () => {
    const was = WAY_IN.free, root = new THREE.Group(), a = new THREE.Group(); a.name = 'actor-x'; root.add(a); WAY_IN.free = true;
    a.position.set(2.9, 0, -3.4); expect(wayIn(root, () => false)).toBe(false); expect(wayIn(root, (o) => o === a)).toBe(true);
    a.position.set(1, 0, -1); expect(wayIn(root, () => false)).toBe(true); WAY_IN.free = false; expect(wayIn(root, () => false)).toBe(false); WAY_IN.free = was;
  });
  it('a mark fires once per run, and again in the next run', () => {
    const m = new Marks(); let n = 0; const run = () => { for (let t = 0; t < 3; t += 0.1) { m.start(t); if (m.at(t, 0)) n++; if (m.at(t, 1.55)) n++; m.step(t); } }; run(); expect(n).toBe(2); run(); expect(n).toBe(4);
  });
});
