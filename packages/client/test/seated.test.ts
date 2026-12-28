import { describe, expect, test } from 'vitest';
import { applyShot, newGame, type GameState, type Shot } from '../src/game/core.ts';
import { seated, turnDiscs, turnRuling, turnSim } from '../src/game/seated.ts';

const shots: Shot[] = [{ place: 0.1, aim: 0.02, power: 0.35 }, { place: -0.2, aim: 0.01, power: 0.5 }, { place: 0.3, aim: -0.1, power: 0.45 }, { place: 0, aim: 0, power: 0.4 }, { place: 0.05, aim: 0.03, power: 0.8 }, { place: -0.1, aim: -0.04, power: 0.6 }];
function near(a: unknown, b: unknown, path = ''): void {
  if (typeof a === 'number' && typeof b === 'number') { expect(Math.abs(a - b), path).toBeLessThan(1e-6); return; }
  if (a && b && typeof a === 'object' && typeof b === 'object') { expect(Object.keys(a).sort(), path).toEqual(Object.keys(b).sort()); for (const k of Object.keys(a)) near((a as never)[k], (b as never)[k], `${path}.${k}`); return; }
  expect(a, path).toEqual(b);
}
describe('the second player sees the game from the first chair', () => {
  test('a turned game is the game the other seat would have played', () => {
    let a: GameState = newGame(1), b: GameState = newGame(0);
    for (const s of shots) {
      const ra = applyShot(a, s), rb = applyShot(b, s);
      near(turnSim(ra.sim).rest, rb.sim.rest, 'rest'); near(turnSim(ra.sim).trajectory, rb.sim.trajectory, 'way'); near(turnSim(ra.sim).events, rb.sim.events, 'events'); near(turnRuling(ra.ruling), rb.ruling, 'ruling');
      a = ra.state; b = rb.state; near(turnDiscs(a.board), b.board, 'board');
    }
  });
  test('seat 1 is drawn from seat 0, and keeps the colours of the discs', () => {
    const got: unknown[][] = [], rec = (n: string) => (...x: unknown[]) => { got.push([n, ...x]); };
    const s = seated({ setSeat: rec('seat'), setDiscs: rec('discs'), setBoard: rec('board'), setTally: rec('tally'), play: async (...x: unknown[]) => { got.push(['play', ...x]); } } as never);
    s.setDiscs(['maple', 'ebony']); s.setSeat(1); s.setTally([1, 2], [3, 4]); s.setBoard([{ id: 7, owner: 1, x: 0.1, z: -0.2 }]);
    expect(got).toEqual([['discs', ['maple', 'ebony'], false], ['seat', 0], ['discs', ['ebony', 'maple'], true], ['tally', [2, 1], [4, 3]], ['board', [{ id: 7, owner: 0, x: -0.1, z: 0.2 }]]]);
    got.length = 0; s.setSeat(0); s.setTally([1, 2], [3, 4]); expect(got).toEqual([['seat', 0], ['discs', ['maple', 'ebony'], false], ['tally', [1, 2], [3, 4]]]);
  });
});
