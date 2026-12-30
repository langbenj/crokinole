/// <reference types="node" />
/** Not part of the usual run: TOUCH=file WHO=milo looks at every eighth frame of course.ts for skin that goes through skin, cloth, table or disc. */
import { expect, test, vi } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { course, run } from './course.ts';
import { Audit, LIMITS, type Reading } from './measure.ts';
import { character } from '../../src/people/cast.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
test.runIf(process.env.TOUCH)('looks for what goes through what', { timeout: 1e6 }, async () => {
  const id = (process.env.WHO ?? 'ray') as 'ray', who = await character(id), man = await (await import('../../src/people/opponent.ts')).createOpponent('low', { who }), a = new Audit(man), only = process.env.ONLY ? new RegExp(process.env.ONLY) : null, out: string[] = [], all: Record<string, { x: number; at: string }[]> = {};
  for (const b of course(who)) if (!only || only.test(b.name)) { let i = 0; const most: Reading = {}, at: Record<string, string> = {}; run(man, b, (t, d) => { if (i++ % 8) return; const r = a.read(d as never); for (const k in r) if (r[k]! > (most[k] ?? 0)) { most[k] = r[k]!; at[k] = `${b.name} @${t.toFixed(2)} ${a.at[k]}`; } }); for (const k in most) (all[k] ??= []).push({ x: most[k]!, at: at[k]! }); }
  for (const k in all) { const l = all[k]!.sort((p, q) => q.x - p.x); out.push(`${k.padEnd(12)} limit ${LIMITS[k]} over ${l.filter((p) => p.x > LIMITS[k]!).length}/${l.length} | ${l.slice(0, 4).map((p) => `${p.x.toFixed(4)} ${p.at}`).join(' ; ')}`); }
  mkdirSync('/tmp/course', { recursive: true }); writeFileSync(`/tmp/course/${process.env.TOUCH}-${id}.txt`, out.join('\n')); expect(out.length).toBeGreaterThan(0);
});
