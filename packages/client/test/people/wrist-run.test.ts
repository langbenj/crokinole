/// <reference types="node" />
/** WRIST=1 prints the wrists of both men over the whole range of holds and shots. */
import { expect, test, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import type { Arm } from '../../src/people/arm.ts';
import type { Rig } from '../../src/people/rig.ts';
import type { Pose } from '@crok/shared';
import { discAt } from '../../src/people/aimpose.ts';
import { wristOf, type Wrist } from './wrist.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
const P = (p: Partial<Pose>): Pose => ({ side: 0, forward: 0, rise: 0, yaw: 0, ...p }), LEANS = [P({}), P({ side: 0.8 }), P({ side: -0.8 }), P({ forward: 0.8 }), P({ side: 0.6, forward: 0.5 })], F = (x: number) => x.toFixed(0).padStart(4);
const say = (n: string, w: Wrist) => `${n.padEnd(34)} flex ${F(w.flex)} ulnar ${F(w.ulnar)} pron ${F(w.pron)} elbow ${F(w.elbow)} rise ${F(w.rise)} y ${w.y.toFixed(3)}`;
const heading = (rig: Rig, arm: Arm, s: 'r' | 'l') => { const f = arm.fwd.clone().applyQuaternion(rig.delta(`hand_${s}`)); return Math.atan2(f.x, -f.z) * 57.3; }; let head = 0;
test.runIf(process.env.WRIST)('wrists', { timeout: 1e6 }, async () => {
  const { createHand } = await import('../../src/people/hand.ts'), { createOpponent } = await import('../../src/people/opponent.ts'), you = await createHand('low'), man = await createOpponent('low');
  const out: string[] = [], top: Record<string, Wrist[]> = {}, wide = process.env.WRIST === '2';
  const both = (n: string, kind: string, f: (m: typeof you | typeof man) => void, lean: Pose) => {
    you.setLean(lean); f(you); you.settle(1); const a = wristOf(you.rig, you.arm, 'r'); (top[`you ${kind}`] ??= []).push(a); head = heading(you.rig, you.arm, 'r');
    man.setPose(lean); f(man); man.settle(1.3); const s = (man.arms.r.wrist.z < man.arms.l.wrist.z ? 'r' : 'l') as 'r' | 'l', b = wristOf(man.rig, man.arms[s], s); (top[`man ${kind}`] ??= []).push(b); if (lean === LEANS[0]) { const line = kind === 'shot' ? (+n.split(' ')[2]! - +n.split(' ')[1]!) * 57.3 : 0; out.push(say(`you ${n}`, a) + ` hand-line ${F(head - line)}`, say(`man ${n} ${s}`, b) + ` hand-line ${F(heading(man.rig, man.arms[s], s) - line)}`); }
  };
  for (const L of wide ? LEANS : [LEANS[0]!]) for (const p of [-0.78, -0.5, -0.25, 0, 0.25, 0.5, 0.78]) {
    for (const h of [0.026, 0]) both(`carry ${p} ${h}`, 'carry', (m) => { const d = discAt(p); m.setAim(null); m.setCarry({ x: d.x, y: d.y + h, z: d.z }); }, L); // between hand and rest is another matter
    you.setCarry(null); man.setCarry(null);
    for (const a of [-0.6, -0.3, 0, 0.3, 0.6]) for (const d of [0, 1]) both(`shot ${p} ${a} ${d}`, 'shot', (m) => m.setAim({ place: p, aim: a, drag: d }), L);
  }
  you.setAim(null); man.setAim(null); man.setPose(P({}));
  for (const h of ['folded', 'apart', 'brace', 'chin', 'open']) { man.hold(h); man.settle(2); for (const s of ['r', 'l'] as const) out.push(say(`man rest ${h} ${s}`, wristOf(man.rig, man.arms[s], s))); } you.settle(2); out.push(say('you rest', wristOf(you.rig, you.arm, 'r')));
  for (const [k, w] of Object.entries(top)) out.push(`${k}: ${(['flex', 'ulnar', 'pron'] as const).map((q) => { const x = w.map((y) => y[q]).sort((a, b) => a - b); return `${q} ${F(x[0]!)}..${F(x[x.length - 1]!)} median|.| ${F(x.map(Math.abs).sort((a, b) => a - b)[x.length >> 1]!)}`; }).join('   ')}`);
  writeFileSync('/tmp/crok-body/wrist.txt', out.join('\n')); expect(out.length).toBeGreaterThan(0);
});
test.runIf(process.env.WRIST)('wrists on the move', { timeout: 1e6 }, async () => {
  const { createHand } = await import('../../src/people/hand.ts'), { createOpponent } = await import('../../src/people/opponent.ts'), you = await createHand('low'), man = await createOpponent('low'), out: string[] = [];
  for (const p of [-0.6, -0.2, 0, 0.3, 0.7]) for (const [n, m] of [['you', you], ['man', man]] as const) {
    const w = { flex: [0, ''], ulnar: [0, ''], pron: [0, ''], turn: [0, ''] } as Record<string, [number, string]>, d = discAt(p), was: Record<string, import('three').Quaternion> = {}; let t = 0, stage = '';
    const step = (s: number, name: string) => { stage = name; for (const e = t + s; t < e; t += 1 / 60) { m.update(1 / 60); for (const sd of n === 'you' ? ['r'] as const : ['r', 'l'] as const) { const arm = n === 'you' ? you.arm : man.arms[sd], x = wristOf(m.rig, arm, sd), q = m.rig.delta(`hand_${sd}`).clone(), a = was[sd] ? q.angleTo(was[sd]!) * 57.3 * 60 : 0; was[sd] = q; const see = (k: string, v: number) => { if (Math.abs(v) > Math.abs(w[k]![0])) w[k] = [Math.round(v), `${stage} ${sd} ${t.toFixed(2)}`]; }; see('flex', x.flex); see('ulnar', x.ulnar); see('pron', x.pron); if (t > 0.05) see('turn', a); } } };
    m.setAim(null); m.setCarry(null); m.settle(2);
    m.setCarry({ x: d.x, y: d.y + 0.026, z: d.z }); step(1.2, 'take'); m.setCarry({ x: d.x, y: d.y, z: d.z }); step(0.25, 'down'); m.setCarry(null); m.setAim({ place: p, aim: 0.2, drag: 0 }); step(0.8, 'to flick'); m.setAim({ place: p, aim: 0.2, drag: 1 }); step(0.7, 'wind'); m.setAim(null); m.flick(); step(1.5, 'flick'); m.setCarry({ x: d.x, y: d.y + 0.026, z: d.z }); step(0.5, 'take2'); m.setCarry(null); step(1.5, 'back');
    out.push(`${n} ${p}: ${Object.entries(w).map(([k, v]) => `${k} ${v[0]} @${v[1]}`).join('  ')}`);
  }
  writeFileSync('/tmp/crok-body/move.txt', out.join('\n')); expect(out.length).toBe(10);
});
