/// <reference types="node" />
/** Not part of the usual run: AUDIT=name writes the full table of worst readings to /tmp/crok-hands. */
import { expect, test, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Audit, LIMITS, type Reading } from './measure.ts';
import { play, SCENARIOS } from './scenarios.ts';
import { character, type WhoId } from '../../src/people/cast.ts';
import { discAt } from '../../src/people/aimpose.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));

test.runIf(process.env.AUDIT)('full audit', { timeout: 1e6 }, async () => {
  const { createOpponent } = await import('../../src/people/opponent.ts'), man = await createOpponent('low', { who: await character((process.env.WHO ?? 'ray') as WhoId) }), a = new Audit(man), only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  const rows: { name: string; group: string; worst: Reading; when: Record<string, string>; bad: number; n: number }[] = [], total: Record<string, { bad: number; worst: number; at: string }> = {}; const pops: string[] = []; let prev = '', n = 0, badFrames = 0; const t0 = Date.now();
  for (const s of SCENARIOS) if (!only || only.test(s.name) || only.test(s.group)) {
    a.forget(); const row = { name: s.name, group: s.group, worst: {} as Reading, when: {} as Record<string, string>, bad: 0, n: 0 }; let fl = -1; const wasFlick = man.flick; man.flick = () => { fl = 0; wasFlick(); };
    const D0 = { v: null as null | { place: number } }, setAim = man.setAim; man.setAim = (x) => { D0.v = x ?? D0.v; if (!x && fl < 0) D0.v = null; setAim(x); };
    play(man, s, (t, f) => {
      if (fl >= 0) { fl += 1 / 60; if (fl > 0.12) D0.v = null; if (fl > 0.25) fl = -1; }
      const r = a.motion(1 / 60, fl >= 0); if (f % (s.len > 1 ? 4 : 6) === 0 || (fl >= 0 && f % 2 === 0)) { const q = a.read(D0.v && fl < 0 ? discAt(D0.v.place) : null, s.group === 'rest' && s.len < 0.5 && !/up|open|chin/.test(s.name) ? ['r', 'l'] : []); Object.assign(r, q); } const st = `${t.toFixed(3)} ${(['r', 'l'] as const).map((d) => { const x = man.arms[d] as unknown as { elbow: { toArray(): number[] }; wrist: { toArray(): number[] }; swivel: { x: number }; given: { toArray(): number[] } }, g = (q: { toArray(): number[] }) => q.toArray().map((y) => y.toFixed(3)).join(' '); return `${d} E ${g(x.elbow)} W ${g(x.wrist)} S ${g(man.rig.at(`upperarm_${d}`))} sw ${x.swivel.x.toFixed(3)} q ${g(x.given)}`; }).join('  ')}`; if (((r.tipJerk ?? 0) > 0.022 || (r.turnSpeed ?? 0) > 900) && pops.length < 60) pops.push(`${s.name} jerk ${r.tipJerk?.toFixed(3)} turn ${r.turnSpeed?.toFixed(0)}\n ${prev}\n ${st}`); prev = st; n++; row.n++; let bad = false;
      for (const k in LIMITS) { const x = r[k] ?? 0; if (x > (row.worst[k] ?? 0)) { row.worst[k] = x; row.when[k] = `${t.toFixed(2)}s ${a.at[k]}`; } if (x > LIMITS[k]!) { bad = true; const q = (total[k] ??= { bad: 0, worst: 0, at: '' }); q.bad++; if (x > q.worst) { q.worst = x; q.at = `${s.name} ${t.toFixed(2)}s ${a.at[k]}`; } } }
      if (bad) { badFrames++; row.bad++; }
    });
    man.flick = wasFlick; man.setAim = setAim; rows.push(row);
  }
  rows.sort((x, y) => y.bad / y.n - x.bad / x.n); const f = (x: number) => (Math.abs(x) < 1 ? x.toFixed(4) : x.toFixed(1));
  const out = [`frames ${n}, bad ${badFrames}, ${((Date.now() - t0) / 1000).toFixed(0)} s`, ...Object.entries(total).sort((x, y) => y[1].bad - x[1].bad).map(([k, q]) => `${k.padEnd(12)} limit ${f(LIMITS[k]!)} bad ${q.bad} worst ${f(q.worst)}  ${q.at}`), '', ...rows.filter((r) => r.bad).map((r) => `${r.name} (${r.bad}/${r.n}): ${Object.keys(LIMITS).filter((k) => (r.worst[k] ?? 0) > LIMITS[k]!).map((k) => `${k} ${f(r.worst[k]!)} @${r.when[k]}`).join('; ')}`)].join('\n');
  writeFileSync('/tmp/crok-hands/pops.txt', pops.join('\n')); writeFileSync(`/tmp/crok-hands/${process.env.AUDIT}.txt`, out); writeFileSync(`/tmp/crok-hands/${process.env.AUDIT}.json`, JSON.stringify(rows)); console.log(out.slice(0, 7000)); expect(n).toBeGreaterThan(0);
});
