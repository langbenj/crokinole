/**
 * Everybody sits in the same chair. The rooms are filmed from one side of the table, so whoever plays seat 1 gets the whole game turned
 * half way round about the centre hole, with the two seats swapped, and sees the room exactly as seat 0 does. Shots, poses and aims are in
 * the shooter's own terms and need no turning; the rules, the server and the state never hear of it.
 */
import type { Disc, DiscId, Ruling, Seat, SimResult } from '@crok/shared';
import type { GameScene } from './scene.ts';

const other = (s: Seat): Seat => (s === 0 ? 1 : 0), PEGS = 8;
export const turnDiscs = (d: Disc[]): Disc[] => d.map((q) => ({ ...q, owner: other(q.owner), x: -q.x, z: -q.z }));
export const turnRuling = (r: Ruling): Ruling => ({ ...r, board: turnDiscs(r.board), twenties: [r.twenties[1], r.twenties[0]] });
/** Two coordinates of every three change sign: x and z of a place, or the two slopes of a lift. */
const turnTracks = (all: Record<number, number[]>, keep: 0 | 2) => Object.fromEntries(Object.entries(all).map(([id, k]) => [id, k.map((v, i) => (i % 3 === keep ? v : -v))])) as Record<number, number[]>;
export function turnSim(s: SimResult): SimResult {
  const t = s.trajectory;
  return {
    ...s, rest: turnDiscs(s.rest),
    events: s.events.map((e) => ({ ...e, x: -e.x, z: -e.z, ...(e.kind === 'peg' && e.b !== undefined ? { b: (e.b + PEGS / 2) % PEGS } : {}) })),
    trajectory: { ...t, discs: turnTracks(t.discs, 2), ...(t.lift ? { lift: turnTracks(t.lift, 0) } : {}) },
  };
}

export type Drawn = Omit<GameScene, 'setDiscs'> & { setDiscs(ids: [DiscId, DiscId], turned?: boolean): void };
/** The scene as the rest of the game knows it, over one that always draws from seat 0. */
export function seated(s: Drawn): GameScene {
  let me: Seat = 0, ids: [DiscId, DiscId] | null = null;
  const { setBoard, play, setTally } = s;
  const discs = () => { if (ids) s.setDiscs(me ? [ids[1], ids[0]] : ids, me === 1); };
  return {
    ...s,
    setSeat(x: Seat) { s.setSeat(0); if (x !== me) { me = x; discs(); } },
    setDiscs(x: [DiscId, DiscId]) { ids = [...x]; discs(); },
    setBoard(d: Disc[]) { setBoard(me ? turnDiscs(d) : d); },
    setTally(t: [number, number], l: [number, number]) { if (me) setTally([t[1], t[0]], [l[1], l[0]]); else setTally(t, l); },
    light(l) { s.light?.(l && me ? { ...l, trays: [l.trays[1], l.trays[0]] } : l); },
    play: ((before, seat, id, sim, ruling, wax) => (me ? play(turnDiscs(before), other(seat), id, turnSim(sim), turnRuling(ruling), wax) : play(before, seat, id, sim, ruling, wax))) as GameScene['play'],
  };
}
