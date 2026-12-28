import { BOARD, DISC, QUADRANT_HALF, SHOT } from './constants.ts';
import { clamp, datan2, dpow, dsincos, finite, grid } from './dmath.ts';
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
  /** The same for a disc just rubbed in gliding powder: it runs about 45 % further at the same speed. Assumed; powders differ. */
  muWax: 0.152,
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
  /** Friction of the rim striking the lip. A smooth, rounded edge. Assumed. */
  lipMu: 0.12,
  /**
   * Friction of a disc that leans in the hole. Real discs now and then hang there, half in, when the lean (about 0.22) is less than the friction.
   * This is set low on purpose so that a disc which has tipped always slides in and nobody has to argue over a hanger.
   */
  leanMu: 0.05,
  /** 1/s. A disc rattling to rest like a dropped coin loses its rocking at this rate to the air squeezed out below it and to rolling. Assumed. */
  rockLoss: 40,
  /** Lever arm of a lip impact about the disc's centre of mass, as a fraction of the geometric one: friction on the lip resists pitching. Assumed. */
  lipLever: 0.4,
  /**
   * Give of the lip, rad/s: a blow against it lasts about pi / this, some 0.6 ms. A disc crossing fast has dropped only a few hundredths of a
   * millimetre and rides over the rounded lip in less time than that, so the wood gives and the disc hops a little instead of being thrown. Assumed.
   */
  lipGive: 5000,
  /**
   * Turn toward the hole of a disc that hangs partly in it: radians per hole radius travelled, for a rim that is down by the whole depth of the hole.
   * The smooth, rounded lip of this model lets a tilted disc slide out almost straight; a real edge grips the low side and swings it round. Tuned by eye:
   * the path bends by as much as the disc has fallen in, and one that skims over flat is not bent at all.
   */
  lipSwing: 2.7,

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

/** cos, sin of the rim points tested against the lip: 0, +-30 and +-60 degrees from the nearest. */
const RIM_FAN = [1, 0, Math.sqrt(0.75), 0.5, Math.sqrt(0.75), -0.5, 0.5, Math.sqrt(0.75), 0.5, -Math.sqrt(0.75)];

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
export const PLACE_MAX = Math.floor((QUADRANT_HALF - datan2(R, Math.sqrt(BOARD.outerLineR * BOARD.outerLineR - R * R))) * 1e6) / 1e6;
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
    const c = clamp((L * L + rho * rho - reach * reach) / (2 * L * rho), -1, 1);
    const half = datan2(Math.sqrt(1 - c * c), c), mid = datan2(o.x * k, o.z * k);
    consider(Math.ceil((mid + half) * 1e6) / 1e6); consider(Math.floor((mid - half) * 1e6) / 1e6);
  }
  return best;
}

/** The shot as it will actually be played: finite, in range, on the input grid, and moved off any disc in the way. simulate() applies it itself. */
export function resolveShot(board: readonly Disc[], seat: Seat, shot: Shot): Shot {
  return { place: nearestFreePlace(board, seat, shot.place), aim: cleanAim(shot.aim), power: cleanPower(shot.power), ...(shot.wax === true ? { wax: true as const } : {}) };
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

// ---------------------------------------------------------------- simulation

const SURFACE = 0, HOLE = 1, DITCH = 2;
// Plain local copies: module bindings are slower to read in the inner loop.
const { line15R: PEG_RING, surfaceR: EDGE_R, holeR: HOLE_R, holeDepth: HOLE_DEPTH } = BOARD;
const { g: GRAV, ringOuter: RO, lipMu: LIP_MU } = PHYS;
const FT = TABLE.f, GT = TABLE.g, NPEG = PEGS.length;

/** Moving body. The state is per unit mass; all discs weigh the same, so mass cancels everywhere. */
export interface Body {
  id: number; mode: number;
  x: number; z: number; vx: number; vz: number;
  /** Spin about +y, right-handed, and the angle turned. */
  w: number; ang: number;
  /** Deceleration along the path, spin deceleration and acceleration vector during the current interval. */
  a: number; aw: number; ax: number; az: number;
  /** Underside centre height, underside slopes and their rates. */
  y: number; vy: number; tx: number; tz: number; tvx: number; tvz: number;
  awake: boolean; landed: boolean; airborne: boolean; lastRim: number; lifted: boolean;
  /** Has moved during this shot. */
  moved: boolean;
  /** Its own sliding friction on the board. */
  mu: number;
}

interface Contact {
  i: Body; j: Body | null; peg: number;
  nx: number; nz: number;       // from i to j
  vn0: number; e: number; mu: number; jn: number; jt: number;
}

export interface SimOptions {
  /** Base step, seconds. 1/60 must be a whole multiple. */
  dt?: number;
  /** false: skip the trajectory (for search). */
  record?: boolean;
  /** Stop as soon as play is decided, without waiting for discs in the ditch to settle (for search). */
  playOnly?: boolean;
  /** Replaces the shot: every body with position, velocity and spin given directly. Used by tests and studies. */
  bodies?: ReadonlyArray<{ id: number; x: number; z: number; vx?: number; vz?: number; w?: number }>;
  /** Overrides for idealised experiments. A given discE is constant at every speed. */
  ideal?: { discE?: number; discMu?: number; mu?: number; pegE?: number; pegMu?: number };
  /** Called after every base step. */
  probe?: (t: number, bodies: readonly Body[]) => void;
}

const TOUCH = 1e-7;
/** At the hole: a gap under CLOSED metres is a contact, and one closing faster than KNOCK m/s rebounds. */
const CLOSED = 2e-6, KNOCK = 0.05;
const abs = (v: number): number => (v < 0 ? -v : v);

/** First time in [0, h] at which two centres d apart, with relative velocity v and acceleration a, are `rad` apart while closing. -1 if never. */
function timeOfImpact(dx: number, dz: number, vx: number, vz: number, ax: number, az: number, rad: number, h: number): number {
  const b = dx * vx + dz * vz;
  if (b >= 0) return -1;
  const c = dx * dx + dz * dz - rad * rad;
  if (c <= 2 * rad * TOUCH) return b < -PHYS.vRest * rad ? 0 : -1;
  const a = vx * vx + vz * vz;
  const q = b * b - a * c;
  if (q < 0) return -1;
  let t = c / (-b + Math.sqrt(q));
  if (t > h * 1.05 + 1e-9) return -1;
  for (let k = 0; k < 4; k++) {
    const px = dx + t * (vx + 0.5 * ax * t), pz = dz + t * (vz + 0.5 * az * t);
    const slope = 2 * (px * (vx + ax * t) + pz * (vz + az * t));
    if (slope > -1e-9) break;
    const step = (px * px + pz * pz - rad * rad) / slope;
    t -= step;
    if (abs(step) < 1e-15) break;
  }
  if (t < 0) t = 0;
  return t <= h ? t : -1;
}

function contactKey(c: Contact): number {
  const i = c.i.id, j = c.j ? c.j.id : 0;
  return c.j ? (i < j ? i * 1e6 + j : j * 1e6 + i) : -(i * 100 + c.peg + 1);
}

class Sim {
  bodies: Body[] = [];
  time = 0;
  dt: number;
  events: SimEvent[] = [];
  contacts: Array<[number, number]> = [];
  /** Pairs currently touching, so that one lasting touch is one contact. */
  private touching = new Set<number>();
  private discE: number; private discMu: number; private mu: number; private pegE: number; private pegMu: number; private constE: boolean;

  constructor(opt: SimOptions) {
    const o = opt.ideal ?? {};
    this.dt = opt.dt ?? PHYS.dt;
    this.constE = o.discE !== undefined;
    this.discE = o.discE ?? PHYS.discE; this.discMu = o.discMu ?? PHYS.discMu; this.mu = o.mu ?? PHYS.mu;
    this.pegE = o.pegE ?? PHYS.pegE; this.pegMu = o.pegMu ?? PHYS.pegMu;
  }

  add(id: number, x: number, z: number, vx: number, vz: number, w: number, mu = this.mu): void {
    const b: Body = {
      id, mode: SURFACE, x, z, vx, vz, w, ang: 0, a: 0, aw: 0, ax: 0, az: 0, y: 0, vy: 0, tx: 0, tz: 0, tvx: 0, tvz: 0,
      awake: false, landed: false, airborne: false, lastRim: -1, lifted: false, moved: false, mu,
    };
    const d = Math.sqrt(x * x + z * z);
    if (d < HOLE_TIP_R - 2e-5) this.enterHole(b);
    else if (d > EDGE_R) this.enterDitch(b);
    this.bodies.push(b);
  }

  private log(kind: SimEventKind, a: number, b: number | undefined, speed: number, x: number, z: number): void {
    const e: SimEvent = { t: grid(this.time, 1e5), kind, a, speed: grid(speed, 1e5), x: grid(x, 1e5), z: grid(z, 1e5) };
    if (b !== undefined) e.b = b;
    this.events.push(e);
  }

  // ---- friction on the surface: midpoint rule on the coupled slide/spin equations

  private friction(b: Body, h: number): void {
    const v = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
    if (b.mode !== SURFACE || (v === 0 && b.w === 0)) { b.a = 0; b.aw = 0; b.ax = 0; b.az = 0; return; }
    const wa = abs(b.w), F = b.mu * PHYS.g, G = F * RO * INV_I;
    let a: number, aw: number;
    if (wa === 0) { a = F; aw = 0; } else {
      let s = v / (v + wa * RO);
      a = F * lookup(FT, s); aw = G * lookup(GT, s);
      // Slide and spin end together; do not look past that moment.
      const life = Math.max(a > 0 ? v / a : 0, aw > 0 ? wa / aw : 0);
      const m = 0.5 * (h < life ? h : life);
      const v2 = v - a * m, w2 = wa - aw * m;
      if (v2 > 0 && w2 > 0) { s = v2 / (v2 + w2 * RO); a = F * lookup(FT, s); aw = G * lookup(GT, s); }
    }
    b.a = a; b.aw = b.w < 0 ? -aw : aw;
    if (v > 0) { b.ax = (-a * b.vx) / v; b.az = (-a * b.vz) / v; } else { b.a = 0; b.ax = 0; b.az = 0; }
  }

  private advance(h: number): void {
    for (const b of this.bodies) {
      if (b.mode === DITCH) continue;
      if (b.vx !== 0 || b.vz !== 0) {
        const v = Math.sqrt(b.vx * b.vx + b.vz * b.vz), v1 = v - b.a * h;
        b.moved = true;
        b.x += h * (b.vx + 0.5 * b.ax * h); b.z += h * (b.vz + 0.5 * b.az * h);
        if (v1 <= 1e-9) { b.vx = 0; b.vz = 0; } else { const k = v1 / v; b.vx *= k; b.vz *= k; }
      }
      if (b.w !== 0) {
        const w1 = b.w - b.aw * h;
        if (w1 * b.w <= 0 || abs(w1) < 1e-7) { if (b.aw !== 0) b.ang += (b.w * b.w) / (2 * b.aw); b.w = 0; }
        else { b.ang += 0.5 * (b.w + w1) * h; b.w = w1; }
      }
    }
    this.time += h;
  }

  // ---- contacts

  /** Pairs closer than `reach`. With `live`, only pairs in which something moves. */
  private gather(out: Contact[], reach: number, live: boolean): void {
    out.length = 0;
    const B = this.bodies, n = B.length, dd = D + reach, pp = PEG_D + reach;
    for (let p = 0; p < n; p++) {
      const i = B[p]!;
      if (i.mode === DITCH) continue;
      const still = live && i.vx === 0 && i.vz === 0 && i.w === 0;
      for (let q = p + 1; q < n; q++) {
        const j = B[q]!;
        if (j.mode === DITCH || (still && j.vx === 0 && j.vz === 0 && j.w === 0)) continue;
        const dx = j.x - i.x, dz = j.z - i.z;
        if (dx > dd || dx < -dd) continue;
        const d2 = dx * dx + dz * dz;
        if (d2 > dd * dd) continue;
        const d = Math.sqrt(d2), ok = d > 1e-9;
        out.push({ i, j, peg: -1, nx: ok ? dx / d : 0, nz: ok ? dz / d : 1, vn0: 0, e: 0, mu: this.discMu, jn: 0, jt: 0 });
      }
      if (still) continue;
      const r2 = i.x * i.x + i.z * i.z;
      if (r2 > (PEG_RING + pp) * (PEG_RING + pp) || r2 < (PEG_RING - pp) * (PEG_RING - pp)) continue;
      for (let k = 0; k < NPEG; k++) {
        const g = PEGS[k]!, dx = g.x - i.x, dz = g.z - i.z, d2 = dx * dx + dz * dz;
        if (d2 > pp * pp) continue;
        const d = Math.sqrt(d2), ok = d > 1e-9;
        out.push({ i, j: null, peg: k, nx: ok ? dx / d : 0, nz: ok ? dz / d : 1, vn0: 0, e: 0, mu: this.pegMu, jn: 0, jt: 0 });
      }
    }
  }

  private static vn(c: Contact): number {
    const i = c.i, j = c.j;
    return j ? (j.vx - i.vx) * c.nx + (j.vz - i.vz) * c.nz : -(i.vx * c.nx + i.vz * c.nz);
  }
  /** Impulse jn along the normal and jt along the tangent (nz, -nx), on j; the opposite on i. */
  private static push(c: Contact, jn: number, jt: number): void {
    const i = c.i, j = c.j, px = c.nx * jn + c.nz * jt, pz = c.nz * jn - c.nx * jt, dw = R * jt * INV_I;
    i.vx -= px; i.vz -= pz; i.w -= dw;
    if (j) { j.vx += px; j.vz += pz; j.w -= dw; }
  }
  private restitution(c: Contact, v: number): number {
    if (c.j && this.constE) return this.discE;
    const soft = (v * v) / (v * v + PHYS.eSoft * PHYS.eSoft);
    return (c.j ? this.discE - (PHYS.discEDrop * v) / (v + PHYS.eHalf) : this.pegE - (PHYS.pegEDrop * v) / (v + PHYS.eHalf)) * soft;
  }

  /** Resolve a set of contacts that act at the same instant. Newton restitution on each, Coulomb friction with stick or slip on each. */
  private solveGroup(g: Contact[]): void {
    for (const c of g) { c.jn = 0; c.jt = 0; }
    const rounds = g.length === 1 ? 1 : 200;
    for (let it = 0; it < rounds; it++) {
      let worst = 0;
      for (const c of g) {
        let dj = (-c.e * c.vn0 - Sim.vn(c)) / (c.j ? 2 : 1);
        if (c.jn + dj < 0) dj = -c.jn;
        c.jn += dj;
        if (dj !== 0) Sim.push(c, dj, 0);
        worst = Math.max(worst, abs(dj));
      }
      for (const c of g) {
        const i = c.i, j = c.j;
        const slip = j ? (j.vx - i.vx) * c.nz - (j.vz - i.vz) * c.nx - R * (j.w + i.w) : -(i.vx * c.nz - i.vz * c.nx) - R * i.w;
        const lim = c.mu * c.jn;
        // Tangential inverse mass: translation plus spin, 1 + r^2 / k^2 = 3 per disc.
        const want = clamp(c.jt - slip / (j ? 6 : 3), -lim, lim), dj = want - c.jt;
        c.jt = want;
        if (dj !== 0) Sim.push(c, 0, dj);
        worst = Math.max(worst, abs(dj));
      }
      if (worst < 1e-13) break;
    }
  }

  private energy(): number {
    let e = 0;
    for (const b of this.bodies) e += b.vx * b.vx + b.vz * b.vz + (b.w * b.w) / INV_I;
    return e;
  }

  private note(c: Contact, speed: number): void {
    const key = contactKey(c), fresh = !this.touching.has(key);
    this.touching.add(key);
    if (!fresh && speed < 0.02) return;
    let a = c.i, b = c.j, nx = c.nx, nz = c.nz;
    if (b) {
      // The striker is the one moving faster along the line of centres.
      const va = a.vx * nx + a.vz * nz, vb = -(b.vx * nx + b.vz * nz);
      if (vb > va) { const t = a; a = b; b = t; nx = -nx; nz = -nz; }
      this.contacts.push([a.id, b.id]);
      this.log('disc', a.id, b.id, speed, a.x + nx * R, a.z + nz * R);
    } else this.log('peg', a.id, c.peg, speed, a.x + nx * R, a.z + nz * R);
  }

  private list: Contact[] = [];
  /**
   * Collisions at this instant. The fastest-closing contact goes first and hands its momentum on, as a shock wave runs through touching wood
   * (this is what makes a Newton's cradle work). Contacts closing equally fast are truly simultaneous and are solved together, so the answer
   * does not depend on the order of the discs.
   */
  private collide(): void {
    const L = this.list, g: Contact[] = [];
    this.gather(L, TOUCH * 2, false);
    for (let it = 0; it < 400; it++) {
      let m = 0;
      for (const c of L) { c.vn0 = Sim.vn(c); if (c.vn0 < m) m = c.vn0; }
      if (m > -1e-9) return;
      g.length = 0;
      for (const c of L) if (c.vn0 <= m * (1 - 1e-7)) g.push(c);
      for (const c of g) { this.note(c, -c.vn0); c.e = it < 200 ? this.restitution(c, -c.vn0) : 0; }
      if (g.length === 1) { this.solveGroup(g); continue; }
      // Restitution on several contacts with friction can, in rare layouts, create energy; then rebound less.
      const before = this.energy(), save = this.bodies.map((b) => [b.vx, b.vz, b.w] as const);
      for (let tries = 0; tries < 12; tries++) {
        this.solveGroup(g);
        if (this.energy() <= before * (1 + 1e-12)) break;
        this.bodies.forEach((b, k) => { [b.vx, b.vz, b.w] = save[k]!; });
        for (const c of g) c.e = tries === 10 ? 0 : c.e * 0.7;
      }
    }
  }

  /** Discs already touching and drifting together share their motion without rebound. */
  private hold(): void {
    const L = this.list;
    this.gather(L, 1e-6, true);
    if (L.length === 0) return;
    const g: Contact[] = [];
    for (let pass = 0; pass < 8; pass++) {
      let again = false;
      for (const c of L) {
        c.vn0 = Sim.vn(c); c.e = 0;
        if (c.vn0 < -1e-12 && c.vn0 >= -PHYS.vRest && !g.includes(c)) { this.note(c, -c.vn0); g.push(c); again = true; }
      }
      if (!again) break;
      this.solveGroup(g);
    }
  }

  /** Remove the micrometre overlaps left by held contacts. No velocity is added. */
  private separate(all: boolean): void {
    const L = this.list;
    this.gather(L, 0, !all);
    if (L.length === 0) return;
    const work = all ? L.slice() : L.filter((c) => c.i.vx !== 0 || c.i.vz !== 0 || (c.j !== null && (c.j.vx !== 0 || c.j.vz !== 0)));
    for (let it = 0; it < 40 && work.length > 0; it++) {
      let worst = 0;
      for (const c of work) {
        const i = c.i, j = c.j, o = j ?? PEGS[c.peg]!;
        const dx = o.x - i.x, dz = o.z - i.z, d = Math.sqrt(dx * dx + dz * dz), over = (j ? D : PEG_D) - d;
        // Two discs that were left a rounding error too close last time, and have not been touched since, stay where they are.
        if (over < 1e-9 || (over < 1.5e-5 && !i.moved && !(j && j.moved))) continue;
        if (over > worst) worst = over;
        const nx = d > 1e-9 ? dx / d : 0, nz = d > 1e-9 ? dz / d : 1;
        const fi = i.mode === HOLE && i.landed ? 0 : 1, fj = !j || (j.mode === HOLE && j.landed) ? 0 : 1;
        const k = over / (fi + fj || 1);
        i.x -= nx * k * fi; i.z -= nz * k * fi;
        if (j) { j.x += nx * k * fj; j.z += nz * k * fj; }
      }
      if (worst < 1e-8) break;
      if (all) { this.gather(L, 0, false); for (const c of L) if (!work.some((w) => w.i === c.i && w.j === c.j && w.peg === c.peg)) work.push(c); }
    }
  }
  /** Final clean-up of everything lying still. */
  settle(): void { this.separate(true); }

  private untouch(): void {
    if (this.touching.size === 0) return;
    this.gather(this.list, 1e-5, true);
    const now = new Set<number>();
    for (const c of this.list) now.add(contactKey(c));
    for (const k of this.touching) if (!now.has(k)) this.touching.delete(k);
  }

  // ---- one step with events inside it

  private flow(h: number): void {
    const B = this.bodies, n = B.length;
    let left = h;
    for (let guard = 0; guard < 500 && left > 0; guard++) {
      let t = left, what = 0, who: Body | null = null;
      for (const b of B) {
        this.friction(b, left);
        if (b.a > 0) { const stop = Math.sqrt(b.vx * b.vx + b.vz * b.vz) / b.a; if (stop < t) t = stop; }
      }
      for (let p = 0; p < n; p++) {
        const i = B[p]!;
        if (i.mode === DITCH) continue;
        const iv = i.vx !== 0 || i.vz !== 0;
        for (let q = p + 1; q < n; q++) {
          const j = B[q]!;
          if (j.mode === DITCH || (!iv && j.vx === 0 && j.vz === 0)) continue;
          const k = timeOfImpact(j.x - i.x, j.z - i.z, j.vx - i.vx, j.vz - i.vz, j.ax - i.ax, j.az - i.az, D, t);
          if (k >= 0) { t = k; what = 1; }
        }
        if (!iv) continue;
        const d2 = i.x * i.x + i.z * i.z;
        const far = Math.sqrt(d2), step = Math.sqrt(i.vx * i.vx + i.vz * i.vz) * t;
        if (far - step < PEG_RING + PEG_D + TOUCH && far + step > PEG_RING - PEG_D - TOUCH) {
          for (let k = 0; k < NPEG; k++) {
            const g = PEGS[k]!, s = timeOfImpact(g.x - i.x, g.z - i.z, -i.vx, -i.vz, -i.ax, -i.az, PEG_D, t);
            if (s >= 0) { t = s; what = 1; }
          }
        }
        if (i.mode === SURFACE && far - step <= HOLE_TIP_R) {
          const inward = i.x * i.vx + i.z * i.vz < 0;
          const s = !inward ? -1 : far <= HOLE_TIP_R + 2e-7 ? 0 : timeOfImpact(-i.x, -i.z, -i.vx, -i.vz, -i.ax, -i.az, HOLE_TIP_R, t);
          if (s >= 0) { t = s; what = 2; who = i; }
        }
        if (far + step >= EDGE_R) {
          const a = i.vx * i.vx + i.vz * i.vz, b = i.x * i.vx + i.z * i.vz, c = d2 - EDGE_R * EDGE_R;
          const s = c >= 0 ? 0 : (-b + Math.sqrt(b * b - a * c)) / a;
          if (s < t) { t = s; what = 3; who = i; }
        }
      }
      this.advance(t);
      left -= t;
      if (what === 1) this.collide();
      else if (what === 2) { this.enterHole(who!); this.flowHole(left); return; }
      else if (what === 3) this.enterDitch(who!);
      else if (left < 1e-15) break;
    }
  }

  /** Speed of the fastest disc at the hole, 0 if one is only still hopping beyond it, -1 if none is awake. */
  private holeActive(): number {
    let v = -1;
    for (const b of this.bodies) {
      if (b.mode !== HOLE) continue;
      // A sunk disc that was struck wakes up.
      if (!b.awake && (b.vx !== 0 || b.vz !== 0 || b.w !== 0)) b.awake = true;
      if (!b.awake) continue;
      // Past the lip a hopping disc only has flat wood below it and needs no fine travel.
      const near = b.x * b.x + b.z * b.z < (LIP_R + R) * (LIP_R + R);
      v = Math.max(v, near ? Math.sqrt(b.vx * b.vx + b.vz * b.vz) : 0);
    }
    return v;
  }

  /** While a disc is over the hole everything runs in short substeps. */
  private flowHole(h: number): void {
    let left = h;
    while (left > 1e-12) {
      const v = this.holeActive();
      if (v < 0) { this.flow(left); return; }
      let k = Math.min(left, this.dt / PHYS.holeSubsteps);
      const travel = PHYS.holeTravel * (this.dt / PHYS.dt);
      if (v * k > travel) k = travel / v;
      const list = this.bodies.filter((b) => b.mode === HOLE && b.awake);
      for (const b of list) k = Math.min(k, this.holeReach(b));
      for (const b of list) this.holeForces(b, k);
      this.hold();
      this.flow(k);
      for (const b of list) this.holeMove(b, k);
      left -= k;
    }
  }

  step(): void {
    this.hold();
    if (this.holeActive() >= 0) this.flowHole(this.dt); else this.flow(this.dt);
    this.separate(false);
    this.untouch();
    this.ditchStep(this.dt);
  }

  moving(playOnly: boolean): boolean {
    for (const b of this.bodies) if ((b.awake && !(playOnly && b.mode === DITCH)) || (b.mode !== DITCH && (b.vx !== 0 || b.vz !== 0 || b.w !== 0))) return true;
    return false;
  }

  // ---- the 20 hole

  private enterHole(b: Body): void { b.mode = HOLE; b.awake = true; b.lifted = true; b.a = 0; b.aw = 0; b.ax = 0; b.az = 0; }

  private rows = new Float64Array(7 * 16);
  private rowCount = 0;
  private row(hx: number, hz: number, ny: number, jx: number, jz: number, gap: number, kind: number): void {
    const r = this.rows, k = 7 * this.rowCount++;
    r[k] = hx; r[k + 1] = hz; r[k + 2] = ny; r[k + 3] = jx; r[k + 4] = jz; r[k + 5] = gap; r[k + 6] = kind;
  }
  /**
   * Contact rows of a disc over the hole: [hx, hz, ny, jx, jz, gap, kind]. The first three are the contact normal, jx/jz its lever on the two tilt
   * rates, gap the distance still open (negative = overlap). kind 0: underside on flat wood; 1: rim on the rounded lip; 2: underside bridging the lip.
   */
  private holeRows(b: Body): number {
    this.rowCount = 0;
    const d = Math.sqrt(b.x * b.x + b.z * b.z);
    const ux = d > 1e-9 ? b.x / d : 0, uz = d > 1e-9 ? b.z / d : 1;
    const ground = -HOLE_DEPTH;
    // Rim points facing the lip: the nearest one and, because a tilted disc digs in beside it, two on either side.
    for (let k = 0; k < RIM_FAN.length; k += 2) {
      const c = RIM_FAN[k]!, q = RIM_FAN[k + 1]!;
      const sx = ux * c + uz * q, sz = uz * c - ux * q, slope = b.tx * sx + b.tz * sz;
      const px = b.x + sx * FLAT_R, pz = b.z + sz * FLAT_R, far = Math.sqrt(px * px + pz * pz);
      const X = LIP_R - far;
      // Where the disc leans up out of the hole its sloping underside, not its rim, lies on the lip: the push is then square to the underside.
      const lean = slope > 0 ? 1 : 0;
      if (X <= 0) { this.row(-b.tx * lean, -b.tz * lean, 1, sx * FLAT_R, sz * FLAT_R, b.y + slope * FLAT_R, 0); continue; }
      const Y = ROUND + b.y + slope * R;
      let nh = 1, ny = 0, gap = X - ROUND;
      if (Y > 0) { const l = Math.sqrt(X * X + Y * Y); nh = X / l; ny = Y / l; gap = l - ROUND; }
      const hx = (-nh * px) / far - b.tx * lean * ny, hz = (-nh * pz) / far - b.tz * lean * ny, drop = Math.max(0, DISC.h / 2 + b.y) * PHYS.lipLever;
      this.row(hx, hz, ny, sx * ny * R + hx * drop, sz * ny * R + hz * drop, gap, 1);
      if (k === 0) this.row(0, 0, 1, sx * FLAT_R, sz * FLAT_R, b.y + slope * FLAT_R - ground, 0);
    }
    // Bridging points where the underside crosses the lip.
    if (d > LIP_R - FLAT_R && d < LIP_R + FLAT_R) {
      const a = (d * d + LIP_R * LIP_R - FLAT_R * FLAT_R) / (2 * d), k = Math.sqrt(Math.max(0, LIP_R * LIP_R - a * a));
      for (let s = -1; s <= 1; s += 2) {
        const sx = ux * (a - d) + uz * k * s, sz = uz * (a - d) - ux * k * s;
        this.row(-b.tx, -b.tz, 1, sx, sz, b.y + b.tx * sx + b.tz * sz, 2);
      }
    }
    // The three other quarter points of the underside, over wood or over the hole's floor.
    for (let q = 0; q < 3; q++) {
      const sx = (q === 0 ? -ux : q === 1 ? uz : -uz) * FLAT_R, sz = (q === 0 ? -uz : q === 1 ? -ux : ux) * FLAT_R;
      const px = b.x + sx, pz = b.z + sz;
      this.row(0, 0, 1, sx, sz, b.y + b.tx * sx + b.tz * sz - (px * px + pz * pz > LIP_R * LIP_R ? 0 : ground), 0);
    }
    // The lowest point of a leaning disc, which can lie between those: without it a disc coming down slantwise sinks into the wood.
    const lean = Math.sqrt(b.tx * b.tx + b.tz * b.tz);
    if (lean > 1e-3) {
      const sx = (-b.tx / lean) * FLAT_R, sz = (-b.tz / lean) * FLAT_R, px = b.x + sx, pz = b.z + sz;
      this.row(0, 0, 1, sx, sz, b.y - lean * FLAT_R - (px * px + pz * pz > LIP_R * LIP_R ? 0 : ground), 0);
    }
    return this.rowCount;
  }

  /** Time until the next blow against lip or wood, so that a substep ends on it and the push has the direction of the true point of contact. */
  private holeReach(b: Body): number {
    const n = this.holeRows(b), r = this.rows;
    let t = 1;
    for (let o = 0; o < 7 * n; o += 7) {
      const gap = r[o + 5]!, vn = r[o]! * b.vx + r[o + 1]! * b.vz + r[o + 2]! * b.vy + r[o + 3]! * b.tvx + r[o + 4]! * b.tvz;
      if (gap > CLOSED && vn < -KNOCK && gap < -vn * t) t = gap / -vn;
    }
    return Math.max(t, 1e-6);
  }

  private rowJ = new Float64Array(16);
  private rowT = new Float64Array(16);
  private rowK = new Float64Array(16);
  /** Most each row may push in this substep, and whether the disc is riding over the lip rather than being stopped by it. */
  private rowM = new Float64Array(16);
  private riding = false;
  private holeForces(b: Body, h: number): void {
    b.vy -= GRAV * h;
    const n = this.holeRows(b), r = this.rows, J = this.rowJ, T = this.rowT, K = this.rowK, M = this.rowM, end = 7 * n;
    this.riding = false;
    for (let k = 0, o = 0; k < n; k++, o += 7) {
      const hx = r[o]!, hz = r[o + 1]!, ny = r[o + 2]!, jx = r[o + 3]!, jz = r[o + 4]!, gap = r[o + 5]!, kind = r[o + 6]!;
      const vn = hx * b.vx + hz * b.vz + ny * b.vy + jx * b.tvx + jz * b.tvz;
      // A closed contact rebounds; an open one may close by no more than its gap.
      let target = gap > CLOSED ? -gap / h : 0;
      if (vn < -KNOCK && gap <= CLOSED) {
        target = -(kind === 1 ? PHYS.lipE : PHYS.floorE) * vn;
        const nh = Math.sqrt(hx * hx + hz * hz);
        if (kind === 1 && nh > 0.1 && this.time - b.lastRim > 0.004) { this.log('rim', b.id, undefined, -vn, b.x - (hx / nh) * R, b.z - (hz / nh) * R); b.lastRim = this.time; }
        if (kind === 0 && !b.landed && b.y < -HOLE_DEPTH * 0.4) { b.landed = true; this.log('hole', b.id, undefined, -vn, b.x, b.z); }
      }
      T[k] = target; J[k] = 0;
      K[k] = hx * hx + hz * hz + ny * ny + (jx * jx + jz * jz) / K2;
      M[k] = Infinity;
      if (kind === 1 && ny > 0 && vn < -KNOCK) {
        // How far the rim is below riding clear over the lip; a stiff spring of that compression bounds the push.
        const deep = ROUND * (1 - ny);
        if (deep * PHYS.lipGive < -vn) { M[k] = (PHYS.lipGive * PHYS.lipGive * deep * h) / K[k]!; this.riding = true; }
      }
    }
    let { vx, vz, vy, tvx, tvz } = b;
    for (let it = 0; it < 24; it++) {
      let worst = 0;
      for (let k = 0, o = 0; o < end; k++, o += 7) {
        const hx = r[o]!, hz = r[o + 1]!, ny = r[o + 2]!, jx = r[o + 3]!, jz = r[o + 4]!, j = J[k]!;
        let dj = (T[k]! - (hx * vx + hz * vz + ny * vy + jx * tvx + jz * tvz)) / K[k]!;
        if (j + dj < 0) dj = -j; else if (j + dj > M[k]!) dj = M[k]! - j;
        if (dj === 0) continue;
        J[k] = j + dj; if (abs(dj) > worst) worst = abs(dj);
        vx += hx * dj; vz += hz * dj; vy += ny * dj; tvx += (jx * dj) / K2; tvz += (jz * dj) / K2;
      }
      if (worst < 1e-9) break;
    }
    b.vx = vx; b.vz = vz; b.vy = vy; b.tvx = tvx; b.tvz = tvz;
    // Friction from the load actually carried, shared between slide and spin.
    let grip = 0, down = false;
    const leaning = b.tx * b.tx + b.tz * b.tz > 4e-4 && vx * vx + vz * vz < 0.0025;
    for (let k = 0, o = 0; k < n; k++, o += 7) {
      const j = J[k]!;
      if (j <= 0) continue;
      if (r[o + 6] === 0) down = true;
      const hx = r[o]!, hz = r[o + 1]!;
      grip += j * r[o + 2]! * (leaning ? PHYS.leanMu : b.mu);
      const nh = Math.sqrt(hx * hx + hz * hz);
      if (r[o + 6] !== 1 || nh < 1e-9) continue;
      const ux = -hx / nh, uz = -hz / nh;
      const slip = b.vx * uz - b.vz * ux + b.w * R, lim = LIP_MU * j, f = clamp(-slip / 3, -lim, lim);
      b.vx += uz * f; b.vz -= ux * f; b.w += R * INV_I * f;
    }
    if (down) { const k = 1 - PHYS.rockLoss * h; b.tvx *= k; b.tvz *= k; }
    this.swing(b, h);
    const v = Math.sqrt(b.vx * b.vx + b.vz * b.vz), wa = abs(b.w);
    if (grip <= 0 || (v === 0 && wa === 0)) return;
    const s = v / (v + wa * RO);
    const v1 = Math.max(0, v - grip * lookup(FT, s)), w1 = Math.max(0, wa - grip * lookup(GT, s) * RO * INV_I);
    if (v > 0) { b.vx *= v1 / v; b.vz *= v1 / v; }
    b.w = b.w < 0 ? -w1 : w1;
  }

  /** The lip swings a disc that has partly dropped toward the hole. Only its direction changes, not its speed. */
  private swing(b: Body, h: number): void {
    const low = Math.sqrt(b.tx * b.tx + b.tz * b.tz) * R - b.y, d = Math.sqrt(b.x * b.x + b.z * b.z), v = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
    if (low <= 1e-4 || b.y < -HOLE_DEPTH / 2 || b.y > 1e-4 || d < 1e-6 || v < 0.02) return;
    const side = (b.vz * b.x - b.vx * b.z) / (v * d); // sine of the angle between its way and the hole's centre
    const turn = (side * PHYS.lipSwing * Math.min(1, low / HOLE_DEPTH) * v * h) / HOLE_R, x = b.vx - turn * b.vz, z = b.vz + turn * b.vx, k = v / Math.sqrt(x * x + z * z);
    b.vx = x * k; b.vz = z * k;
  }

  private holeMove(b: Body, h: number): void {
    if (b.mode !== HOLE) return;
    b.y += b.vy * h; b.tx += b.tvx * h; b.tz += b.tvz * h;
    const tilt = Math.sqrt(b.tx * b.tx + b.tz * b.tz);
    if (tilt > 0.45) { const k = 0.45 / tilt; b.tx *= k; b.tz *= k; b.tvx *= 0.5; b.tvz *= 0.5; }
    const r = this.rows;
    for (let it = 0; it < 6; it++) {
      const n = this.holeRows(b);
      let o = -1, least = -1e-7;
      for (let k = 0; k < n; k++) if (r[7 * k + 5]! < least && !(this.riding && r[7 * k + 6] === 1)) { least = r[7 * k + 5]!; o = 7 * k; }
      if (o < 0) break;
      const hx = r[o]!, hz = r[o + 1]!, ny = r[o + 2]!, jx = r[o + 3]!, jz = r[o + 4]!;
      const j = -least / (hx * hx + hz * hz + ny * ny + (jx * jx + jz * jz) / K2);
      b.x += hx * j; b.z += hz * j; b.y += ny * j; b.tx += (jx * j) / K2; b.tz += (jz * j) / K2;
    }
    const d = Math.sqrt(b.x * b.x + b.z * b.z), v = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
    const flat = Math.sqrt(b.tx * b.tx + b.tz * b.tz) * R, rock = Math.sqrt(b.tvx * b.tvx + b.tvz * b.tvz) * R, vy = abs(b.vy);
    if (flat > 3e-5 || vy > 0.012 || rock > 0.012) return;
    if (abs(b.y) < 3e-5 && d > HOLE_TIP_R) {
      b.mode = SURFACE; b.awake = false; b.y = 0; b.vy = 0; b.tx = 0; b.tz = 0; b.tvx = 0; b.tvz = 0;
    } else if (b.y < -HOLE_DEPTH + 3e-5 && v < 0.005 && abs(b.w) < 1) {
      if (!b.landed) { b.landed = true; this.log('hole', b.id, undefined, vy, b.x, b.z); }
      b.awake = false; b.y = -HOLE_DEPTH; b.vx = 0; b.vz = 0; b.w = 0; b.vy = 0; b.tx = 0; b.tz = 0; b.tvx = 0; b.tvz = 0;
    }
  }

  // ---- ditch: for show only

  private enterDitch(b: Body): void {
    const hop = b.mode === HOLE && b.y > 0.0005, d = Math.sqrt(b.x * b.x + b.z * b.z);
    b.mode = DITCH; b.awake = true; b.lifted = true; b.landed = false; b.airborne = hop;
    // A disc still in the air after the hole flies on from where it is.
    if (hop) { b.tx = -(b.tx * b.x + b.tz * b.z) / d; b.tvx = -(b.tvx * b.x + b.tvz * b.z) / d; }
    else { b.tx = 0; b.tvx = 0; b.y = 0; b.vy = 0; }
    b.tz = 0; b.tvz = 0; b.ax = 0; b.az = 0; b.a = 0; b.aw = 0;
  }

  /** In the ditch tx is the outward-down slope and tvx its rate; the slope vector is written out when recording. */
  private ditchStep(h: number): void {
    const B = this.bodies, inner = EDGE_R + R, outer = EDGE_R + BOARD.ditchWidth - R, floor = -BOARD.ditchDepth;
    for (const b of B) {
      if (b.mode !== DITCH || !b.awake) continue;
      let d = Math.sqrt(b.x * b.x + b.z * b.z);
      let ux = b.x / d, uz = b.z / d;
      let vr = b.vx * ux + b.vz * uz, vt = b.vx * uz - b.vz * ux;
      if (!b.airborne) {
        // Tipping over the board's edge.
        const l = Math.max(d - EDGE_R, 0.0002);
        b.tvx += ((GRAV * l) / (K2 + l * l)) * h; b.tx += b.tvx * h;
        vr += ((GRAV * b.tx) / (1 + b.tx * b.tx)) * h;
        const y = -l * b.tx; b.vy = (y - b.y) / h; b.y = y;
        if (l > R * 0.8 || b.tx > 0.7) b.airborne = true;
      } else {
        b.vy -= GRAV * h; b.y += b.vy * h; b.tx += b.tvx * h;
        if (b.tx > 0.9) { b.tx = 0.9; b.tvx = 0; }
        if (b.y <= floor) {
          b.y = floor;
          if (!b.landed) { b.landed = true; this.log('ditch', b.id, undefined, Math.sqrt(b.vy * b.vy + vr * vr + vt * vt), b.x, b.z); }
          b.vy = b.vy < -0.08 ? -PHYS.ditchE * b.vy : 0;
          b.tvx = 0;
          const v = Math.sqrt(vr * vr + vt * vt), k = v > 0 ? Math.max(0, v - PHYS.ditchMu * GRAV * h) / v : 0;
          vr *= k; vt *= k;
          const w1 = Math.max(0, abs(b.w) - PHYS.ditchMu * GRAV * RO * 0.75 * INV_I * h);
          b.w = b.w < 0 ? -w1 : w1;
          b.tx *= 1 - 30 * h; if (abs(b.tx) < 1e-3) b.tx = 0;
        }
      }
      b.vx = ux * vr + uz * vt; b.vz = uz * vr - ux * vt;
      b.x += b.vx * h; b.z += b.vz * h; b.ang += b.w * h;
      d = Math.sqrt(b.x * b.x + b.z * b.z); ux = b.x / d; uz = b.z / d;
      if (d > outer) {
        vr = b.vx * ux + b.vz * uz;
        if (vr > 0.02) this.log('rail', b.id, undefined, vr, ux * (outer + R), uz * (outer + R));
        if (vr > 0) {
          b.vx -= ux * vr * (1 + PHYS.railE); b.vz -= uz * vr * (1 + PHYS.railE);
          const f = clamp(-(b.vx * uz - b.vz * ux + b.w * R) / 3, -0.3 * vr, 0.3 * vr);
          b.vx += uz * f; b.vz -= ux * f; b.w += f * R * INV_I;
        }
        b.x = ux * outer; b.z = uz * outer; d = outer;
      }
      if (b.airborne) {
        // Once below the surface the board's side keeps the disc out.
        const least = EDGE_R + R * Math.min(1, -b.y / 0.008);
        if (d < least) { b.x = ux * least; b.z = uz * least; vr = b.vx * ux + b.vz * uz; if (vr < 0) { b.vx -= ux * vr * 1.3; b.vz -= uz * vr * 1.3; } }
      }
      if (b.landed && b.y === floor && b.vy === 0 && b.tx === 0 && b.vx === 0 && b.vz === 0 && b.w === 0) b.awake = false;
    }
    // Discs that share the ditch lie side by side.
    for (let p = 0; p < B.length; p++) for (let q = p + 1; q < B.length; q++) {
      const i = B[p]!, j = B[q]!;
      if (i.mode !== DITCH || j.mode !== DITCH || !(i.landed && j.landed)) continue;
      const dx = j.x - i.x, dz = j.z - i.z, dd = Math.sqrt(dx * dx + dz * dz);
      if (dd >= D - 1e-5 || dd < 1e-9) continue;
      const nx = dx / dd, nz = dz / dd, over = (D - dd) * 0.5 * Math.min(1, 40 * h) + 1e-6, vn = (j.vx - i.vx) * nx + (j.vz - i.vz) * nz;
      i.x -= nx * over; i.z -= nz * over; j.x += nx * over; j.z += nz * over;
      if (vn < 0) { const k = vn * 0.6; i.vx += nx * k; i.vz += nz * k; j.vx -= nx * k; j.vz -= nz * k; }
      i.awake = true; j.awake = true;
      for (const b of [i, j]) { const d = Math.sqrt(b.x * b.x + b.z * b.z), c = clamp(d, inner, outer) / d; b.x *= c; b.z *= c; }
    }
  }
}

/** simulate() with options for tests, studies and search. */
export function simulateWith(board: readonly Disc[], seat: Seat, shot: Shot, discId: number, opt: SimOptions = {}): SimResult {
  const sim = new Sim(opt);
  const owner = new Map<number, Seat>();
  if (opt.bodies) for (const b of opt.bodies) sim.add(b.id, b.x, b.z, b.vx ?? 0, b.vz ?? 0, b.w ?? 0);
  else {
    const s = resolveShot(board, seat, shot), p = placePosition(seat, s.place), v = shotVelocity(seat, s);
    sim.add(discId, p.x, p.z, v.x, v.z, 0, s.wax && opt.ideal?.mu === undefined ? PHYS.muWax : undefined);
    // Order by distance from the shot disc: the result cannot depend on ids or on the order of `board`.
    const others = board.filter((d) => d.id !== discId).map((d) => ({ d, x: finite(d.x), z: finite(d.z) }))
      .map((o) => ({ ...o, q: (o.x - p.x) * (o.x - p.x) + (o.z - p.z) * (o.z - p.z) }))
      .sort((a, b) => a.q - b.q || a.x - b.x || a.z - b.z || a.d.id - b.d.id);
    for (const o of others) { sim.add(o.d.id, o.x, o.z, 0, 0, 0); owner.set(o.d.id, o.d.owner); }
  }
  owner.set(discId, seat);

  const playOnly = opt.playOnly === true, rec = opt.record !== false;
  const discs: Record<number, number[]> = {}, lift: Record<number, number[]> = {};
  let frames = 0;
  if (rec) for (const b of sim.bodies) discs[b.id] = [];
  const g5 = (v: number) => grid(v, 1e5);
  const frame = () => {
    frames++;
    if (!rec) return;
    for (const b of sim.bodies) {
      discs[b.id]!.push(g5(b.x), g5(b.z), g5(b.ang));
      if (!b.lifted) continue;
      const a = (lift[b.id] ??= new Array<number>((frames - 1) * 3).fill(0));
      if (b.mode === DITCH) { const d = Math.sqrt(b.x * b.x + b.z * b.z); a.push(g5(b.y), g5((-b.tx * b.x) / d), g5((-b.tx * b.z) / d)); }
      else a.push(g5(b.y), g5(b.tx), g5(b.tz));
    }
  };

  const per = Math.max(1, Math.round(1 / PHYS.fps / sim.dt)), cap = Math.round(PHYS.maxTime / sim.dt);
  frame();
  let n = 0;
  while (n < cap && sim.moving(playOnly)) {
    sim.step(); n++;
    opt.probe?.(n * sim.dt, sim.bodies);
    if (n % per === 0 && n < cap && sim.moving(playOnly)) frame();
  }
  sim.settle();
  if (n > 0) frame();

  const rest: Disc[] = [], sunk: number[] = [], ditched: number[] = [];
  for (const b of sim.bodies) {
    const x = g5(b.x), z = g5(b.z);
    if (b.mode === DITCH) ditched.push(b.id);
    else if (b.mode === HOLE && b.y < -HOLE_DEPTH / 4) sunk.push(b.id);
    else if (Math.sqrt(x * x + z * z) + R >= BOARD.outerLineR) ditched.push(b.id);
    else rest.push({ id: b.id, owner: owner.get(b.id) ?? 0, x, z });
  }
  const up = (a: number, b: number) => a - b;
  rest.sort((a, b) => a.id - b.id); sunk.sort(up); ditched.sort(up);
  const result: SimResult = {
    rest, sunk, ditched, contacts: sim.contacts, events: sim.events,
    trajectory: { fps: PHYS.fps, frames, discs }, duration: g5((frames - 1) / PHYS.fps),
  };
  if (rec && Object.keys(lift).length > 0) result.trajectory.lift = lift;
  return result;
}

/** Play a shot. Pure, and identical bit for bit in every JavaScript engine. The shot is first passed through resolveShot(). */
export function simulate(board: readonly Disc[], seat: Seat, shot: Shot, discId: number): SimResult {
  return simulateWith(board, seat, shot, discId);
}
