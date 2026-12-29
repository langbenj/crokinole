import { describe, expect, it } from 'vitest';
import { Busy, GagScheduler, type Gag } from '../../src/rooms/gags.ts';

const seeded = (s = 1) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const gag = (id: string, o: Partial<Gag> = {}): Gag => ({ id, duration: 10, side: -1, play() {}, reset() {}, ...o });
function run(s: GagScheduler, secs: number, o: { calm?: boolean; gags?: 'full' | 'less' | 'off' } = {}) {
  const starts: { id: string; t: number }[] = []; let most = 0; const seen = new Set<object>(s.running);
  for (let t = 0; t < secs; t += 0.05) {
    s.update(0.05, { calm: o.calm ?? false, gags: o.gags ?? 'full' }); most = Math.max(most, s.running.length);
    for (const r of s.running) if (!seen.has(r)) { seen.add(r); starts.push({ id: r.gag.id, t }); }
  }
  return { starts, most };
}
const six = () => ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => gag(id, { uses: [id] }));

describe('gag scheduler', () => {
  it('starts one every 8 to 16 seconds and at most two at once', () => {
    const { starts, most } = run(new GagScheduler(six(), seeded()), 600);
    expect(starts.length).toBeGreaterThan(36); expect(most).toBe(2);
    for (let i = 1; i < starts.length; i++) { const g = starts[i]!.t - starts[i - 1]!.t; expect(g).toBeGreaterThan(7.8); expect(g).toBeLessThan(17); }
  });
  it('less: one at a time, 35 to 60 seconds of quiet', () => {
    const s = new GagScheduler(six(), seeded(3)); run(s, 0.1, { gags: 'less' });
    const { starts, most } = run(s, 900, { gags: 'less' });
    expect(most).toBe(1); expect(starts.length).toBeGreaterThan(11); expect(starts.length).toBeLessThan(21);
  });
  it('does not repeat one of the last three', () => {
    const { starts } = run(new GagScheduler(six(), seeded(5)), 900);
    starts.forEach((x, i) => expect(starts.slice(Math.max(0, i - 3), i).map((y) => y.id)).not.toContain(x.id));
  });
  it('gags that share somebody, or do not say whom they use, never overlap', () => {
    for (const uses of [['man'], undefined]) {
      const { most } = run(new GagScheduler(['a', 'b', 'c', 'd', 'e'].map((id) => gag(id, uses ? { uses } : {})), seeded(7)), 400);
      expect(most).toBe(1);
    }
  });
  it('respects people the room itself keeps busy', () => {
    const busy = new Busy(); busy.claim('life', ['man']);
    const s = new GagScheduler([gag('a', { uses: ['man'] }), gag('b', { uses: ['dog'] })], seeded(9), busy);
    expect(new Set(run(s, 200).starts.map((x) => x.id))).toEqual(new Set(['b']));
    busy.release('life'); expect(run(s, 200).starts.some((x) => x.id === 'a')).toBe(true);
  });
  it('rare ones come about every ten minutes', () => {
    const { starts } = run(new GagScheduler([...six(), gag('z', { rare: true, uses: ['z'] })], seeded(11)), 6000);
    const n = starts.filter((x) => x.id === 'z').length; expect(n).toBeGreaterThan(6); expect(n).toBeLessThan(15);
  });
  it('a cue brings a gag that suits it, not while the player aims', () => {
    const s = new GagScheduler([...six(), gag('t', { cues: ['twenty'], uses: ['t'] })], seeded(13));
    s.cue('twenty'); expect(run(s, 2, { calm: true }).starts).toEqual([]);
    expect(run(s, 1).starts.map((x) => x.id)).toEqual(['t']);
  });
  it('lets a running gag finish when the player starts to aim, stops all when switched off', () => {
    let resets = 0; const s = new GagScheduler([gag('a', { uses: ['a'], reset() { resets++; } })], seeded());
    s.start('a'); run(s, 5, { calm: true }); expect(s.active?.id).toBe('a');
    run(s, 0.1, { gags: 'off' }); expect(s.active).toBeNull(); expect(resets).toBe(1);
  });
});

import { GagScheduler as Sched, type Gag as G } from '../../src/rooms/gags.ts';
describe('answers', () => {
  const mk = (id: string, cue: 'twenty' | 'miss', more: Partial<G> = {}): G & { n: number } => { const g = { id, duration: 5, side: 0 as const, cues: [cue], uses: [id], answer: true as const, n: 0, play(t: number) { if (t === 0) g.n++; }, reset() {}, ...more }; return g; };
  const run = (s: Sched, sec: number) => { for (let i = 0; i < sec * 20; i++) s.update(0.05, { calm: false, gags: 'full' }); };
  it('nobody claps for nothing', () => { let k = 0; const a = mk('clap', 'twenty'), s = new Sched([a], () => (k = (k + 0.37) % 1)); run(s, 300); expect(a.n).toBe(0); });
  it('a joke that is on does not keep the others from clapping', () => { const a = mk('clap', 'twenty'), j: G = { id: 'banner', duration: 60, side: 0, play() {}, reset() {} }, s = new Sched([a, j], () => 0.1); s.start('banner'); run(s, 1); s.cue('twenty'); run(s, 0.3); expect(a.n).toBe(1); });
  it('they answer at once, every time, two at most, and only what they are for', () => {
    const a = mk('clap', 'twenty'), b = mk('nod', 'twenty'), c = mk('hop', 'twenty'), w = mk('wince', 'miss'), s = new Sched([a, b, c, w], () => 0.1); s.once = true;
    for (let i = 0; i < 4; i++) { s.cue('twenty'); run(s, 0.2); expect(s.running.length).toBe(1); run(s, 1); expect(s.running.length).toBe(2); run(s, 8); expect(s.running.length).toBe(0); }
    expect(a.n + b.n + c.n).toBe(8); expect(w.n).toBe(0); s.cue('miss'); run(s, 1); expect(w.n).toBe(1);
  });
});
