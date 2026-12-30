/// <reference types="node" />
/** Not part of the usual run: COURSE=file WHO=milo writes every joint at every frame of course.ts to /tmp/course, for looking into. */
import { expect, test, vi } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { course, run } from './course.ts';
import { solidAt } from '../../src/people/motion.ts';
import { wristOf } from './wrist.ts';
import { character } from '../../src/people/cast.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
test.runIf(process.env.COURSE)('writes down the course', { timeout: 1e6 }, async () => {
  const id = (process.env.WHO ?? 'ray') as 'ray', who = await character(id), man = await (await import('../../src/people/opponent.ts')).createOpponent('low', { who }), only = process.env.ONLY ? new RegExp(process.env.ONLY) : null, rows: number[] = [], index: { name: string; from: number; n: number }[] = [];
  let ups = 0, n = 0; const { rig, arms } = man, v = (p: { x: number; y: number; z: number }) => rows.push(p.x, p.y, p.z), q = (p: string) => { const d = rig.delta(p); rows.push(d.x, d.y, d.z, d.w); };
  for (const b of course(who)) if (!only || only.test(b.name)) { const from = n; let T = performance.now();
    run(man, b, (_t, disc) => {
      ups += performance.now() - T; n++; v(disc ?? { x: 9, y: 9, z: 9 }); v(rig.at('head')); q('head'); q('spine3');
      for (const s of ['r', 'l'] as const) { for (const p of ['clavicle', 'upperarm', 'lowerarm', 'hand', 'index4', 'thumb4', 'middle4', 'pinky4']) v(rig.at(`${p}_${s}`)); for (const p of ['clavicle', 'upperarm', 'lowerarm', 'hand']) q(`${p}_${s}`); const w = wristOf(rig, arms[s], s); rows.push(w.flex, w.ulnar, w.pron, w.elbow); let deep = -9, gap = 9; arms[s].each((x, y, z) => { const g = solidAt(x, z, 0.001); if (g > -1) { deep = Math.max(deep, g - y); gap = Math.min(gap, y - g); } }); rows.push(deep, gap); }
      T = performance.now();
    }); index.push({ name: b.name, from, n: n - from }); }
  mkdirSync('/tmp/course', { recursive: true }); const f = `/tmp/course/${process.env.COURSE}-${id}`; writeFileSync(`${f}.bin`, Buffer.from(Float32Array.from(rows).buffer)); writeFileSync(`${f}.json`, JSON.stringify({ width: rows.length / n, index })); writeFileSync(`${f}.txt`, `${n} frames ${(ups / n).toFixed(3)} ms each`); expect(n).toBeGreaterThan(0);
});
