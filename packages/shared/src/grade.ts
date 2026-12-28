import { BOARD, DISC } from './constants.ts';
import type { Disc, Ruling, Seat, SimResult } from './types.ts';

/** How good a shot was, for faces, sounds and gags. q: -1 blunder .. 0 ordinary .. 1 brilliant. */
export interface ShotGrade {
  q: number;
  label: 'blunder' | 'poor' | 'ordinary' | 'good' | 'brilliant';
  twenty: boolean;
  /** Touched the 20 hole but did not drop. */
  nearMiss: boolean;
  /** Opposing discs taken off the board. */
  takeouts: number;
}

const value = (d: Disc): number => {
  const far = Math.sqrt(d.x * d.x + d.z * d.z) + DISC.r;
  return far < BOARD.line15R ? 15 : far < BOARD.line10R ? 10 : far < BOARD.outerLineR ? 5 : 0;
};
const total = (b: Disc[], s: Seat): number => b.reduce((n, d) => n + (d.owner === s ? value(d) : 0), 0);

/** Points swing for the shooter; a plain 5-point placement counts as ordinary. */
export function gradeShot(before: Disc[], seat: Seat, ruling: Ruling, sim: SimResult): ShotGrade {
  const other: Seat = seat === 0 ? 1 : 0;
  const gain = total(ruling.board, seat) - total(before, seat) + 20 * ruling.twenties[seat];
  const loss = total(ruling.board, other) - total(before, other) + 20 * ruling.twenties[other];
  const swing = gain - loss;
  const twenty = ruling.valid && ruling.twenties[seat] > 0;
  const nearMiss = !twenty && sim.events.some((e) => e.kind === 'hole' || e.kind === 'rim');
  const left = new Set(ruling.board.map((d) => d.id));
  const takeouts = before.filter((d) => d.owner === other && !left.has(d.id)).length;
  let q = (swing - 5) / 20;
  if (twenty) q = Math.max(q, 0.75);
  if (!ruling.valid) q = Math.min(q, -0.7);
  q = Math.max(-1, Math.min(1, q));
  const label = q >= 0.7 ? 'brilliant' : q >= 0.2 ? 'good' : q > -0.2 ? 'ordinary' : q > -0.65 ? 'poor' : 'blunder';
  return { q, label, twenty, nearMiss, takeouts };
}
