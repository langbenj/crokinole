import { describe, expect, test } from 'vitest';
import {
  HEAD_REST, LEAN, PLAYERS, applyShot, chooseShot, clampPose, headTransform, judge, newGame, nextRound, openTo, resolveShot, seatEffort, simulate, speedToPower, think, type Disc, type GameState, type Pose, type Ruling,
} from '../src/index.ts';
import { lcg } from './util.ts';

describe('one-cheek rule', () => {
  test('hostile poses end inside the limits', () => {
    const bad = [NaN, Infinity, -Infinity, 1e308, -1e308, -5, 5, 0.7, undefined, null, 'x', {}] as unknown as number[], rnd = lcg(4), pick = () => bad[Math.floor(rnd() * bad.length)]!;
    for (let k = 0; k < 3000; k++) {
      const p = clampPose({ side: pick(), forward: pick(), rise: pick(), yaw: pick() });
      expect(Object.values(p).every(Number.isFinite)).toBe(true);
      expect(p.forward).toBeGreaterThanOrEqual(0); expect(p.rise).toBeGreaterThanOrEqual(0);
      expect(Math.hypot(p.side, p.forward, p.rise, p.yaw)).toBeLessThanOrEqual(1);
      const q = clampPose(p); for (const key of ['side', 'forward', 'rise', 'yaw'] as const) expect(q[key]).toBeCloseTo(p[key], 9);
      const h = headTransform({ side: pick(), forward: pick(), rise: pick(), yaw: pick() });
      expect(Math.abs(h.x)).toBeLessThanOrEqual(LEAN.side); expect(Math.abs(h.yaw)).toBeLessThanOrEqual(LEAN.yaw);
      expect(h.y).toBeGreaterThanOrEqual(HEAD_REST.y); expect(h.y).toBeLessThanOrEqual(HEAD_REST.y + LEAN.rise);
      expect(h.z).toBeGreaterThanOrEqual(HEAD_REST.z - LEAN.forward); expect(h.z).toBeLessThanOrEqual(HEAD_REST.z);
    }
    for (const junk of [undefined, null, 7, 'x', []] as unknown as Pose[]) expect(clampPose(junk)).toEqual({ side: 0, forward: 0, rise: 0, yaw: 0 });
  });
  test('one axis reaches its full range, all together do not', () => {
    expect(headTransform({ side: 1, forward: 0, rise: 0, yaw: 0 })).toMatchObject({ x: LEAN.side, y: HEAD_REST.y, z: HEAD_REST.z });
    const p = clampPose({ side: 1, forward: 1, rise: 0, yaw: 0 }); expect(p.side).toBeCloseTo(Math.SQRT1_2, 9); expect(p.forward).toBeCloseTo(p.side, 12);
    expect(seatEffort({ side: 0, forward: 0, rise: 0, yaw: 0 })).toBe(0); expect(seatEffort({ side: -0.5, forward: 0, rise: 0, yaw: 0 })).toBe(0.5); expect(seatEffort({ side: 9, forward: 9, rise: 9, yaw: 9 })).toBeCloseTo(1, 9);
  });
});

describe('bot', () => {
  const play = (a: 'easy' | 'medium' | 'hard', b: 'easy' | 'medium' | 'hard', seed: number): GameState => {
    const rnd = lcg(seed); let s = newGame(0);
    while (s.phase !== 'game_end') {
      if (s.phase === 'round_end') { s = nextRound(s); continue; }
      const seat = s.turn, shot = chooseShot(s, seat, seat === 0 ? a : b, rnd);
      expect(resolveShot(s.board, seat, shot)).toEqual(shot);
      s = applyShot(s, shot).state;
      expect(s.board.length).toBeLessThanOrEqual(16);
    }
    return s;
  };
  test('plays a whole game, the same one from the same random numbers', () => {
    const a = play('medium', 'easy', 12); expect(a.phase).toBe('game_end'); expect(a.history.length).toBeGreaterThanOrEqual(4); expect(a.history.length).toBeLessThanOrEqual(7);
    expect(play('medium', 'easy', 12)).toEqual(a);
  }, 60_000);
  test('hard outscores easy over ten games', () => { // one game proves nothing: she misses as often as Ray
    let t = 0; for (let g = 0; g < 10; g++) t += play('hard', 'easy', 5 + g * 7).history.reduce((q, h) => q + h.total[0] - h.total[1], 0); expect(t).toBeGreaterThan(0);
  }, 60_000);
  test('odd random sources do no harm', () => { for (const v of [0, 0.999999999, 0.5]) expect(Object.values(chooseShot(newGame(1), 1, 'hard', () => v)).every(Number.isFinite)).toBe(true); });
  // Boards as seat 0 sees them, from +z. What is meant is looked at, not what the hand makes of it.
  const at = (id: number, owner: 0 | 1, x: number, z: number): Disc => ({ id, owner, x, z }), ID = 20;
  const board = (discs: Disc[], shotsLeft: [number, number], twenties: [number, number] = [0, 0]): GameState => ({ ...newGame(0), board: discs, shotsLeft, twenties, nextDiscId: ID });
  const meant = (s: GameState, level: 'easy' | 'medium' | 'hard', n = 40): Array<{ kind: string; r: Ruling }> => Array.from({ length: n }, (_, i) => {
    const p = think(s, 0, level, lcg(50 + i * 31)); return { kind: p.kind, r: judge(s.board, 0, ID, simulate(s.board, 0, { place: p.place, aim: p.aim, power: speedToPower(p.speed) }, ID)) };
  });
  test('goes for the hole on an open board, softly enough that a longer or shorter one stays in the fifteen', () => {
    for (const l of ['easy', 'medium', 'hard'] as const) expect(meant(board([], [8, 8]), l).filter((m) => m.r.twenties[0] === 1).length).toBeGreaterThanOrEqual(38);
    const p = think(board([], [8, 8]), 0, 'hard', lcg(3)); for (const e of [0.93, 1.05]) expect(judge([], 0, ID, simulate([], 0, { place: p.place, aim: p.aim + 0.05, power: speedToPower(p.speed * e) }, ID)).valid).toBe(true);
  });
  test('Vera takes a disc off and ends up behind a peg', () => {
    const all = meant(board([at(1, 1, -0.05, 0.12)], [4, 4]), 'hard'), left = all.map((m) => ({ b: m.r.board, d: m.r.board.find((d) => d.id === ID) })).filter((m) => m.d);
    expect(all.filter((m) => !m.r.board.some((d) => d.owner === 1)).length).toBeGreaterThanOrEqual(28); expect(left.length).toBeGreaterThanOrEqual(30);
    expect(left.reduce((n, m) => n + openTo(m.b, m.d!, 1), 0) / left.length).toBeLessThan(0.2);
  });
  test('a peg in front hides a disc, open board does not', () => {
    const open = at(1, 0, 0, -0.17), hid = at(2, 0, -0.05, 0.12); expect(openTo([open], open, 1)).toBeGreaterThan(0.8); for (let id = 0; id < 8; id++) expect(openTo([{ ...hid, id }], { ...hid, id }, 1)).toBeLessThan(0.2); // whatever its number: pegs have the same ones
  });
  test('ahead with one shot to come, Vera often peels and leaves nothing to shoot at', () => {
    const s = board([at(1, 0, 0.05, 0.03), at(2, 1, -0.1, -0.12)], [1, 1], [1, 0]), all = meant(s, 'hard');
    expect(all.filter((m) => m.kind === 'peel').length).toBeGreaterThanOrEqual(12); expect(all.filter((m) => m.r.board.some((d) => d.owner === 1)).length).toBeLessThanOrEqual(12);
  });
  test('Vera has nearly Ray\'s hand, and a 20 makes her next one harder', () => { const { easy, medium: r, hard: v } = PLAYERS; for (const k of ['aimSd', 'powerSd', 'flub'] as const) { expect(v[k]).toBeLessThan(r[k]); expect(v[k]).toBeGreaterThan(r[k] * 0.88); } expect(v.nerves).toBeGreaterThan(0); expect(easy.aimSd).toBeGreaterThan(r.aimSd); });
});
