/// <reference types="node" />
/** Whole turns and what cuts them short, sixty pictures a second, for all three: nothing jumps, bends too far or goes through anything, and the disc is always in somebody's fingers. */
import { describe, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { character } from '../../src/people/cast.ts';
import { solidAt } from '../../src/people/motion.ts';
import { course, run, type Bit } from './course.ts';
import { Audit } from './measure.ts';
import { wristOf } from './wrist.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
const S = ['r', 'l'] as const, SEEN = /^turn (-0.74 0.45|0 -0.4|0.74 0.1) \S+$|^turn (-0.74 0.45|0.74 -0.45) \S+ \| called off at (0.7|2.2)$|^palms$|^apart to folded$|^leans left$/;
/** Metres a second twice over, degrees, metres. Before this was looked after they were: head 66, shoulder 66, elbow 74, wrist 174, hand through the edge of the table 0.037, disc by itself in the air for 1.2 s of a turn. */
const MOST = { head: 40, shoulder: 38, elbow: 52, wrist: 100, turn: 760, flex: 27, side: 20, pron: 93, reach: 0.99, table: 0.0045, alone: 0.2, off: 0.075 };

describe.each(['ray', 'milo', 'vera'] as const)('%s', (id) => {
  test('moves like somebody with bones', { timeout: 2e5 }, async () => {
    const who = await character(id), man = await (await import('../../src/people/opponent.ts')).createOpponent('low', { who }), { rig, arms } = man, over: string[] = [], bits = course(who).filter((b) => SEEN.test(b.name)); expect(bits.length).toBeGreaterThan(7);
    for (const b of bits) {
      const top = Object.fromEntries(Object.keys(MOST).map((k) => [k, 0])) as Record<keyof typeof MOST, number>, see = (k: keyof typeof MOST, x: number) => { if (x > top[k]) top[k] = x; }, was = new Map<string, [THREE.Vector3, THREE.Vector3]>(), last = new Map<string, THREE.Quaternion>(); let f = 0, len: number[] | null = null;
      const jerk = (k: 'head' | 'shoulder' | 'elbow' | 'wrist', part: string, dt: number) => { const p = rig.at(part).clone(), w = was.get(part); if (w) see(k, p.clone().addScaledVector(w[0], -2).add(w[1]).length() / dt ** 2); was.set(part, [p, w ? w[0] : p.clone().multiplyScalar(2).sub(p)]); };
      run(man, b as Bit, (t, disc, dt) => {
        if (f++ < 1) was.clear(); jerk('head', 'head', dt); let near = 9;
        const now: number[] = []; for (const s of S) {
          jerk('shoulder', `upperarm_${s}`, dt); jerk('elbow', `lowerarm_${s}`, dt); jerk('wrist', `hand_${s}`, dt);
          const U = rig.at(`upperarm_${s}`).clone(), E = rig.at(`lowerarm_${s}`).clone(), W = rig.at(`hand_${s}`).clone(); now.push(U.distanceTo(E), E.distanceTo(W)); see('reach', U.distanceTo(W) / (arms[s].L1 + arms[s].L2));
          const q = rig.delta(`hand_${s}`).clone(), p = last.get(s); if (p) see('turn', (q.angleTo(p) * 57.3) / dt); last.set(s, q); const w = wristOf(rig, arms[s], s); see('flex', Math.abs(w.flex)); see('side', Math.abs(w.ulnar)); see('pron', Math.abs(w.pron));
          if (disc) near = Math.min(near, rig.at(`index4_${s}`).clone().add(rig.at(`thumb4_${s}`)).multiplyScalar(0.5).distanceTo(new THREE.Vector3(disc.x, disc.y, disc.z)));
          if (f % 4 === 0) arms[s].each((x, y, z) => { const g = solidAt(x, z, 0.001); if (g > -1) see('table', g - y); });
        }
        len ??= now; now.forEach((x, i) => expect(Math.abs(x - len![i]!), 'bones keep their length').toBeLessThan(1e-4));
        if (disc && disc.y > 0.0055 && near > 0.015) top.alone += dt; if (disc && disc.y <= 0.0055 && f > 60 * 3.1) see('off', near); void t;
      });
      for (const k in MOST) if (top[k as 'head'] > MOST[k as 'head']) over.push(`${b.name}: ${k} ${top[k as 'head'].toFixed(4)}`);
    }
    if (process.env.SAY) console.log(over.join('\n')); expect(over).toEqual([]);
    // folded hands lie on each other and not in each other, and no forearm in the belly
    const a = new Audit(man); man.hold('apart'); man.settle(2); man.hold('folded'); for (let i = 0; i < 6; i++) { man.settle(0.4); const r = a.read(null, i > 4 ? ['r', 'l'] : []); expect(r.otherHand ?? 0, a.at.otherHand).toBeLessThan(0.005); expect(r.torso ?? 0, a.at.torso).toBeLessThan(0.008); expect(r.float ?? 0, `${a.at.float} floats`).toBeLessThan(0.007); }
  });
  test('a hand that lies on the table stays where it lies while he sways, and is picked up to be moved', { timeout: 1e5 }, async () => {
    const man = await (await import('../../src/people/opponent.ts')).createOpponent('low', { who: await character(id) }), P = { side: 0, forward: 0, rise: 0, yaw: 0 }; man.hold('apart'); man.settle(3); const w0 = man.arms.r.wrist.clone();
    for (let t = 0; t < 3; t += 1 / 60) { man.setPose({ ...P, side: 0.1 * Math.sin(t * 2.5) }); man.update(1 / 60); expect(Math.hypot(man.arms.r.wrist.x - w0.x, man.arms.r.wrist.z - w0.z)).toBeLessThan(0.002); }
    let up = 0; man.hold('folded'); for (let t = 0; t < 0.5; t += 1 / 60) { man.update(1 / 60); let low = 9; man.arms.r.each((x, y, z) => { const g = solidAt(x, z, 0.001); if (g > -1) low = Math.min(low, y - g); }); up = Math.max(up, low); } expect(up).toBeGreaterThan(0.01);
  });
});
