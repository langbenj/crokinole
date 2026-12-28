import { afterEach, describe, expect, test, vi } from 'vitest';
import type { ServerMsg } from '../src/game/core.ts';
import { Practice } from '../src/practice.ts';
import { Table } from '../src/game/table.ts';

/** The man across the table: he carries his disc to the line, sets it down, lines up and flicks; now and then he goes off his chair instead. */
async function watch(random: number, turns: number) {
  vi.stubGlobal('Worker', class { constructor() { throw new Error('none here'); } }); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] }); let n = Math.floor(random * 1e6); vi.spyOn(Math, 'random').mockImplementation(() => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; });
  const got: ServerMsg[] = []; let state: Extract<ServerMsg, { t: 'state' }>['state'] | null = null, seq = 0;
  const p = new Practice('easy', (m) => { got.push(m); if (m.t === 'state' || m.t === 'shot' || m.t === 'timeout') { state = m.state; seq = m.seq; } }, { name: 'Me', skin: 'maple', env: 'bar' }); p.start();
  for (let i = 0, his = 0; i < 4000 && his < turns; i++) { await vi.advanceTimersByTimeAsync(50); if (state!.phase === 'aiming' && state!.turn === 0) p.shot(seq, { place: 0, aim: 0.02, power: 0.45 }); his = got.filter((m) => (m.t === 'shot' || m.t === 'timeout') && m.seat === 1).length; }
  p.leave(); return got;
}
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe('the man across the table', () => {
  test('has the disc in hand first, then sets it down, then winds up', { timeout: 60_000 }, async () => {
    const got = await watch(0.5, 1), end = got.findIndex((m) => m.t === 'shot' && m.seat === 1), aims = got.slice(0, end).flatMap((m) => (m.t === 'pose' && m.aim ? [m.aim] : [])), down = aims.findIndex((a) => !a.hold);
    expect(down).toBeGreaterThan(5); expect(aims.slice(0, down).every((a) => a.drag === 0)).toBe(true); expect(aims.slice(down).every((a) => !a.hold)).toBe(true); expect(aims.at(-1)!.drag).toBeGreaterThan(0.05);
    const lean = Math.max(...got.flatMap((m) => (m.t === 'pose' ? [Math.abs(m.pose.side)] : []))); expect(lean).toBeGreaterThan(0.4); expect(lean).toBeLessThanOrEqual(1);
  });
  test('falls sooner or later, loses that disc, and never twice in a row', { timeout: 120_000 }, async () => {
    const his = (await watch(0.31, 30)).filter((m) => (m.t === 'shot' || m.t === 'timeout') && m.seat === 1); const falls = his.flatMap((m, i) => (m.t === 'timeout' ? [i] : []));
    expect(falls.length).toBeGreaterThan(0); for (let i = 1; i < falls.length; i++) expect(falls[i]! - falls[i - 1]!).toBeGreaterThan(1); expect(his.filter((m) => m.t === 'timeout').every((m) => m.t === 'timeout' && m.why === 'scratch')).toBe(true);
  });
});

/** The real table on top of the real opponent, with a scene that only takes its time. */
describe('a whole practice game', () => {
  test('is played to the end with falls on both sides, then again, and leaving in the middle of a fall leaves nothing running', { timeout: 240_000 }, async () => {
    vi.stubGlobal('window', globalThis); vi.stubGlobal('Worker', class { constructor() { throw new Error('none here'); } }); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
    let n = 7; vi.spyOn(Math, 'random').mockImplementation(() => { n = (n * 16807) % 2147483647; return n / 2147483647; });
    const nap = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)); let falling = 0, plays = 0, tumbles = 0, ended = 0, rounds = 0;
    const scene = { setTurn() {}, setOpponent() {}, setTally() {}, setBoard() {}, showScoring: async () => {}, celebrate() {}, play: async (_b: unknown, _s: unknown, _i: unknown, sim: { duration: number }) => { expect(falling).toBe(0); plays++; await nap(sim.duration * 1000 + 45); }, tumble: async () => { tumbles++; falling++; await nap(4300); falling--; } };
    const ui = { hud() {}, ruling() {}, show() {}, roundEnd() { rounds++; }, gameEnd() { ended++; } };
    let table: Table, busy = false; const p = new Practice('easy', (m) => { if (m.t === 'state' || m.t === 'shot' || m.t === 'timeout') table.take(m); else if (m.t === 'pose') table.pose(m.pose, m.aim); }, { name: 'Me', skin: 'maple', env: 'bar' });
    table = new Table(scene as never, ui as never, p, () => 0); p.start(); let turns = 0, mine = 0, seen = -1; const left: number[] = [];
    const run = async (until: () => boolean) => { for (let i = 0; i < 40_000 && !until(); i++) { await vi.advanceTimersByTimeAsync(100); const st = table.state; if (!st || busy) continue; left.push(st.shotsLeft[0] + st.shotsLeft[1]);
      if (st.phase === 'aiming' && st.turn === table.me && st.nextDiscId * 100 + st.round !== seen) { seen = st.nextDiscId * 100 + st.round; busy = true; turns++; setTimeout(() => { busy = false; if (turns % 9 === 4) { mine++; table.scratch(); table.scratch(); } else table.shoot({ place: 0.1, aim: 0.01 * (turns % 5), power: 0.42 }); }, 300); } } expect(until()).toBe(true); };
    await run(() => table.state?.phase === 'game_end'); const st = table.state!; expect(ended).toBe(1); expect(rounds).toBe(st.history.length); expect(st.history.length).toBeGreaterThanOrEqual(4); expect(mine).toBeGreaterThan(1); expect(tumbles).toBeGreaterThan(0);
    expect(plays + tumbles + mine).toBe(16 * st.history.length); for (let i = 1; i < left.length; i++) expect(left[i] === 16 || left[i - 1]! - left[i]! === 0 || left[i - 1]! - left[i]! === 1).toBe(true); // every disc once: played, or lost in a fall
    const first = st.starter; table.session.rematch(); table.session.rematch(); await run(() => table.state!.phase === 'aiming'); expect(table.state).toMatchObject({ round: 1, shotsLeft: [8, 8] }); void first;
    (p as unknown as { steady: number }).steady = 9; vi.spyOn(Math, 'random').mockReturnValue(0.02); await run(() => falling > 0); table.close(); p.leave(); await vi.advanceTimersByTimeAsync(20_000); expect(vi.getTimerCount()).toBe(0);
  });
});
