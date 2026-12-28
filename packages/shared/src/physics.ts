import { BOARD, DISC, QUADRANT_HALF, SHOT } from './constants.ts';
import { clamp, dpow, dsincos, finite, grid } from './dmath.ts';
import { buildFrictionTable, lookup } from './friction.ts';
import type { Disc, Seat, Shot, SimEvent, SimEventKind, SimResult, Vec } from './types.ts';

/**
 * Every physical tunable. SI units. "Assumed" marks an engineering estimate without a measurement behind it.
 * The reasoning is expanded in docs/PHYSICS.md.
 */
export const PHYS = {
  /** m/s^2. */
  g: 9.81,
  /** Sliding friction, disc on waxed maple. Chosen so that 1.15 m/s just reaches the centre from the shooting line: v^2 / (2 g 0.3048) = 0.221. */
  mu: 0.221,
  /** Ring on which a disc bears, metres. Playing discs are slightly hollow with an eased edge, so neither the centre nor the rim touches. Assumed. */
  ringInner: 0.007,
  ringOuter: 0.0145,

  /** Disc on disc: restitution e(v) = discE - discEDrop * v / (v + eHalf). 0.90 at a crawl, 0.83 at 1.5 m/s, 0.79 at 4.5 m/s. Hardwood range 0.8-0.9. */
  discE: 0.9,
  discEDrop: 0.16,
  /** Sliding friction of two lacquered hardwood rims. Assumed, usual range 0.15-0.25. */
  discMu: 0.18,

  /** Disc on rubber-sleeved peg: 0.70 at a crawl, 0.60 at 4.5 m/s. Rubber loses more energy, and more of it at speed. Assumed. */
  pegE: 0.7,
  pegEDrop: 0.14,
  /** Rubber on lacquered wood grips. Usual range 0.5-0.8. */
  pegMu: 0.6,
  /** m/s. Speed at which half of the restitution drop has happened. */
  eHalf: 2,
  /** m/s. Below about this the rebound dies away, so that piles settle instead of buzzing. */
  eSoft: 0.01,
  /** m/s. Touching discs closing slower than this are held together rather than bounced. */
  vRest: 0.002,

  /**
   * Edge rounding of the hole's lip and of the disc's rim, metres. Their sum sets how far the leading rim must have dropped to be caught by the
   * far lip; the 0.9 m/s dead-centre sinking limit follows from it. Tuned.
   */
  lipRound: 0.00045,
  discRound: 0.00045,
  /** Restitution of rim against lip, and of the underside against wood. Low: the disc rocks and loses energy. Assumed. */
  lipE: 0.3,
  floorE: 0.25,
  /** Friction of the rim on the lip and of the tilted underside sliding over it. A smooth edge, line contact. Assumed. */
  lipMu: 0.12,
  /** Lever arm of a lip impact about the disc's centre of mass, as a fraction of the geometric one: friction on the lip resists pitching. Assumed. */
  lipLever: 0.4,

  /** Ditch: felt-lined floor and wooden rail. Only for show, never affects play. */
  ditchMu: 0.4,
  ditchE: 0.3,
  railE: 0.45,

  /** Base step, seconds. Contacts are found inside the step. */
  dt: 1 / 480,
  /** Hole region: at least this many substeps per base step, and never more than this travel per substep (metres). */
  holeSubsteps: 8,
  holeTravel: 0.00015,
  /** Nothing plays on after this long, seconds. */
  maxTime: 12,
  fps: 60,
} as const;

const R = DISC.r;
const D = 2 * R;
const INV_I = 2 / (R * R);                        // per unit mass, solid cylinder about its axis
const K2 = (R * R) / 4 + (DISC.h * DISC.h) / 12;  // squared radius of gyration about a diameter
const TABLE = buildFrictionTable(PHYS.ringInner / PHYS.ringOuter);

// ---- hole geometry ----
const ROUND = PHYS.lipRound + PHYS.discRound;
const FLAT_R = R - PHYS.discRound;                // flat underside
const LIP_R = BOARD.holeR + PHYS.lipRound;        // where the flat surface begins
/**
 * A disc bridges the hole on the two points where its underside crosses the lip. Its centre of mass is held up until it lies on the line
 * through those points, which happens at this distance from the hole's centre: a good deal inside the lip.
 */
export const HOLE_TIP_R = Math.sqrt(LIP_R * LIP_R - FLAT_R * FLAT_R);

// ---- pegs, exact 8-fold symmetry ----
const PEG_D = R + BOARD.pegR;
/** Peg centres; the index is the `b` of a 'peg' event. Peg i stands at angle pegPhase + i * 45 degrees from +z toward +x. */
export const PEGS: ReadonlyArray<Vec> = (() => {
  const [s, c] = dsincos(BOARD.pegPhase);
  const a = BOARD.line15R * s, b = BOARD.line15R * c;
  return [{ x: a, z: b }, { x: b, z: a }, { x: b, z: -a }, { x: a, z: -b }, { x: -a, z: -b }, { x: -b, z: -a }, { x: -b, z: a }, { x: -a, z: b }];
})();

// ---------------------------------------------------------------- shot geometry

/** Unit vector from the centre toward the seat. */
export function seatDir(seat: Seat): Vec { return seat === 0 ? { x: 0, z: 1 } : { x: 0, z: -1 }; }

/** Placed on the line, the disc touches the dividing line at this angle. */
export const PLACE_MAX = Math.floor((QUADRANT_HALF - Math.asin(R / BOARD.outerLineR)) * 1e6) / 1e6;
const ANGLE_GRID = 1e6;
const AIM_MAX = 1.570796;

export function clampPlace(place: number): number { return grid(clamp(finite(place), -PLACE_MAX, PLACE_MAX), ANGLE_GRID); }
function cleanAim(aim: number): number { return grid(clamp(finite(aim), -AIM_MAX, AIM_MAX), ANGLE_GRID); }
function cleanPower(p: number): number { return grid(clamp(finite(p), 0, 1), 1e6); }

export function placePosition(seat: Seat, place: number): Vec {
  const [s, c] = dsincos(clampPlace(place));
  const k = seat === 0 ? BOARD.outerLineR : -BOARD.outerLineR;
  return { x: s * k + 0, z: c * k + 0 };
}
export function powerToSpeed(power: number): number {
  return grid(SHOT.minSpeed + (SHOT.maxSpeed - SHOT.minSpeed) * dpow(cleanPower(power), SHOT.powerExponent), 1e6);
}
/** Inverse of powerToSpeed, clamped to 0..1. */
export function speedToPower(speed: number): number {
  return cleanPower(dpow(clamp((finite(speed) - SHOT.minSpeed) / (SHOT.maxSpeed - SHOT.minSpeed), 0, 1), 1 / SHOT.powerExponent));
}
function shotDir(seat: Seat, place: number, aim: number): Vec {
  // Facing the centre from the placed position, the shooter's right is the facing direction turned clockwise seen from above.
  const [s, c] = dsincos(cleanAim(aim) - clampPlace(place));
  return seat === 0 ? { x: s + 0, z: -c + 0 } : { x: -s + 0, z: c + 0 };
}
export function shotVelocity(seat: Seat, shot: Shot): Vec {
  const d = shotDir(seat, shot.place, shot.aim), v = powerToSpeed(shot.power);
  return { x: d.x * v, z: d.z * v };
}

/** Smallest gap a placed disc keeps from one already there. */
const PLACE_GAP = 2e-5;
function placeFree(board: readonly Disc[], seat: Seat, place: number): boolean {
  const p = placePosition(seat, place), least = (D + PLACE_GAP / 2) * (D + PLACE_GAP / 2);
  for (const o of board) { const dx = o.x - p.x, dz = o.z - p.z; if (dx * dx + dz * dz < least) return false; }
  return true;
}
/** Nearest legal place that does not overlap a disc at rest. If the whole line is taken, the wanted place is returned. */
export function nearestFreePlace(board: readonly Disc[], seat: Seat, place: number): number {
  const want = clampPlace(place);
  if (placeFree(board, seat, want)) return want;
  const L = BOARD.outerLineR, reach = D + PLACE_GAP;
  let best = want, bestD = Infinity;
  const consider = (q: number) => {
    const p = clampPlace(q), d = Math.abs(p - want);
    if ((d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && p > best)) && placeFree(board, seat, p)) { best = p; bestD = d; }
  };
  consider(PLACE_MAX); consider(-PLACE_MAX);
  const k = seat === 0 ? 1 : -1;
  for (const o of board) {
    const rho = Math.sqrt(o.x * o.x + o.z * o.z);
    if (rho < L - reach || rho > L + reach) continue;
    const half = Math.acos(clamp((L * L + rho * rho - reach * reach) / (2 * L * rho), -1, 1)), mid = Math.atan2(o.x * k, o.z * k);
    consider(Math.ceil((mid + half) * 1e6) / 1e6); consider(Math.floor((mid - half) * 1e6) / 1e6);
  }
  return best;
}

/** The shot as it will actually be played: finite, in range, on the input grid, and moved off any disc in the way. simulate() applies it itself. */
export function resolveShot(board: readonly Disc[], seat: Seat, shot: Shot): Shot {
  return { place: nearestFreePlace(board, seat, shot.place), aim: cleanAim(shot.aim), power: cleanPower(shot.power) };
}

export interface FirstContact { x: number; z: number; kind: 'disc' | 'peg' | 'none'; id?: number }
/** Where the shot disc's centre is when it first touches something. With nothing in the way: where its centre leaves the surface. */
export function firstContact(board: readonly Disc[], seat: Seat, place: number, aim: number): FirstContact {
  const p = placePosition(seat, place), d = shotDir(seat, place, aim);
  const b0 = p.x * d.x + p.z * d.z;
  let best = -b0 + Math.sqrt(Math.max(0, b0 * b0 - (p.x * p.x + p.z * p.z) + BOARD.surfaceR * BOARD.surfaceR));
  let kind: FirstContact['kind'] = 'none', id: number | undefined;
  const test = (x: number, z: number, rad: number, k: 'disc' | 'peg', n: number) => {
    const dx = x - p.x, dz = z - p.z, along = dx * d.x + dz * d.z;
    if (along <= 0) return;
    const off2 = dx * dx + dz * dz - along * along;
    if (off2 >= rad * rad) return;
    const t = Math.max(0, along - Math.sqrt(rad * rad - off2));
    if (t < best) { best = t; kind = k; id = n; }
  };
  for (const o of board) test(o.x, o.z, D, 'disc', o.id);
  PEGS.forEach((q, i) => test(q.x, q.z, PEG_D, 'peg', i));
  const out: FirstContact = { x: p.x + d.x * best, z: p.z + d.z * best, kind };
  if (id !== undefined) out.id = id;
  return out;
}

// First working version: plain stepping. Being replaced by the event-accurate simulation behind the same signature.
export function simulate(board: readonly Disc[], seat: Seat, shot: Shot, discId: number): SimResult {
  const s = resolveShot(board, seat, shot), p = placePosition(seat, s.place), v = shotVelocity(seat, s);
  const B = [{ id: discId, owner: seat, x: p.x, z: p.z, vx: v.x, vz: v.z, y: 0, st: 0 }, ...board.map((d) => ({ ...d, vx: 0, vz: 0, y: 0, st: 0 }))];
  const events: SimEvent[] = [], contacts: Array<[number, number]> = [], discs: Record<number, number[]> = {};
  const g5 = (q: number) => grid(q, 1e5);
  for (const b of B) discs[b.id] = [];
  const frame = () => { for (const b of B) discs[b.id]!.push(g5(b.x), g5(b.z), 0); };
  const log = (t: number, kind: SimEventKind, a: number, b: number | undefined, speed: number, x: number, z: number) => {
    const e: SimEvent = { t: g5(t), kind, a, speed: g5(speed), x: g5(x), z: g5(z) }; if (b !== undefined) e.b = b; events.push(e);
  };
  const h = 1 / 3840;
  let n = 0, frames = 1; frame();
  for (; n < 12 * 3840; n++) {
    let live = false;
    const t = n * h;
    for (const b of B) {
      const sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
      if (sp === 0 || b.st === 2) continue;
      live = true;
      const k = Math.max(0, sp - PHYS.mu * PHYS.g * h) / sp;
      b.vx *= k; b.vz *= k; b.x += b.vx * h; b.z += b.vz * h;
      const d = Math.sqrt(b.x * b.x + b.z * b.z);
      if (b.st === 0 && d < 0.007 && sp < 0.9) { b.st = 2; b.x = 0; b.z = 0; b.vx = 0; b.vz = 0; log(t, 'hole', b.id, undefined, sp, 0, 0); }
      if (b.st === 0 && d > BOARD.surfaceR) { b.st = 1; log(t, 'ditch', b.id, undefined, sp, b.x, b.z); }
      if (b.st === 1 && d > BOARD.surfaceR + BOARD.ditchWidth - R) { b.vx = 0; b.vz = 0; log(t, 'rail', b.id, undefined, sp, b.x, b.z); }
    }
    for (let i = 0; i < B.length; i++) {
      const a = B[i]!; if (a.st) continue;
      const hit = (o: { x: number; z: number; vx: number; vz: number }, rad: number, e: number, two: boolean): number => {
        const dx = o.x - a.x, dz = o.z - a.z, d = Math.sqrt(dx * dx + dz * dz); if (d >= rad || d < 1e-9) return 0;
        const nx = dx / d, nz = dz / d, vn = (o.vx - a.vx) * nx + (o.vz - a.vz) * nz, ov = rad - d;
        a.x -= nx * ov * (two ? 0.5 : 1); a.z -= nz * ov * (two ? 0.5 : 1); if (two) { o.x += nx * ov * 0.5; o.z += nz * ov * 0.5; }
        if (vn >= 0) return 0;
        const j = (-(1 + e) * vn) / (two ? 2 : 1); a.vx -= nx * j; a.vz -= nz * j; if (two) { o.vx += nx * j; o.vz += nz * j; }
        return -vn;
      };
      for (let j = i + 1; j < B.length; j++) { const o = B[j]!; if (o.st) continue; const s = hit(o, D, 0.85, true); if (s > 0) { contacts.push([a.id, o.id]); log(t, 'disc', a.id, o.id, s, (a.x + o.x) / 2, (a.z + o.z) / 2); } }
      PEGS.forEach((g, k) => { const s = hit({ x: g.x, z: g.z, vx: 0, vz: 0 }, PEG_D, 0.65, false); if (s > 0) log(t, 'peg', a.id, k, s, g.x, g.z); });
    }
    if (n % 64 === 63) { frame(); frames++; }
    if (!live) break;
  }
  frame(); frames++;
  const rest: Disc[] = [], sunk: number[] = [], ditched: number[] = [];
  for (const b of B) {
    if (b.st === 2) sunk.push(b.id);
    else if (b.st === 1 || Math.sqrt(g5(b.x) ** 2 + g5(b.z) ** 2) + R >= BOARD.outerLineR) ditched.push(b.id);
    else rest.push({ id: b.id, owner: b.owner, x: g5(b.x), z: g5(b.z) });
  }
  return { rest, sunk, ditched, contacts, events, trajectory: { fps: 60, frames, discs }, duration: g5((frames - 1) / 60) };
}
void lookup; void TABLE; void INV_I; void K2; void HOLE_TIP_R;
