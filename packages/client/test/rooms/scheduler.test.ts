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
