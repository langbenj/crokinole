import { describe, expect, test } from 'vitest';
import {
  BOARD, DISC, RULES, applyShot, applyTimeout, discValue, forfeit, gameTwenties, judge, newGame, nextRound, scoreRound, simulate, speedToPower,
  type Disc, type GameState, type RoundScore, type Seat, type SimResult,
} from '../src/index.ts';

const R = DISC.r;
const at = (id: number, owner: Seat, x: number, z = 0): Disc => ({ id, owner, x, z });
const sim = (p: Partial<SimResult>): SimResult => ({ rest: [], sunk: [], ditched: [], contacts: [], events: [], trajectory: { fps: 60, frames: 0, discs: {} }, duration: 0, ...p });
const S = 99;

describe('value of a disc', () => {
  test('lowest region touched', () => {
    expect(discValue({ x: 0, z: BOARD.line15R - R - 1e-5 })).toBe(15);
    expect(discValue({ x: 0, z: BOARD.line15R - R + 1e-9 })).toBe(10);
    expect(discValue({ x: 0, z: BOARD.line15R })).toBe(10);
    expect(discValue({ x: BOARD.line10R - R - 1e-5, z: 0 })).toBe(10);
    expect(discValue({ x: BOARD.line10R - R + 1e-9, z: 0 })).toBe(5);
    expect(discValue({ x: 0, z: -(BOARD.outerLineR - R - 1e-5) })).toBe(5);
    expect(discValue({ x: 0, z: BOARD.outerLineR - R + 1e-9 })).toBe(0);
  });
});

describe('an opposing disc is on the board', () => {
  const before = [at(1, 1, 0.1), at(2, 0, 0.2), at(3, 0, 0, 0.2), at(4, 1, -0.2)];
  test('direct contact is valid', () => {
    const r = judge(before, 0, S, sim({ rest: [...before, at(S, 0, 0.05)], contacts: [[S, 1]] }));
    expect(r).toMatchObject({ valid: true, removed: [], twenties: [0, 0] }); expect(r.reason).toBeUndefined(); expect(r.board).toHaveLength(5);
  });
  test('contact through a chain of own discs is valid', () => {
    expect(judge(before, 0, S, sim({ rest: before, contacts: [[S, 2], [2, 3], [3, 4]] })).valid).toBe(true);
    expect(judge(before, 0, S, sim({ rest: before, contacts: [[S, 2], [1, 2]] })).valid).toBe(true);
  });
  test('no contact: shooting disc comes off, others stay', () => {
    const r = judge(before, 0, S, sim({ rest: [...before, at(S, 0, 0.02)] }));
    expect(r).toMatchObject({ valid: false, reason: 'missed_opponent', removed: [S] }); expect(r.board).toEqual(before);
  });
  test('only own discs struck: they all come off, also the ones struck in turn', () => {
    const r = judge(before, 0, S, sim({ rest: [...before, at(S, 0, 0.25)], contacts: [[S, 2], [2, 3]] }));
    expect(r.removed.sort((a, b) => a - b)).toEqual([2, 3, S]); expect(r.board.map((d) => d.id)).toEqual([1, 4]);
  });
  test('an invalid twenty does not count, neither the shooter\'s nor a struck disc\'s', () => {
    expect(judge(before, 0, S, sim({ rest: before, sunk: [S] }))).toMatchObject({ valid: false, twenties: [0, 0] });
    expect(judge(before, 0, S, sim({ rest: [before[0]!, before[2]!, before[3]!], sunk: [2], contacts: [[S, 2]] })).twenties).toEqual([0, 0]);
  });
  test('a valid twenty counts; an opposing disc knocked in counts for its owner', () => {
    expect(judge(before, 0, S, sim({ rest: before, sunk: [S], contacts: [[S, 1]] })).twenties).toEqual([1, 0]);
    expect(judge(before, 0, S, sim({ rest: [], sunk: [1], contacts: [[S, 1]] })).twenties).toEqual([0, 1]);
    expect(judge(before, 1, S, sim({ rest: [], sunk: [2, S], contacts: [[S, 2]] })).twenties).toEqual([1, 1]);
  });
  test('shooter and struck disc both leaving is valid and removes nothing more', () => {
    expect(judge(before, 0, S, sim({ rest: before.slice(1), ditched: [1, S], contacts: [[S, 1]] }))).toMatchObject({ valid: true, removed: [], twenties: [0, 0], board: before.slice(1) });
  });
  test('an own disc sunk on a valid shot counts even when the shooter leaves', () => {
    expect(judge(before, 0, S, sim({ rest: [before[0]!], sunk: [2], ditched: [S], contacts: [[S, 2], [2, 1]] })).twenties).toEqual([1, 0]);
  });
  test('a whole state may be passed instead of a board', () => {
    expect(judge({ ...newGame(0), board: before }, 0, S, sim({ contacts: [[S, 1]] })).valid).toBe(true);
  });
});

describe('no opposing disc on the board', () => {
  const inside = BOARD.line15R + R;
  test('touching the 15 line is enough, a hair outside is not', () => {
    expect(judge([], 0, S, sim({ rest: [at(S, 0, inside)] })).valid).toBe(true);
    expect(judge([], 0, S, sim({ rest: [at(S, 0, inside + 1e-5)] }))).toMatchObject({ valid: false, reason: 'not_in_fifteen', removed: [S], board: [] });
  });
  test('a twenty counts', () => { expect(judge([], 1, S, sim({ sunk: [S] }))).toMatchObject({ valid: true, twenties: [0, 1] }); });
  test('an own disc struck into the fifteen will do; one that was already there and not struck will not', () => {
    const own = [at(1, 0, 0.18), at(2, 0, 0.05)];
    expect(judge(own, 0, S, sim({ rest: [at(1, 0, 0.1), own[1]!, at(S, 0, 0.25)], contacts: [[S, 1]] })).valid).toBe(true);
    const r = judge(own, 0, S, sim({ rest: [...own, at(S, 0, 0.25)] }));
    expect(r.valid).toBe(false); expect(r.board).toEqual(own);
  });
  test('ditched shot is invalid and leaves nothing to remove', () => { expect(judge([], 0, S, sim({ ditched: [S] }))).toMatchObject({ valid: false, removed: [] }); });
});

test('rules and physics together', () => {
  const foe = at(1, 1, 0, 0.15);
  let s: GameState = { ...newGame(0), board: [foe], nextDiscId: 5 };
  const hit = applyShot(s, { place: 0, aim: 0, power: speedToPower(2) });
  expect(hit.ruling.valid).toBe(true); expect(hit.sim).toEqual(simulate([foe], 0, { place: 0, aim: 0, power: speedToPower(2) }, 5));
  const miss = applyShot(s, { place: 0, aim: 0.3, power: 0.2 });
  expect(miss.ruling).toMatchObject({ valid: false, reason: 'missed_opponent', removed: [5] }); expect(miss.state.board).toEqual([foe]);
  s = newGame(0);
  const twenty = applyShot(s, { place: 0, aim: 0, power: speedToPower(1.25) });
  expect(twenty.ruling.twenties).toEqual([1, 0]); expect(twenty.state.twenties).toEqual([1, 0]); expect(twenty.state.board).toEqual([]);
  expect(s).toEqual(newGame(0)); // inputs are not modified
});

describe('the course of a game', () => {
  const playOut = (s: GameState): GameState => { while (s.phase === 'aiming') s = applyTimeout(s); return s; };
  test('eight discs each, turns alternate, a timeout loses the disc', () => {
    let s = newGame(1); const turns: Seat[] = [];
    while (s.phase === 'aiming') { turns.push(s.turn); s = applyTimeout(s); }
    expect(turns).toHaveLength(16); expect(turns.every((t, i) => t === ((1 + i) % 2))).toBe(true);
    expect(s).toMatchObject({ phase: 'round_end', shotsLeft: [0, 0], points: [1, 1], board: [] });
    expect(() => applyTimeout(s)).toThrow(); expect(() => applyShot(s, { place: 0, aim: 0, power: 0 })).toThrow();
  });
  test('round score: board plus twenties, two points for the win, one each for a tie', () => {
    const board = [at(1, 0, 0.05), at(2, 0, 0.15), at(3, 1, 0.25), at(4, 1, 0, 0.08)];
    expect(scoreRound({ board, twenties: [0, 1] })).toEqual<RoundScore>({ onBoard: [25, 20], twenties: [0, 1], total: [25, 40], points: [0, 2] });
    expect(scoreRound({ board, twenties: [1, 0] }).points).toEqual([2, 0]);
    expect(scoreRound({ board: [], twenties: [2, 2] })).toMatchObject({ total: [40, 40], points: [1, 1] });
  });
  test('the last disc of a round timing out still ends and scores it; the last shot may decide it', () => {
    const last: GameState = { ...newGame(0), turn: 1, shotsLeft: [0, 1], board: [at(1, 0, 0.05)], nextDiscId: 16 };
    const out = applyTimeout(last); expect(out).toMatchObject({ phase: 'round_end', shotsLeft: [0, 0], points: [2, 0] }); expect(out.history).toHaveLength(1);
    const sunk = applyShot({ ...last, board: [] }, { place: 0, aim: 0, power: speedToPower(1.2) }).state;
    expect(sunk).toMatchObject({ phase: 'round_end', twenties: [0, 1], points: [0, 2] });
  });
  test('starter alternates; the board and twenties are cleared; history grows', () => {
    let s = playOut({ ...newGame(0), twenties: [1, 0] });
    expect(s.points).toEqual([2, 0]); expect(s.history).toHaveLength(1);
    s = nextRound(s); expect(s).toMatchObject({ phase: 'aiming', round: 2, starter: 1, turn: 1, twenties: [0, 0], board: [], shotsLeft: [8, 8], points: [2, 0] });
    expect(() => nextRound(s)).toThrow();
    s = nextRound(playOut(s)); expect(s.starter).toBe(0);
  });
  test('four rounds, then the leader wins', () => {
    let s = newGame(0);
    for (let r = 1; r <= RULES.roundsPerGame; r++) { expect(s.round).toBe(r); s = playOut(r === 2 ? { ...s, twenties: [0, 3] } : s); s = nextRound(s); }
    expect(s).toMatchObject({ phase: 'game_end', winner: 1, endReason: 'points', points: [3, 5] });
  });
  const level = (last: (s: GameState) => GameState): GameState => { let s = newGame(0); while (s.phase !== 'game_end') s = s.phase === 'round_end' ? nextRound(s) : playOut(last(s)); return s; };
  test('level after four rounds: tie-break rounds until someone leads', () => {
    const s = level((q) => (q.round === 6 ? { ...q, twenties: [1, 0] } : q)); expect(s).toMatchObject({ round: 6, winner: 0 });
  });
  test('still level after three tie-break rounds: most twenties in the game, else a draw', () => {
    const w = level((q) => (q.round === 2 ? { ...q, twenties: [0, 1], board: [at(1, 0, 0.05), at(2, 0, 0.25)] } : q));
    expect(w).toMatchObject({ round: 7, winner: 1, endReason: 'points', points: [7, 7] }); expect(gameTwenties(w)).toEqual([0, 1]);
    const d = level((q) => q); expect(d).toMatchObject({ phase: 'game_end', round: 7, endReason: 'points' }); expect(d.winner).toBeUndefined();
  });
  test('forfeit', () => { expect(forfeit(newGame(0), 0)).toMatchObject({ phase: 'game_end', winner: 1, endReason: 'forfeit' }); });
});
