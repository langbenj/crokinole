/** What a shot, a round or a match was to the man across the table, and how much of it: pure, so it can be tested without him. */
import { BOARD, DISC, type Disc, type RoundScore, type Ruling, type Seat, type ShotGrade, type SimResult } from '@crok/shared';

/**
 * twenty, take (one hard takeout), many (several discs off at once), near (at the hole and not in), miss (should have been done), good, poor, plain: shots.
 * round, match: over; after: the first look up once the count is done.
 * own: he took the shot, or he won.   much: 0 nothing special .. 1 one talks about it afterwards.
 */
export interface Moment { kind: 'twenty' | 'take' | 'many' | 'near' | 'miss' | 'good' | 'poor' | 'plain' | 'round' | 'after' | 'match'; own: boolean; much: number }
const unit = (x: number) => Math.min(1, Math.max(0, x));

/** Nothing stands between a disc that starts at a and the place b: no peg, and no disc but the one that lies there. */
function clear(a: { x: number; z: number }, b: { x: number; z: number }, board: Disc[], self: number): boolean {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, free = (x: number, z: number, r: number) => { const t = ((x - a.x) * dx + (z - a.z) * dz) / l; return t < 0 || t > l - DISC.r || Math.abs((x - a.x) * dz - (z - a.z) * dx) / l > r; };
  for (let i = 0; i < BOARD.pegCount; i++) { const p = BOARD.pegPhase + (i * 2 * Math.PI) / BOARD.pegCount; if (!free(Math.sin(p) * BOARD.line15R, Math.cos(p) * BOARD.line15R, DISC.r + BOARD.pegR)) return false; }
  return board.every((d) => d.id === self || free(d.x, d.z, 2 * DISC.r));
}

/** his: the man took the shot. shooter: the disc that was shot. */
export function judgeShot(before: Disc[], seat: Seat, shooter: number, ruling: Ruling, sim: SimResult, g: ShotGrade, his: boolean): Moment {
  const foes = before.filter((d) => d.owner !== seat), k = sim.trajectory.discs[shooter], from = k && k.length > 1 ? { x: k[0]!, z: k[1]! } : null, m = (kind: Moment['kind'], much: number): Moment => ({ kind, own: his, much: unit(much) });
  if (g.twenty) return m('twenty', 0.5 + (foes.length ? 0.2 : 0) /* with a disc to be hit on the way it is no gift */ + 0.2 * g.takeouts);
  if (g.takeouts > 1 && ruling.valid) return m('many', 0.45 + 0.2 * (g.takeouts - 1));
  if (ruling.twenties[seat === 0 ? 1 : 0] > 0) return m('miss', 1); // sent the other man's disc into the hole for him
  // how easy it was: the disc that was to be hit lay open, or there was nothing in the way of the ring at all
  const easy = !foes.length ? 0.6 : from && foes.some((d) => clear(from, d, before, d.id)) ? 0.8 : 0.3;
  if (g.nearMiss) return m('near', 0.6 + 0.2 * +ruling.valid);
  if (!ruling.valid) return m('miss', easy + (g.q <= -1 ? 0.15 : 0));
  if (g.takeouts === 1) { // hard: off a peg or another disc first, by way of a second disc, or the shooter stays in the middle ring
    const hit = sim.events.find((e) => e.a === shooter || e.b === shooter), off = before.find((d) => d.owner !== seat && !ruling.board.some((b) => b.id === d.id))!, direct = sim.contacts.some(([a, b]) => (a === shooter && b === off.id) || (b === shooter && a === off.id)), at = ruling.board.find((d) => d.id === shooter);
    const hard = (hit?.kind === 'peg' ? 0.3 : 0) + (direct ? 0 : 0.35) + (at && Math.hypot(at.x, at.z) + DISC.r < BOARD.line15R ? 0.25 : 0) + (from && !clear(from, off, before, off.id) ? 0.2 : 0);
    return hard >= 0.25 ? m('take', 0.35 + hard) : m('good', 0.3);
  }
  if (g.q <= -0.65) return m('miss', 0.5); if (g.q <= -0.2) return m('poor', 0.3); if (g.q >= 0.2) return m('good', 0.25 + 0.4 * g.q);
  return m('plain', 0.1);
}
/** A round decided by one ring or less was close. A level one is nobody's. */
export function judgeRound(s: RoundScore, his: Seat): Moment | null { const d = s.total[his] - s.total[his === 0 ? 1 : 0]; return d ? { kind: 'round', own: d > 0, much: Math.abs(d) <= 10 ? 0.9 : Math.abs(d) <= 20 ? 0.55 : 0.35 } : null; }
