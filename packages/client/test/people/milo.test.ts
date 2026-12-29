/// <reference types="node" />
/** Milo is a third smaller than Ray and sits at the same table: his hand must still get behind every disc, his sleeves stay off the table and his hands low. */
import { describe, expect, test, vi } from 'vitest';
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
