/// <reference types="node" />
/** FALL=1 prints where he is through a fall and what goes through what. */
import { expect, test, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { FALL } from '../../src/people/tumble.ts';
import { Audit } from './measure.ts';
import { wristOf } from './wrist.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
test.runIf(process.env.FALL)('fall', { timeout: 1e6 }, async () => {
  const { createOpponent } = await import('../../src/people/opponent.ts'), man = await createOpponent('low'), out: string[] = [], f = (x: { toArray(): number[] }) => x.toArray().map((y) => y.toFixed(2).padStart(5)).join(' ');
  for (const s of [1, -1]) {
    const a = new Audit(man); man.setPose({ side: s, forward: 0.1, rise: 0, yaw: 0 }); man.settle(2); man.tumble(s); man.setPose({ side: 0, forward: 0, rise: 0, yaw: 0 }); let worst: Record<string, [number, string]> = {};
    for (let i = 0, t = 0; t < FALL.end + 0.7; i++, t += 1 / 60) {
      man.update(1 / 60); const r = a.motion(1 / 60); if (i % 3 === 0) Object.assign(r, a.read(null)); for (const k of ['table', 'torso', 'otherHand', 'tipSpeed', 'tipJerk', 'wristFlex', 'wristExt', 'stretch', 'thin_wrist']) if ((r[k] ?? 0) > (worst[k]?.[0] ?? 0)) worst[k] = [r[k]!, `${t.toFixed(2)} ${a.at[k]}`];
      if (r.tipSpeed! > 4 || (r.table ?? 0) > 0.01 || (r.torso ?? 0) > 0.015 || (r.otherHand ?? 0) > 0.006) out.push(`! ${s} ${t.toFixed(2)} ${['tipSpeed', 'table', 'torso', 'otherHand'].map((k) => `${k} ${(r[k] ?? 0).toFixed(3)} ${a.at[k]}`).join(' | ')}`);
      if (i % 9 === 0) out.push(`${s} ${t.toFixed(2)} hip ${f(man.rig.at('pelvis'))} head ${f(man.rig.at('head'))} eye ${f(man.eye)} hands r ${f(man.rig.at('hand_r'))} l ${f(man.rig.at('hand_l'))} feet r ${f(man.rig.at('foot_r'))} l ${f(man.rig.at('foot_l'))} wrist ${wristOf(man.rig, man.arms.r, 'r').flex.toFixed(0)} ${wristOf(man.rig, man.arms.l, 'l').flex.toFixed(0)}`);
    }
    out.push(JSON.stringify(worst)); worst = {};
  }
  writeFileSync('/tmp/crok-body/fall.txt', out.join('\n')); expect(out.length).toBeGreaterThan(9);
});
