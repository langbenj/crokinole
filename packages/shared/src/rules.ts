import { BOARD, DISC, RULES } from './constants.ts';
import { resolveShot, simulate } from './physics.ts';
import type { Disc, GameState, RoundScore, Ruling, Seat, Shot, SimResult } from './types.ts';

const EPS = 1e-9;
const other = (s: Seat): Seat => (s === 0 ? 1 : 0);
const dist = (d: { x: number; z: number }): number => Math.sqrt(d.x * d.x + d.z * d.z);

/** Value of the lowest region a disc touches. A disc on a line takes the lower value. */
export function discValue(disc: { x: number; z: number }): 5 | 10 | 15 | 0 {
  const edge = dist(disc) + DISC.r;
  return edge < BOARD.line15R ? 15 : edge < BOARD.line10R ? 10 : edge < BOARD.outerLineR ? 5 : 0;
}

export function newGame(starter: Seat): GameState {
  return {
    phase: 'aiming', round: 1, starter, turn: starter, shotsLeft: [RULES.discsPerPlayer, RULES.discsPerPlayer],
    twenties: [0, 0], points: [0, 0], board: [], nextDiscId: 1, history: [],
  };
}

/** `before` is the board (or the whole state) before the shot. */
export function judge(before: readonly Disc[] | Pick<GameState, 'board'>, seat: Seat, shooterId: number, sim: SimResult): Ruling {
  const start: readonly Disc[] = 'board' in before ? before.board : before;
  const owner = new Map<number, Seat>(start.map((d) => [d.id, d.owner]));
  owner.set(shooterId, seat);

  // Everything the shooting disc reached, directly or through other discs. Contacts are in time order.
  const struck = new Set<number>([shooterId]);
  for (const [a, b] of sim.contacts) if (struck.has(a) || struck.has(b)) { struck.add(a); struck.add(b); }

  let valid: boolean, reason: Ruling['reason'];
  if (start.some((d) => d.owner !== seat)) {
    valid = sim.contacts.some(([a, b]) => struck.has(a) && owner.get(a) !== owner.get(b));
    if (!valid) reason = 'missed_opponent';
  } else {
    valid = sim.sunk.some((id) => struck.has(id)) || sim.rest.some((d) => struck.has(d.id) && dist(d) - DISC.r <= BOARD.line15R + EPS);
    if (!valid) reason = 'not_in_fifteen';
  }

  const twenties: [number, number] = [0, 0];
  if (valid) {
    for (const id of sim.sunk) { const o = owner.get(id); if (o !== undefined) twenties[o]++; }
    return { valid, board: sim.rest.map((d) => ({ ...d })), removed: [], twenties };
  }
  const gone = (id: number) => struck.has(id) && owner.get(id) === seat;
  for (const id of sim.sunk) { const o = owner.get(id); if (o !== undefined && !gone(id)) twenties[o]++; }
  return {
    valid, reason, board: sim.rest.filter((d) => !gone(d.id)).map((d) => ({ ...d })),
    removed: sim.rest.filter((d) => gone(d.id)).map((d) => d.id), twenties,
  };
}

export function scoreRound(state: Pick<GameState, 'board' | 'twenties'>): RoundScore {
  const onBoard: [number, number] = [0, 0];
  for (const d of state.board) onBoard[d.owner] += discValue(d);
  const twenties: [number, number] = [state.twenties[0], state.twenties[1]];
  const total: [number, number] = [onBoard[0] + 20 * twenties[0], onBoard[1] + 20 * twenties[1]];
  const points: [number, number] = total[0] === total[1] ? [1, 1] : total[0] > total[1] ? [2, 0] : [0, 2];
  return { onBoard, twenties, total, points };
}

/** Use up the current turn: next player, or the end of the round with its score added. */
function finishTurn(state: GameState, board: Disc[], twenties: [number, number]): GameState {
  const shotsLeft: [number, number] = [state.shotsLeft[0], state.shotsLeft[1]];
  shotsLeft[state.turn]--;
  const next: GameState = {
    ...state, board, twenties, shotsLeft, nextDiscId: state.nextDiscId + 1, turn: other(state.turn),
    points: [state.points[0], state.points[1]], history: state.history.slice(),
  };
  if (shotsLeft[next.turn] <= 0 && shotsLeft[state.turn] > 0) next.turn = state.turn;
  if (shotsLeft[0] <= 0 && shotsLeft[1] <= 0) {
    const s = scoreRound(next);
    next.phase = 'round_end';
    next.history.push(s);
    next.points = [next.points[0] + s.points[0], next.points[1] + s.points[1]];
  }
  return next;
}

function mustBeAiming(state: GameState): void {
  if (state.phase !== 'aiming') throw new Error(`no shot can be taken in phase ${state.phase}`);
}

/** Throws if the game is not waiting for a shot. */
export function applyShot(state: GameState, shot: Shot): { state: GameState; sim: SimResult; ruling: Ruling } {
  mustBeAiming(state);
  const seat = state.turn, id = state.nextDiscId;
  const sim = simulate(state.board, seat, resolveShot(state.board, seat, shot), id);
  const ruling = judge(state.board, seat, id, sim);
  const twenties: [number, number] = [state.twenties[0] + ruling.twenties[0], state.twenties[1] + ruling.twenties[1]];
  return { state: finishTurn(state, ruling.board, twenties), sim, ruling };
}

export function applyTimeout(state: GameState): GameState {
  mustBeAiming(state);
  return finishTurn(state, state.board.map((d) => ({ ...d })), [state.twenties[0], state.twenties[1]]);
}

/** Twenties made in all finished rounds, per seat. */
export function gameTwenties(state: Pick<GameState, 'history'>): [number, number] {
  let a = 0, b = 0;
  for (const h of state.history) { a += h.twenties[0]; b += h.twenties[1]; }
  return [a, b];
}

export function nextRound(state: GameState): GameState {
  if (state.phase !== 'round_end') throw new Error(`no next round from phase ${state.phase}`);
  const base = { ...state, points: [state.points[0], state.points[1]] as [number, number], history: state.history.slice() };
  if (state.round >= RULES.roundsPerGame && state.points[0] !== state.points[1]) {
    return { ...base, phase: 'game_end', winner: state.points[0] > state.points[1] ? 0 : 1, endReason: 'points' };
  }
  if (state.round >= RULES.roundsPerGame + RULES.tieBreakRounds) {
    // Still level after the last tie-break round: most twenties in the whole game wins; level again is a draw, with no winner set.
    const [a, b] = gameTwenties(state), end: GameState = { ...base, phase: 'game_end', endReason: 'points' };
    if (a !== b) end.winner = a > b ? 0 : 1;
    return end;
  }
  const starter = other(state.starter);
  return {
    ...base, phase: 'aiming', round: state.round + 1, starter, turn: starter,
    shotsLeft: [RULES.discsPerPlayer, RULES.discsPerPlayer], twenties: [0, 0], board: [],
  };
}

export function forfeit(state: GameState, loser: Seat): GameState {
  return { ...state, phase: 'game_end', winner: other(loser), endReason: 'forfeit' };
}
