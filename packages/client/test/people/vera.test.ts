/// <reference types="node" />
/** Vera's manner: hers throughout, never uncanny, and her hands stay on the table. */
import { describe, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { Face, SCRIPTS, type Beat } from '../../src/people/face.ts';
import { MOVES } from '../../src/people/moves.ts';
import { discAt } from '../../src/people/aimpose.ts';
import { TABLE_TOP } from '../../src/people/motion.ts';
import { VERA, VERA_MOVES, VERA_SCRIPTS } from '../../src/people/vera.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
const find = (root: THREE.Object3D, name: string) => { let m: THREE.SkinnedMesh | null = null; root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.name === name) m = o as THREE.SkinnedMesh; }); return m! as THREE.SkinnedMesh; };
const all = (): [string, Beat[]][] => Object.entries(VERA_SCRIPTS).flatMap(([k, set]) => set.map((s, i) => [`${k} ${i}`, s(() => 0.5, 1)] as [string, Beat[]]));
const moved = (set: Record<string, ((r: () => number, k: number) => Beat[])[]>) => { let s = 0, n = 0; for (const k in set) for (const f of set[k]!) { let most = 0; for (const b of f(() => 0.5, 1)) most = Math.max(most, Math.abs(b.body?.pitch ?? 0) + Math.abs(b.body?.roll ?? 0) + Math.abs(b.body?.yaw ?? 0)); s += most; n++; } return s / n; };

describe('Vera', () => {
  test('has an answer to everything Ray has, at least three each, none of them his', () => {
    expect(Object.keys(VERA_SCRIPTS).sort()).toEqual(Object.keys(SCRIPTS).sort());
    const his = new Set(Object.values(SCRIPTS).flat().map((s) => JSON.stringify(s(() => 0.5, 1))));
    for (const k in VERA_SCRIPTS) { expect(VERA_SCRIPTS[k]!.length, k).toBeGreaterThanOrEqual(3); for (const s of VERA_SCRIPTS[k]!) expect(his.has(JSON.stringify(s(() => 0.5, 1))), k).toBe(false); }
  });
  test('beats run forward in time, looks stay inside what the photographs bear, every gesture exists', () => {
    for (const [n, beats] of all()) {
      beats.forEach((b, i) => { if (i) expect(b.at, n).toBeGreaterThan(beats[i - 1]!.at); if (b.do) expect({ ...MOVES, ...VERA_MOVES }[b.do], `${n} ${b.do}`).toBeTruthy(); for (const m of [b.u, b.l]) expect(Object.values(m ?? {}).reduce((s, x) => s + x!, 0), n).toBeLessThanOrEqual(1.1); });
      expect(beats[beats.length - 1]!.at, n).toBeLessThan(4.6);
    }
  });
  test('is the calmer of the two, and laughs aloud only when she laughs', () => {
    expect(moved(VERA_SCRIPTS)).toBeLessThan(moved(SCRIPTS) * 0.75);
    for (const [n, beats] of all()) if (!n.startsWith('laugh')) expect(beats.some((b) => (b.laugh ?? 0) > 0), n).toBe(false);
  });
  test('hardly blinks at a twenty of her own', () => {
    for (let i = 0; i < 2; i++) { const f = new Face(VERA.scripts, VERA.moods); f.play('ownTwenty', 1, i ? 2 : 0); f.settle(0.6); expect(Math.abs(f.body.pitch) + Math.abs(f.body.roll) + Math.abs(f.body.lean)).toBeLessThan(0.02); }
  });
  test('her long hair stays off arms and table and never tears, however she leans, looks or turns her head', { timeout: 2e5 }, async () => {
    const { createOpponent } = await import('../../src/people/opponent.ts'), she = await createOpponent('low', { who: VERA }), hair = find(she.root, 'hair'), hands = find(she.root, 'hands'), n = hair.geometry.attributes.position!.count, ix = hair.geometry.index!, v = new THREE.Vector3(), at = (m: THREE.SkinnedMesh, i: number) => m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).clone();
    const edges = () => { she.root.updateMatrixWorld(true); const P = Array.from({ length: n }, (_, i) => at(hair, i)), L: number[] = []; for (let i = 0; i < ix.count; i += 3) L.push(P[ix.getX(i)]!.distanceTo(P[ix.getX(i + 1)]!)); return { P, L }; };
    she.settle(3); const rest = edges(), o = { side: 0, forward: 0, rise: 0, yaw: 0 };
    for (const p of [{ side: 1 }, { side: -1 }, { forward: 1 }, { side: 0.7, forward: 0.7 }, { yaw: 1 }, { yaw: -1 }]) for (const look of [new THREE.Vector3(0, 0, 0.1), new THREE.Vector3(1.5, 0.4, 0.2), new THREE.Vector3(-1.5, 0.4, 0.2)]) {
      const name = `${JSON.stringify(p)} ${look.x}`; she.setPose({ ...o, ...p }); she.lookAt(look); she.settle(2.5); const { P, L } = edges(), r = L.map((x, i) => (rest.L[i]! > 0.008 ? x / rest.L[i]! : 1)).sort((a, b) => a - b);
      expect(Math.min(...P.map((q) => q.y)), `${name} over the table`).toBeGreaterThan(TABLE_TOP + 0.06); expect(r[Math.floor(r.length * 0.95)]!, `${name} stretch`).toBeLessThan(1.45); expect(r[Math.floor(r.length * 0.995)]!, `${name} worst`).toBeLessThan(2.6);
      let near = 9; for (let i = 0; i < hands.geometry.attributes.position!.count; i += 9) { const h = at(hands, i); for (let k = 0; k < n; k += 7) near = Math.min(near, h.distanceTo(P[k]!)); } expect(near, `${name} hair and bare arms`).toBeGreaterThan(0.03);
    }
  });
  test('whatever she feels or does, her hands stay low, and her shot is never held up', { timeout: 4e5 }, async () => {
    const { createOpponent } = await import('../../src/people/opponent.ts'), she = await createOpponent('low', { who: VERA }), A = { place: 0.2, aim: 0.05, drag: 0.3 }; she.root.rotation.y = Math.PI;
    const low = (n: string) => { for (const s of ['r', 'l'] as const) expect(she.rig.at(`hand_${s}`).y, n).toBeLessThan(TABLE_TOP + 0.16); };
    for (const [key, i] of Object.keys(VERA_SCRIPTS).flatMap((k) => VERA_SCRIPTS[k]!.map((_, i) => [k, i] as const))) { she.face.play(key, 1, i); for (let t = 0; t < 2; t += 1 / 30) { she.update(1 / 30); low(`${key} ${i}`); } }
    for (const n in VERA_MOVES) for (const flip of [false, true]) { she.move(n, flip); for (let t = 0; t < VERA_MOVES[n]!.len; t += 1 / 30) { she.update(1 / 30); low(n); } she.setAim(A); she.settle(1.1); const s = she.arms.r.wrist.z < she.arms.l.wrist.z ? 'r' : 'l', tip = she.rig.at(`index4_${s}`), D = discAt(A.place); expect(Math.hypot(tip.x - D.x, tip.z - D.z), `${n} reaches`).toBeLessThan(0.055); she.setAim(null); she.settle(0.8); }
  });
});
test('Vera holds and flicks a disc as Ray does: nail at its height, finger and thumb on both sides of it', { timeout: 1e5 }, async () => {
  const { createOpponent } = await import('../../src/people/opponent.ts'), she = await createOpponent('low', { who: VERA }), off: string[] = [];
  for (const place of [-0.6, 0, 0.6]) for (const aim of [-0.4, 0, 0.4]) for (const drag of [0, 1]) { she.setAim({ place, aim, drag }); she.settle(1.6); const s = she.arms.r.wrist.z < she.arms.l.wrist.z ? 'r' : 'l', y = she.rig.at(`index4_${s}`).y; if (y > (drag ? 0.028 : 0.017)) off.push(`${place} ${aim} ${drag} ${y.toFixed(4)}`); }
  expect(off).toEqual([]); she.setAim(null); she.settle(1);
  for (const x of [-0.18, 0, 0.18]) { const D = new THREE.Vector3(x, 0.03, 0.29); she.setCarry(D); she.settle(2.5); const s = she.arms.r.wrist.z < she.arms.l.wrist.z ? 'r' : 'l', i = she.rig.at(`index4_${s}`).clone(), t = she.rig.at(`thumb4_${s}`).clone(), m = i.clone().add(t).multiplyScalar(0.5); expect(m.distanceTo(D), `middle ${x}`).toBeLessThan(0.014); expect(i.distanceTo(t), `span ${x}`).toBeGreaterThan(0.03); expect(i.distanceTo(t), `span ${x}`).toBeLessThan(0.055); }
});
