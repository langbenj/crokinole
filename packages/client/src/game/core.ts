/** The shared rules, physics, seat and bot. TEMPORARY stand-ins until packages/shared lands them; then this file is one re-export. */
export * from '@crok/shared';
import { BOARD, DISC, HEAD_REST, LEAN, QUADRANT_HALF, SHOT, type Disc, type GameState, type Pose, type Ruling, type Seat, type Shot, type SimResult, type RoundScore } from '@crok/shared';
const s = (seat: Seat) => (seat === 0 ? 1 : -1);
const lim = QUADRANT_HALF - Math.asin(DISC.r / BOARD.outerLineR);
export const clampPlace = (p: number) => Math.max(-lim, Math.min(lim, Number.isFinite(p) ? p : 0));
export const placePosition = (seat: Seat, p: number) => ({ x: Math.sin(p) * BOARD.outerLineR * s(seat), z: Math.cos(p) * BOARD.outerLineR * s(seat) });
export const powerToSpeed = (p: number) => SHOT.minSpeed + (SHOT.maxSpeed - SHOT.minSpeed) * Math.pow(p, SHOT.powerExponent);
const c1 = (x: number, a: number, b: number) => Math.max(a, Math.min(b, Number.isFinite(x) ? x : 0));
export function clampPose(p: Pose): Pose {
  const q = { side: c1(p.side, -1, 1), forward: c1(p.forward, 0, 1), rise: c1(p.rise, 0, 1), yaw: c1(p.yaw, -1, 1) };
  const e = Math.hypot(q.side, q.forward, q.rise); if (e > 1) { q.side /= e; q.forward /= e; q.rise /= e; } return q;
}
export const headTransform = (p: Pose) => ({ x: p.side * LEAN.side, y: HEAD_REST.y + p.rise * LEAN.rise, z: HEAD_REST.z - p.forward * LEAN.forward, yaw: p.yaw * LEAN.yaw });
export const seatEffort = (p: Pose) => Math.min(1, Math.hypot(p.side, p.forward, p.rise));
export function nearestFreePlace(board: Disc[], seat: Seat, place: number): number {
  const ok = (p: number) => { const q = placePosition(seat, p); return board.every((d) => Math.hypot(d.x - q.x, d.z - q.z) >= 2 * DISC.r); };
  for (let i = 0; i < 800; i++) for (const k of [1, -1]) { const p = place + k * i * 0.002; if (p === clampPlace(p) && ok(p)) return p; }
  return clampPlace(place);
}
export function simulate(board: Disc[], seat: Seat, shot: Shot, id: number): SimResult {
  const p0 = placePosition(seat, shot.place), h = shot.aim - shot.place; let vx = Math.sin(h) * s(seat), vz = -Math.cos(h) * s(seat); let v = powerToSpeed(shot.power), x = p0.x, z = p0.z;
  const f: number[] = [], discs: Record<number, number[]> = {}; let n = 0, spin = 0, sunk = false; const events: SimResult['events'] = [];
  for (; n < 1200 && v > 0; n++) { f.push(x, z, spin); x += vx * v / 120; z += vz * v / 120; v -= 0.9 / 120; spin += v * 0.05; const r = Math.hypot(x, z); if (r < 0.01 && v < 1) { sunk = true; events.push({ t: n / 120, kind: 'hole', a: id, speed: v, x, z }); break; } if (r > 0.37) { events.push({ t: n / 120, kind: 'ditch', a: id, speed: v, x, z }); break; } }
  f.push(x, z, spin); n++; for (const d of board) { discs[d.id] = []; for (let i = 0; i < n; i++) discs[d.id]!.push(d.x, d.z, 0); } discs[id] = f;
  const out = Math.hypot(x, z) > BOARD.outerLineR - DISC.r;
  return { rest: [...board, ...(sunk || out ? [] : [{ id, owner: seat, x, z }])], sunk: sunk ? [id] : [], ditched: out ? [id] : [], contacts: [], events, trajectory: { fps: 120, frames: n, discs }, duration: n / 120 };
}
export function firstContact(_b: Disc[], seat: Seat, place: number, aim: number): { x: number; z: number; kind: 'disc' | 'peg' | 'none'; id?: number } { const p = placePosition(seat, place), h = aim - place; return { x: p.x + Math.sin(h) * s(seat) * 0.3, z: p.z - Math.cos(h) * s(seat) * 0.3, kind: 'none' }; }
export const newGame = (starter: Seat): GameState => ({ phase: 'aiming', round: 1, starter, turn: starter, shotsLeft: [8, 8], twenties: [0, 0], points: [0, 0], board: [], nextDiscId: 1, history: [] });
export function applyShot(st: GameState, shot: Shot) { const sim = simulate(st.board, st.turn, shot, st.nextDiscId); const tw: [number, number] = [0, 0]; if (sim.sunk.length) tw[st.turn] = 1; const ruling: Ruling = { valid: true, board: sim.rest, removed: [], twenties: tw }; const left: [number, number] = [...st.shotsLeft]; left[st.turn]--; const state: GameState = { ...st, board: sim.rest, shotsLeft: left, twenties: [st.twenties[0] + tw[0], st.twenties[1] + tw[1]], turn: st.turn === 0 ? 1 : 0, nextDiscId: st.nextDiscId + 1, phase: left[0] + left[1] === 0 ? 'round_end' : 'aiming' }; return { state, sim, ruling }; }
export const applyTimeout = (st: GameState): GameState => ({ ...st, turn: st.turn === 0 ? 1 : 0 });
export const scoreRound = (st: GameState): RoundScore => ({ onBoard: [0, 0], twenties: st.twenties, total: [0, 0], points: [1, 1] });
export const nextRound = (st: GameState): GameState => ({ ...newGame(st.starter === 0 ? 1 : 0), round: st.round + 1 });
export const forfeit = (st: GameState, l: Seat): GameState => ({ ...st, phase: 'game_end', winner: l === 0 ? 1 : 0, endReason: 'forfeit' });
export const chooseShot = (_s: GameState, _seat: Seat, _l: 'easy' | 'medium' | 'hard', r: () => number): Shot => ({ place: (r() - 0.5) * 1.2, aim: (r() - 0.5) * 0.2, power: 0.3 + r() * 0.3 });
