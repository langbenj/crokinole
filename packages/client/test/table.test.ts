import { describe, expect, test, vi } from 'vitest';
import { applyShot, newGame, type GameState, type ServerMsg, type Shot } from '../src/game/core.ts';
import { Table } from '../src/game/table.ts';

/** The player's own shot must be shown once, all the way to its end, however fast the answer comes. */
function setup(answer: 'at once' | 'later') {
  const plays: Array<{ seat: number; cut: boolean; end: () => void }> = []; let live: (typeof plays)[number] | null = null;
  const cutLive = () => { if (live) { live.cut = true; live.end(); live = null; } };
  const scene = { setTurn() {}, setOpponent() {}, setTally() {}, showScoring: async () => {}, celebrate() {}, setBoard: cutLive,
    play: (_b: unknown, seat: number) => { cutLive(); return new Promise<void>((ok) => { const p = { seat, cut: false, end: ok }; plays.push(p); live = p; setTimeout(() => { if (live === p) { live = null; ok(); } }, 1500); }); } };
  const ui = { hud() {}, ruling() {}, show() {}, roundEnd() {}, gameEnd() {} };
  let state: GameState = newGame(0); let table!: Table;
  const session = { online: false, shot: (seq: number, shot: Shot) => { const r = applyShot(state, shot); state = r.state; const m = { t: 'shot', seq: seq + 1, seat: 0, shot, ruling: r.ruling, state, deadline: null, serverNow: 0 } as ServerMsg; if (answer === 'at once') table.take(m as never); else setTimeout(() => table.take(m as never), 80); } };
  table = new Table(scene as never, ui as never, session as never, () => 0);
  table.take({ t: 'state', seq: 1, state, deadline: null, serverNow: 0 });
  return { table, plays };
}
describe('my own shot', () => {
  for (const answer of ['at once', 'later'] as const) test(`is played once and to the end when the answer comes ${answer}`, async () => {
    vi.stubGlobal('window', globalThis); vi.useFakeTimers();
    const { table, plays } = setup(answer); await vi.advanceTimersByTimeAsync(10);
    table.shoot({ place: 0, aim: 0, power: 0.4 }); await vi.advanceTimersByTimeAsync(3000);
    expect(plays.length).toBe(1); expect(plays[0]!.cut).toBe(false); expect(table.state!.shotsLeft[0]).toBe(7); vi.useRealTimers();
  });
});

/** A table with a server that says only what the test makes it say. */
function quiet(turn: 0 | 1 = 0) {
  const turns: Array<[boolean, number | null]> = [], aims: unknown[] = [], sent: Array<[string, number]> = [], plays: Array<() => void> = [], falls: Array<() => void> = [];
  const scene = { setTurn: (m: boolean, id: number | null) => turns.push([m, id]), setOpponent: (o: { aim?: unknown }) => { if ('aim' in o) aims.push(o.aim); }, setTally() {}, showScoring: async () => {}, celebrate() {}, setBoard() {}, tumble: () => new Promise<void>((ok) => falls.push(ok)), play: () => new Promise<void>((ok) => plays.push(ok)) };
  const ui = { hud() {}, ruling() {}, show() {}, roundEnd() {}, gameEnd() {} }, session = { online: true, shot: (seq: number) => sent.push(['shot', seq]), scratch: (seq: number) => sent.push(['scratch', seq]) };
  const table = new Table(scene as never, ui as never, session as never, () => 0), state = newGame(turn);
  const say = (m: object) => table.take({ deadline: 5, serverNow: 0, ...m } as never), again = () => say({ t: 'state', seq: 4, state }); vi.stubGlobal('window', globalThis); again();
  return { table, state, turns, aims, sent, plays, falls, say, again };
}
const settled = () => new Promise((ok) => setTimeout(ok, 0));
describe('a bad line', () => {
  test('a shot lost with it is sent again, not taken back', async () => {
    const q = quiet(); q.table.shoot({ place: 0, aim: 0, power: 0.4 }); q.again();
    expect(q.sent).toEqual([['shot', 4], ['shot', 4]]); expect(q.table.state!.shotsLeft).toEqual([8, 8]);
    // Both copies arrived after all: the answer to the second must not undo the first.
    const r = applyShot(q.state, { place: 0, aim: 0, power: 0.4 }); q.say({ t: 'shot', seq: 5, seat: 0, shot: { place: 0, aim: 0, power: 0.4 }, ruling: r.ruling, state: r.state }); const n = q.turns.length; q.table.refused(); expect(q.turns.length).toBe(n);
    q.plays[0]!(); await settled(); expect(q.table.state!.shotsLeft).toEqual([7, 8]); expect(q.plays.length).toBe(1);
  });
  test('a fall lost with it is reported again, and there is no shooting in between', () => {
    const q = quiet(); q.table.scratch(); q.table.shoot({ place: 0, aim: 0, power: 0.4 }); q.again();
    expect(q.sent).toEqual([['scratch', 4], ['scratch', 4]]); expect(q.plays.length).toBe(0);
  });
  test('a refused shot puts the disc back in the hand', () => {
    const q = quiet(); q.table.shoot({ place: 0, aim: 0, power: 0.4 }); q.turns.length = 0; q.table.refused();
    expect(q.turns).toEqual([[false, null], [true, q.state.nextDiscId]]); // the same turn twice would lay nothing out
  });
});
describe('the other player', () => {
  test('only his wish for a rematch is a wish to be accepted, not my own', () => { const q = quiet(); q.table.rematch[0] = true; expect(q.table.wanted).toBe(false); q.table.rematch[1] = true; expect(q.table.wanted).toBe(true); });
  test('his hand stays where he holds it when his turn comes on screen late', async () => {
    const q = quiet(); q.table.shoot({ place: 0, aim: 0, power: 0.4 }); const r = applyShot(q.state, { place: 0, aim: 0, power: 0.4 });
    q.say({ t: 'shot', seq: 5, seat: 0, shot: { place: 0, aim: 0, power: 0.4 }, ruling: r.ruling, state: r.state });
    const aim = { place: 0.3, aim: 0, drag: 0 }, pose = { side: 0, forward: 0, rise: 0, yaw: 0 }; q.table.pose(pose, aim); q.table.pose(pose);
    q.plays[0]!(); await settled(); expect(q.table.state!.turn).toBe(1); expect(q.aims.at(-1)).toEqual(aim);
    q.say({ t: 'timeout', seq: 6, seat: 1, why: 'scratch', state: { ...r.state, turn: 0 } }); expect(q.falls.length).toBe(1); expect(q.table.state!.turn).toBe(1); // my turn begins when he sits again
    q.falls[0]!(); await settled(); expect(q.table.state!.turn).toBe(0); expect(q.aims.at(-1)).toBe(null);
  });
  test('leaving while he is on the floor ends the match quietly', async () => {
    const q = quiet(1); await settled(); q.say({ t: 'timeout', seq: 5, seat: 1, why: 'scratch', state: { ...q.state, turn: 0 } }); q.table.close(); q.falls[0]!(); await settled(); expect(q.turns.at(-1)).toEqual([false, null]); expect(q.table.state!.turn).toBe(1);
  });
});
