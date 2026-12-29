import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { applyShot, type Disc, type GameState, type Ruling, type Seat, type Shot } from '../src/game/core.ts';
import { HOLD, Table, timeoutWords, verdictWords } from '../src/game/table.ts';
import { Marks } from '../src/game/marks.ts';

const BOTH: Disc[] = [{ id: 4, owner: 0, x: 0.118, z: 0.075 }, { id: 6, owner: 0, x: 0.1, z: 0.13 }, { id: 9, owner: 1, x: -0.12, z: -0.09 }, { id: 7, owner: 1, x: -0.1, z: -0.15 }];
const state = (turn: Seat, board = BOTH, left: [number, number] = [5, 5]): GameState => ({ phase: 'aiming', round: 1, starter: 1, turn, shotsLeft: left, twenties: [0, 0], points: [0, 0], board, nextDiscId: 10, history: [] });
/** Misses all of the other side's discs and moves one of its own; and a weak one onto an open board. */
const MISS: Shot = { place: 0.05, aim: 0.21, power: 0.36 }, WEAK: Shot = { place: 0, aim: 0, power: 0.2 };

beforeEach(() => { vi.stubGlobal('window', globalThis); vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
function sit(st: GameState, me: Seat = 0, names: [string, string] = ['Claude', 'Ray']) {
  const said: Array<[string | null, Seat?]> = [], turns: boolean[] = [], plays: Array<() => void> = [], ends: string[] = [];
  const scene = { setTurn: (m: boolean) => turns.push(m), setOpponent() {}, setTally() {}, setBoard() {}, celebrate() {}, showScoring: async () => {}, play: () => new Promise<void>((ok) => plays.push(ok)) };
  const ui = { hud() {}, ruling: (t: string | null, who?: Seat) => said.push([t, who]), show() {}, roundEnd: () => ends.push('round'), gameEnd() {} };
  const t = new Table(scene as never, ui as never, { online: true, shot() {} } as never, () => 0); t.me = me; t.names = names; let seq = 1, now = st;
  const say = (m: object) => t.take({ deadline: 5, serverNow: 0, seq: ++seq, ...m } as never); say({ t: 'state', state: st }); turns.length = 0;
  const shoot = (shot: Shot) => { const seat = now.turn, r = applyShot(now, shot); now = r.state; say({ t: 'shot', seat, shot, ruling: r.ruling, state: r.state }); return r.ruling; };
  const rest = async () => { await vi.advanceTimersByTimeAsync(0); plays.shift()!(); await vi.advanceTimersByTimeAsync(0); };
  return { t, said, turns, plays, ends, shoot, say, rest, last: () => said.filter(([x]) => x).at(-1), get now() { return now; } };
}

describe('what is said after a bad shot', () => {
  test('mine: that it was me, whose disc I missed, and what else comes off', async () => {
    const q = sit(state(0)), r = q.shoot(MISS); expect(r.reason).toBe('missed_opponent'); expect(r.removed.length).toBe(2); await q.rest();
    expect(q.last()).toEqual(['You did not touch one of Ray’s discs.\nYour shot comes off, and so does the disc it moved.', 0]);
  });
  test('the other player’s: by his own name, whatever it is, from either chair', async () => {
    const a = sit(state(1)); a.shoot(MISS); await a.rest(); expect(a.last()).toEqual(['Ray did not touch one of your discs.\nThe shot comes off, and so does the disc it moved.', 1]);
    const b = sit(state(0), 1, ['Aunt <b>Jo</b>', 'Ben']); b.shoot(MISS); await b.rest(); expect(b.last()![0]).toMatch(/^Aunt <b>Jo<\/b> did not touch one of your discs\.\nThe shot comes off/); expect(b.last()![1]).toBe(0);
  });
  test('an open board: the center ring', async () => {
    const own = [{ id: 4, owner: 0 as Seat, x: 0.2, z: -0.1 }], a = sit(state(0, own)), r = a.shoot(WEAK); expect(r.reason).toBe('not_in_fifteen'); await a.rest();
    expect(a.last()).toEqual(['With none of Ray’s discs on the board, your shot must stay in the center ring.\nIt comes off.', 0]);
    const b = sit(state(1, [])); b.shoot(WEAK); await b.rest(); expect(b.last()).toEqual(['With none of your discs on the board, Ray’s shot must stay in the center ring.\nIt comes off.', 1]);
  });
  test('it goes by the ruling alone, and names nobody he or she', () => {
    const r = (removed: number[]): Ruling => ({ valid: false, reason: 'missed_opponent', board: [], removed, twenties: [0, 0] });
    expect(verdictWords(r([10]), 10, true, 'Sam')).toMatch(/Your shot comes off\.$/); expect(verdictWords(r([]), 10, true, 'Sam')).toMatch(/Your shot comes off\.$/);
    expect(verdictWords(r([4, 6, 10]), 10, false, 'Sam')).toMatch(/so do the discs it moved\.$/); expect(verdictWords(r([4]), 10, false, 'Sam')).toMatch(/so does the disc it moved\.$/);
    for (const mine of [true, false]) for (const t of [verdictWords(r([4]), 10, mine, 'Sam'), verdictWords({ ...r([4]), reason: 'not_in_fifteen' }, 10, mine, 'Sam'), timeoutWords(mine, 'Sam')]) { expect(t).toContain(t === timeoutWords(true, 'Sam') ? 'Your' : 'Sam'); expect(t).not.toMatch(/\b(he|she|his|her|him)\b/i); }
  });
});

describe('how long a ruling takes', () => {
  test('my turn is ready the moment his discs are at rest, with the message still up', async () => {
    const q = sit(state(1)); q.shoot(MISS); await vi.advanceTimersByTimeAsync(0); expect(q.turns).toEqual([]);
    await q.rest(); expect(q.turns).toEqual([true]); expect(q.said.at(-1)![0]).toMatch(/^Ray did not/); await vi.advanceTimersByTimeAsync(3000); expect(q.said.at(-1)![0]).toMatch(/^Ray did not/); await vi.advanceTimersByTimeAsync(2000); expect(q.said.at(-1)![0]).toBeNull();
  });
  test('after my own bad shot the turn goes over within two seconds', async () => {
    expect(HOLD).toBeLessThanOrEqual(2000); const q = sit(state(0)); q.shoot(MISS); await q.rest(); expect(q.last()![0]).toMatch(/^You did not/); expect(q.turns).toEqual([]);
    await vi.advanceTimersByTimeAsync(HOLD - 50); expect(q.turns).toEqual([]); await vi.advanceTimersByTimeAsync(60); expect(q.turns).toEqual([false]);
  });
  test('and at once when he has already shot, so my next turn loses nothing', async () => {
    const q = sit(state(0)); q.shoot(MISS); await q.rest(); await vi.advanceTimersByTimeAsync(300); expect(q.plays.length).toBe(0); q.shoot(MISS); await vi.advanceTimersByTimeAsync(0);
    expect(q.turns).toEqual([false]); expect(q.plays.length).toBe(1); await q.rest(); expect(q.turns).toEqual([false, true]);
  });
  test('a good shot waits for nothing', async () => { const q = sit(state(0)); const r = q.shoot({ place: 0, aim: 0.42, power: 0.6 }); await q.rest(); if (r.valid) expect(q.turns).toEqual([false]); else expect(q.turns).toEqual([]); });
  test('the last shot of a round is ruled on before the count, and leaving ends the wait', async () => {
    const q = sit(state(0, BOTH, [1, 0])); q.shoot(MISS); await q.rest(); expect(q.ends).toEqual([]); await vi.advanceTimersByTimeAsync(HOLD); expect(q.ends).toEqual(['round']);
    const p = sit(state(0)); p.shoot(MISS); await p.rest(); p.t.close(); p.turns.length = 0; await vi.advanceTimersByTimeAsync(5000); expect(p.turns).toEqual([]);
  });
});

test('a mark stays until its disc is lifted, then goes', () => {
  const m = new Marks({ value: 1 }), a = new THREE.Object3D(), b = new THREE.Object3D(); a.position.set(0.1, 0, 0.2); m.on(a); m.on(b); expect(m.count).toBe(2); expect(m.root.children[0]!.position.x).toBe(0.1);
  for (let i = 0; i < 60; i++) m.update(1 / 60); expect(m.root.children.length).toBe(2); m.off(a); expect(m.count).toBe(1); for (let i = 0; i < 30; i++) m.update(1 / 60); expect(m.root.children.length).toBe(1);
});
