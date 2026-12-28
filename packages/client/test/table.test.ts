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
