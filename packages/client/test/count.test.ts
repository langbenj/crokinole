import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { BOARD, RULES, discValue, scoreRound, type Disc, type GameState, type RoundScore, type Seat } from '@crok/shared';
import type { Lit } from '../src/contracts.ts';
import { View } from '../src/game/view.ts';
import { Count, column, known, verdict } from '../src/ui/count.ts';
import { rows } from '../src/ui/score.ts';

const board: Disc[] = ([[1, 0, .03, .02], [2, 1, -.03, -.05], [3, 0, -.13, .05], [4, 1, .12, .08], [5, 1, .05, -.15], [7, 0, -.2, -.14], [8, 1, .05, .24]] as const).map(([id, owner, x, z]) => ({ id, owner, x, z }));
const score = scoreRound({ board, twenties: [2, 1] }), P = (a: number, b: number): RoundScore => ({ onBoard: [0, 0], twenties: [0, 0], total: [a, b], points: a === b ? [1, 1] : a > b ? [2, 0] : [0, 2] });
const state = (round: number, points: [number, number], history: RoundScore[] = []): GameState => ({ phase: 'round_end', round, starter: 0, turn: 0, shotsLeft: [0, 0], twenties: [0, 0], points, board, nextDiscId: 17, history });

/** Runs a count, hurried after so many ms or never. */
function run(me: Seat, hurryAt?: number, still = false, list = rows(score, board)) {
  const shown: Record<number, { n: [number, number]; done: boolean }> = {}, lit: Array<{ row: number; l: Lit | null }> = [], calls: string[] = []; let row = -1, knocks = 0;
  const c = new Count(list, me, { row(i, n, done) { row = i; shown[i] = { n, done }; }, light: (l) => lit.push({ row, l }), knock: () => { knocks++; }, totals: () => calls.push('totals'), points: () => calls.push('points') }, still);
  c.start(); let ms = c.length + 10; if (hurryAt !== undefined) { vi.advanceTimersByTime(hurryAt); expect(c.hurry()).toBe(true); ms = 20_000; } vi.advanceTimersByTime(ms);
  return { c, shown, lit, calls, knocks: () => knocks };
}
beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });

describe('the count', () => {
  for (const me of [0, 1] as Seat[]) test(`cut short at any moment it ends exactly like a whole one, seat ${me}`, () => {
    const whole = run(me); expect(whole.calls).toEqual(['totals', 'points']); expect(whole.lit.at(-1)!.l).toBeNull(); expect(whole.c.hurry()).toBe(false);
    for (let at = 0; at < whole.c.length; at += 137) { const cut = run(me, at); expect(cut.shown).toEqual(whole.shown); expect(cut.calls).toEqual(whole.calls); expect(cut.lit.at(-1)!.l).toBeNull(); expect(cut.c.hurry()).toBe(false); expect(cut.calls).toEqual(whole.calls); }
  });
  test('each row lights its own discs and no others, and ends on the official numbers', () => {
    const list = rows(score, board), r = run(0); list.forEach((q, i) => {
      expect(r.shown[i]).toEqual({ n: q.n, done: true }); const last = r.lit.filter((x) => x.row === i && x.l).at(-1)?.l ?? null;
      if (q.each === 20) expect(last).toEqual({ ids: [], trays: score.twenties });
      else { const want = board.filter((d) => discValue(d) === q.each).map((d) => d.id).sort(); expect([...(last?.ids ?? [])].sort()).toEqual(want); if (last) expect(last.trays).toEqual([0, 0]); }
    });
  });
  test('one knock for every disc', () => { expect(run(0).knocks()).toBe(board.length + 3 + 1 /* the totals */); });
  test('without movement the rows come whole', () => { const r = run(0, undefined, true); expect(r.shown).toEqual(run(0).shown); expect(r.lit.filter((x) => x.l)).toHaveLength(4); });
  test('the longest one leaves time to read before the next round', () => {
    const full: Disc[] = Array.from({ length: 16 }, (_, i) => ({ id: i + 1, owner: (i % 2) as Seat, x: 0.15 * Math.cos(i * 0.39), z: 0.15 * Math.sin(i * 0.39) })), l = rows(scoreRound({ board: full, twenties: [0, 0] }), full);
    expect(run(0, undefined, false, l).c.length).toBeLessThan(RULES.roundPauseMs - 2500);
  });
  test('a board that does not add up is counted in one honest line', () => { const l = rows({ ...score, onBoard: [99, 5] }, board); expect(l.map((r) => r.label)).toEqual(['Twenties', 'On the board']); expect(run(0, undefined, false, l).shown[1]).toEqual({ n: [99, 5], done: true }); });
});

describe('whose column', () => {
  test('mine is You, with my name if I have one', () => { expect(column(['Ben', 'Ray'], 0, 0)).toEqual(['You', 'Ben']); expect(column(['Ray', 'Ben'], 1, 1)).toEqual(['You', 'Ben']); expect(column(['Guest', 'Ray'], 0, 0)).toEqual(['You', '']); });
  test('his is his name', () => { expect(column(['Ben', 'Ray'], 0, 1)).toEqual(['Ray', '']); expect(column(['Guest', 'Ben'], 1, 0)).toEqual(['Guest', '']); });
});

describe('what it comes to', () => {
  test('in the middle of a match', () => { expect(verdict(P(50, 20), state(1, [2, 0]), 0, 'Ray')).toBe('You take the round and 2 points.'); expect(verdict(P(50, 20), state(1, [2, 0]), 1, 'Ben')).toBe('Ben takes the round and 2 points.'); expect(verdict(P(30, 30), state(2, [3, 1]), 0, 'Ray')).toBe('The round is a tie: 1 point each.'); });
  test('the round that decides the match says so, a tied one too', () => { expect(verdict(P(50, 20), state(4, [5, 3]), 0, 'Ray')).toMatch(/You win the match\.$/); expect(verdict(P(50, 20), state(4, [3, 5]), 0, 'Ray')).toMatch(/^You take the round.*\nRay wins the match\.$/); expect(verdict(P(30, 30), state(4, [5, 3]), 1, 'Ben')).toMatch(/tie.*\nBen wins the match\.$/); });
  test('level after four: a tie-break; level after the last tie-break: the twenties, or a draw', () => {
    expect(verdict(P(50, 20), state(4, [4, 4]), 0, 'Ray')).toMatch(/a tie-break comes next\.$/); const t = (a: number, b: number): RoundScore[] => [{ ...P(0, 0), twenties: [a, b] }];
    expect(verdict(P(30, 30), state(7, [7, 7], t(3, 1)), 0, 'Ray')).toMatch(/You win the match on twenties\.$/); expect(verdict(P(30, 30), state(7, [7, 7], t(2, 2)), 0, 'Ray')).toMatch(/The match is a draw\.$/);
  });
});

describe('the board beside the count', () => {
  for (const [w, h, left, bottom] of [[960, 540, 330, 0], [1920, 1080, 640, 0], [844, 390, 330, 0]] as const) test(`all of it and both trays are clear of the panel at ${w} by ${h}`, () => {
    const v = new View(); v.resize(w, h); v.covered = { left, bottom }; const pose = { side: 0, forward: 0, rise: 0, yaw: 0 }; for (let i = 0; i < 90; i++) v.update(1 / 30, pose); v.overTo = 1; for (let i = 0; i < 90; i++) v.update(1 / 30, pose);
    const R = BOARD.surfaceR + BOARD.ditchWidth + BOARD.railWidth, at = (r: number, a: number, y: number) => { const q = v.project(Math.sin(a) * r, y, Math.cos(a) * r); expect(q.x).toBeGreaterThan(left); expect(q.x).toBeLessThan(w); expect(q.y).toBeGreaterThan(0); expect(q.y).toBeLessThan(h - bottom); };
    for (let a = 0; a < 6.3; a += 0.1) at(R, a, 0.02); for (const a of [0.70, 1.02]) for (const s of [0, Math.PI]) at(0.511, a + s, -0.045);
    v.overTo = 0; for (let i = 0; i < 90; i++) v.update(1 / 30, pose); const b = new View(); b.resize(w, h); for (let i = 0; i < 180; i++) b.update(1 / 30, pose); expect(v.cam.position.distanceTo(b.cam.position)).toBeLessThan(1e-3); expect(v.cam.fov).toBeCloseTo(b.cam.fov, 3);
  });
});

test('on an upright phone nothing moves for the count, and the strip that counts leaves the board in sight', () => {
  for (const [w, h] of [[390, 760], [360, 640], [412, 915]] as const) { const v = new View(); v.resize(w, h); v.play = { ...v.play, id: 2 }; const pose = { side: 0, forward: 0, rise: 0, yaw: 0 }; for (let i = 0; i < 180; i++) v.update(1 / 30, pose); expect(v.upright).toBe(true);
    const R = BOARD.surfaceR; for (let a = 0; a < 6.3; a += 0.1) expect(v.project(Math.sin(a) * R, 0, Math.cos(a) * R).y).toBeLessThan(h - 106); }
});

test('the table tells the new match score only when the count has come to it', () => {
  const R = P(45, 40), end = state(2, [3, 1], [P(1, 1), R]); expect(known(end, 0)).toEqual([1, 1]); expect(known(end, 1)).toEqual([1, 1]); expect(known(end, 2)).toEqual([3, 1]);
  expect(known({ ...end, phase: 'aiming' }, 0)).toEqual([3, 1]); expect(known({ ...end, phase: 'game_end' }, 0)).toEqual([3, 1]);
});
