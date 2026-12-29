/// <reference types="node" />
/** Milo is a third smaller than Ray and sits at the same table: his hand must still get behind every disc, his sleeves stay off the table and his hands low. */
import { describe, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { Face, SCRIPTS } from '../../src/people/face.ts';
import { MOVES } from '../../src/people/moves.ts';
import { TABLE_TOP } from '../../src/people/motion.ts';
import { discAt } from '../../src/people/aimpose.ts';
import { character } from '../../src/people/cast.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
const seat = async () => (await import('../../src/people/opponent.ts')).createOpponent('low', { who: await character('milo') });

test('his finger gets to the disc from every place on the shooting line', { timeout: 2e5 }, async () => {
  const man = await seat(), far: string[] = [];
  for (const place of [-0.78, -0.6, -0.35, 0, 0.35, 0.6, 0.78]) for (const aim of [-0.6, 0, 0.6]) for (const drag of [0, 1]) {
    man.setAim({ place, aim, drag }); man.settle(1.8); const s = man.arms.r.wrist.z < man.arms.l.wrist.z ? 'r' : 'l', tip = man.rig.at(`index4_${s}`), D = discAt(place), d = Math.hypot(tip.x - D.x, tip.z - D.z); far.push(`${place} ${aim} ${drag} ${s} ${d.toFixed(3)} y ${tip.y.toFixed(3)}`);
  }
  if (process.env.SAY) console.log(far.join('\n')); expect(far.filter((x) => +x.split(' ')[4]! > (x.split(' ')[2] === '0' ? 0.045 : 0.066))).toEqual([]);
});

describe('what he does', () => {
  test('has an answer of his own to everything Ray answers, and gestures that exist', async () => {
    const m = await character('milo'), all = { ...MOVES, ...m.moves }; expect(Object.keys(m.scripts).sort()).toEqual(Object.keys(SCRIPTS).sort());
    for (const [key, set] of Object.entries(m.scripts)) { expect(set.length, key).toBeGreaterThanOrEqual(Math.min(3, SCRIPTS[key]!.length)); set.forEach((f, i) => { const b = f(() => 0.5, 1); expect(SCRIPTS[key], key).not.toContain(f); for (let n = 0; n < b.length; n++) { if (n) expect(b[n]!.at, `${key} ${i}`).toBeGreaterThan(b[n - 1]!.at); if (b[n]!.do) expect(all[b[n]!.do!], `${key} ${i} ${b[n]!.do}`).toBeTruthy(); } }); }
  });
  test('takes nothing hard for long: every look is over within six seconds', async () => { const m = await character('milo'); for (const [key, set] of Object.entries(m.scripts)) for (const f of set) expect(f(() => 1, 1).at(-1)!.at, key).toBeLessThan(4.3); });
  test('no look comes twice running', async () => { const m = await character('milo'), f = new Face(m.scripts, m.moods, m.tense); let was = -1; for (let i = 0; i < 30; i++) { f.play('ownTwenty'); expect(f.now.variant).not.toBe(was); was = f.now.variant; } });
});

/** Highest point of either hand, lowest of either elbow while it is over the table. */
test('whatever he feels or fidgets with, his hands stay on the table and his elbows out of it', { timeout: 6e5 }, async () => {
  const man = await seat(), m = await character('milo'), bad = new Set<string>(); man.root.rotation.y = Math.PI;
  const watch = (n: string, sec: number) => { for (let t = 0; t < sec; t += 1 / 30) { man.update(1 / 30); for (const s of ['r', 'l'] as const) { const h = man.rig.at(`hand_${s}`), e = man.arms[s].elbow; if (h.y > TABLE_TOP + 0.16) bad.add(`${n}: hand ${h.y.toFixed(3)}`); if (Math.max(Math.abs(e.x), Math.abs(e.z)) < 0.55 && e.y < TABLE_TOP + 0.035) bad.add(`${n}: elbow ${e.y.toFixed(3)}`); if (h.distanceTo(man.rig.at('head')) < 0.17) bad.add(`${n}: hand at his head`); } if (!Number.isFinite(man.eye.y)) bad.add(`${n}: lost`); } };
  for (const [key, set] of Object.entries(m.scripts)) for (let i = 0; i < set.length; i++) { man.face.play(key, 1, i); watch(`${key} ${i}`, 3); }
  for (const n of Object.keys({ ...MOVES, ...m.moves })) for (const flip of [false, true]) { man.move(n, flip); watch(`${n} ${flip}`, { ...MOVES, ...m.moves }[n]!.len + 0.5); }
  expect([...bad]).toEqual([]);
});
test('sits lower than the player but well in his view, and never leaves it', { timeout: 1e5 }, async () => {
  const man = await seat(); for (const p of [{}, { side: 1 }, { side: -1 }, { forward: 1 }]) { man.setPose({ side: 0, forward: 0, rise: 0, yaw: 0, ...p }); man.settle(3); expect(man.eye.y).toBeGreaterThan(0.3); expect(man.eye.y).toBeLessThan(0.45); expect(Math.abs(man.eye.x)).toBeLessThan(0.27); }
  expect(new THREE.Vector3().copy(man.eye).length()).toBeGreaterThan(0.4);
});
