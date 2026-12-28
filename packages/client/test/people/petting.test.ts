import { expect, test } from 'vitest';
import * as THREE from 'three';
import { Petting } from '../../src/people/petting.ts';

const mark = (u: number, at: THREE.Vector3, along: THREE.Vector3, up: THREE.Vector3) => { at.set(0.75 + 0.2 * u, 0, 0.5); along.set(1, 0, 0); up.set(0, 1, 0); }, nose = new THREE.Vector3(0.62, -0.05, 0.5);
const run = (p: Petting, more?: number) => { const seen: number[] = [], idx: number[] = []; let t = 0, prev: THREE.Vector3 | null = null, jump = 0; while (p.active && t < 40) { if (more && Math.abs(t - more) < 0.008) p.start(); p.update(1 / 60, mark, nose); t += 1 / 60; if (p.hand.k > 0.99) { if (prev) jump = Math.max(jump, prev.distanceTo(p.hand.at)); prev = p.hand.at.clone(); idx.push(p.hand.shape.index[1]); seen.push(p.hand.at.z); expect([...p.hand.at.toArray(), ...p.hand.fwd.toArray(), ...p.hand.back.toArray()].every(Number.isFinite)).toBe(true); } } return { t, jump, seen, idx }; };

test('it begins, scratches both ears with busy fingers, and ends by itself', () => {
  const p = new Petting(); p.start(); const r = run(p); expect(r.t).toBeGreaterThan(7); expect(r.t).toBeLessThan(9); expect(p.hand.k).toBe(0); expect(p.felt.rub).toBe(0);
  expect(Math.min(...r.seen)).toBeLessThan(0.46); expect(Math.max(...r.seen)).toBeGreaterThan(0.54); // one side and the other
  let turns = 0; for (let i = 2; i < r.idx.length; i++) if ((r.idx[i]! - r.idx[i - 1]!) * (r.idx[i - 1]! - r.idx[i - 2]!) < 0) turns++; expect(turns).toBeGreaterThan(20); // the fingers rake
  expect(r.jump).toBeLessThan(0.03); // and the hand never jumps
});
test('asking for more keeps the scratching going', () => { const p = new Petting(); p.start(); expect(run(p, 4).t).toBeGreaterThan(10); });
