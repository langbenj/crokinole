import { describe, expect, test } from 'vitest';
import {
  HEAD_REST, LEAN, applyShot, chooseShot, clampPose, headTransform, newGame, nextRound, resolveShot, seatEffort, type GameState, type Pose,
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
  test('hard outscores easy', () => {
    const s = play('hard', 'easy', 5), t = s.history.reduce((q, h) => q + h.total[0] - h.total[1], 0); expect(t).toBeGreaterThan(0); expect(s.winner).toBe(0);
  }, 60_000);
  test('odd random sources do no harm', () => { for (const v of [0, 0.999999999, 0.5]) expect(Object.values(chooseShot(newGame(1), 1, 'hard', () => v)).every(Number.isFinite)).toBe(true); });
});
