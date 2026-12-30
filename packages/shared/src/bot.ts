import { BOARD, DISC } from './constants.ts';
import { clamp } from './dmath.ts';
import { firstContact, nearestFreePlace, placePosition, PLACE_MAX, resolveShot, simulateWith, speedToPower } from './physics.ts';
import { discValue, judge } from './rules.ts';
import type { Disc, GameState, Seat, Shot } from './types.ts';

export type BotLevel = 'easy' | 'medium' | 'hard';

/** What a shot is meant to do. `any` is one tried on a hunch. */
export type Kind = 'draw' | 'raise' | 'stay' | 'peel' | 'ricochet' | 'through' | 'any';

/** How somebody plays: what comes to mind, how well it is thought over, and how steady the hand is. */
interface Player {
  /** shots tried on a hunch */ tries: number;
  /** shots he or she knows by name, and the most of them looked at */ knows: readonly Kind[]; named: number;
  /** how many of the best are thought over again, each with this many of the errors in SLIPS; 0: takes it for granted that nothing goes wrong */ finalists: number; slips: number;
  /** how much a disc in the open is marked down, 0..1: one behind a peg keeps its points */ shelter: number;
  /** with this many discs left to shoot, what counts is who wins the round and not by how much */ late: number;
  /** best answers of the other side that are looked at */ replies: number;
  /** what the other's points weigh beside one's own */ heed: number;
  /** points on top for the kinds of shot he or she is fond of */ likes: Partial<Record<Kind, number>>;
  /** human error of the shot really played: radians, and share of the speed */ aimSd: number; powerSd: number;
  /** share of shots that simply go wrong */ flub: number;
  /** the error grows by this share for each 20 already made this round (two at most): nobody sinks one after another */ nerves: number;
}
export const PLAYERS: Record<BotLevel, Player> = {
  // Milo: all for the fun of it. Sees the shot of his life in a ricochet, never the miss, and does not look behind him.
  easy: { tries: 10, knows: ['ricochet', 'raise'], named: 2, finalists: 1, slips: 0, shelter: 0, late: 0, replies: 0, heed: 1, likes: { ricochet: 3, raise: 2 }, aimSd: 0.055, powerSd: 0.14, flub: 0.10, nerves: 0 },
  // Ray: hit it full, take its place.
  medium: { tries: 7, knows: ['draw', 'stay'], named: 1, finalists: 1, slips: 0, shelter: 0, late: 0, replies: 0, heed: 1, likes: { stay: 1 }, aimSd: 0.046, powerSd: 0.13, flub: 0.10, nerves: 0 },
  // Measured over 500 games against the easy of old: points a round about 10 for Vera, 6 for Ray, -1 for Milo; a disc knocked off with 33%, 29% and 24% of the shots at one.
  // Vera has very nearly Ray's hand and misses almost as he does; above all her choices are better. At 11 the owner found her too hard, at 7 a little too easy. If she ever gets too strong, let her think less: more of anything here but `nerves` and `flub` makes her stronger.
  hard: { tries: 2, knows: ['draw', 'raise', 'stay', 'peel', 'ricochet', 'through'], named: 4, finalists: 2, slips: 1, shelter: 0.35, late: 3, replies: 1, heed: 1, likes: {}, aimSd: 0.0438, powerSd: 0.126, flub: 0.09, nerves: 0.4 },
};
/** Errors a shot is thought over with, in parts of one's own usual error: aim, speed. The same for every shot, so the shots are compared and not the luck. */
const SLIPS = [[0.8, -0.6], [-0.8, 0.6], [0.35, 1.1], [-0.35, -1.1], [1.5, 0.3], [-1.5, -0.3]] as const;
/** Twice friction times gravity: v^2 lost for every metre of sliding. */
const DRAG = 4.34, D = 2 * DISC.r;

export interface Plan { kind: Kind; place: number; aim: number; speed: number; score: number }

const other = (s: Seat): Seat => (s === 0 ? 1 : 0), far = (d: { x: number; z: number }): number => Math.sqrt(d.x * d.x + d.z * d.z);
/** Aim angle from a place to a point, in the shooter's terms. */
function aimAt(seat: Seat, place: number, x: number, z: number): number {
  const p = placePosition(seat, place), fx = -p.x, fz = -p.z, tx = x - p.x, tz = z - p.z;
  return Math.atan2(tz * fx - tx * fz, tx * fx + tz * fz);
}
/** Share of the lines from one side's shooting line that reach a disc first: 1 lies open, 0 is hidden behind pegs or other discs. */
export function openTo(board: readonly Disc[], d: Disc, foe: Seat): number {
  let n = 0;
  for (let i = -2; i <= 2; i++) {
    const place = (i / 2) * PLACE_MAX, p = placePosition(foe, place), dist = far({ x: d.x - p.x, z: d.z - p.z });
    if (dist <= D) { n += 3; continue; }
    for (let c = -1; c <= 1; c++) { const hit = firstContact(board, foe, place, aimAt(foe, place, d.x, d.z) + c * Math.asin((0.6 * D) / dist)); if (hit.kind === 'disc' && hit.id === d.id) n++; } // pegs have numbers too
  }
  return n / 15;
}

/** Normally spread around 0. */
const normal = (rand: () => number): number => Math.sqrt(-2 * Math.log(1 - clamp(rand(), 0, 0.999999))) * Math.cos(2 * Math.PI * rand());

/** The shot that is meant, before the hand has its say. */
export function think(state: GameState, seat: Seat, level: BotLevel, rand: () => number): Plan {
  const me = PLAYERS[level], board = state.board, id = state.nextDiscId, side = seat === 0 ? 1 : -1, foe = other(seat);
  const mineLeft = state.shotsLeft[seat] - 1, theirsLeft = state.shotsLeft[foe]; // once this shot is played
  const pick = <T>(a: readonly T[]): T => a[Math.min(a.length - 1, Math.floor(rand() * a.length))]!;

  /** A board as this player sees it. `made`: 20s this shot has brought. */
  const worth = (b: readonly Disc[], made: readonly [number, number]): number => {
    let v = 20 * (made[seat] - me.heed * made[foe]), margin = 20 * (state.twenties[seat] + made[seat] - state.twenties[foe] - made[foe]);
    for (const d of b) {
      const own = d.owner === seat, val = discValue(d), after = own ? theirsLeft : mineLeft; // shots still to come at this disc
      margin += own ? val : -val;
      const risk = me.shelter > 0 && after > 0 ? me.shelter * Math.min(1, after / 3) * openTo(b, d, own ? foe : seat) : 0;
      v += (own ? 1 : -me.heed) * (val * (1 - risk) - 6 * far(d));
    }
    if (mineLeft >= me.late) return v;
    // Near the end: how likely the round is won from here. Every shot to come moves the margin; the one who has more of them has the better of it.
    const left = mineLeft + theirsLeft, lead = margin + 8 * (mineLeft - theirsLeft), won = left === 0 ? (margin > 0 ? 1 : margin < 0 ? 0 : 0.5) : 1 / (1 + Math.exp(-lead / (6 * Math.sqrt(left))));
    return 60 * won + 0.1 * v;
  };
  const after = (b: readonly Disc[], who: Seat, p: { place: number; aim: number; speed: number }, no: number) => judge(b, who, no, simulateWith(b, who, { place: p.place, aim: p.aim, power: speedToPower(p.speed) }, no, { record: false, playOnly: true }));
  const play = (p: Plan, aimErr: number, powErr: number): number => { const r = after(board, seat, { place: p.place, aim: p.aim + aimErr, speed: p.speed * (1 + powErr) }, id); return worth(r.board, r.twenties); };

  const foes = board.filter((d) => d.owner !== seat), mine = board.filter((d) => d.owner === seat);
  const plans: Plan[] = [];
  const add = (kind: Kind, place: number, aim: number, speed: number) => { const p: Plan = { kind, place: nearestFreePlace(board, seat, place), aim: clamp(aim, -1.4, 1.4), speed, score: 0 }; p.score = play(p, 0, 0) + (me.likes[kind] ?? 0); plans.push(p); };
  const somewhere = (): number => (rand() < 0.35 ? 0 : (rand() * 2 - 1) * PLACE_MAX);

  // ---- shots with a name: worked out, not guessed. Every kind in turn, so that none crowds out the others.
  if (me.named > 0) {
    const ideas: Record<Kind, Array<[place: number, aim: number, speed: number]>> = { draw: [], raise: [], stay: [], peel: [], ricochet: [], through: [], any: [] };
    /** The shot that puts the centre of the disc at c just as it meets disc d (or nothing, for the hole), arriving at v. */
    const to = (kind: Kind, place: number, c: { x: number; z: number }, d: Disc | null, v: number) => {
      const p = placePosition(seat, place), aim = aimAt(seat, place, c.x, c.z), hit = firstContact(board, seat, place, aim), dist = far({ x: c.x - p.x, z: c.z - p.z });
      if (v > 3.6 || (d ? hit.id !== d.id || hit.kind !== 'disc' || far({ x: hit.x - c.x, z: hit.z - c.z }) > 0.006 : hit.kind !== 'none')) return;
      ideas[kind].push([place, aim, Math.sqrt(v * v + DRAG * dist)]);
    };
    const start = rand(), places = [0, 1, 2, 3, 4].map((i) => nearestFreePlace(board, seat, ((((i + start) / 2.5) % 2) - 1) * PLACE_MAX)); places.unshift(nearestFreePlace(board, seat, 0));
    for (const place of places) {
      const p = placePosition(seat, place);
      if (foes.length === 0) {
        // Soft enough that a miss stays in the fifteen.
        to('draw', place, { x: 0, z: 0 }, null, 0.33);
        for (const m of mine) { const r = far(m), c = { x: m.x * (1 + D / r), z: m.z * (1 + D / r) }; if (r > 0.03 && c.x * p.x + c.z * p.z > 0) to('raise', place, c, m, 1.08 * Math.sqrt(0.2 + DRAG * r)); }
        continue;
      }
      for (const f of foes) {
        const dx = f.x - p.x, dz = f.z - p.z, dist = far({ x: dx, z: dz }), ux = dx / dist, uz = dz / dist; if (dist < 1.1 * D) continue;
        const along = f.x * ux + f.z * uz, out = Math.sqrt(Math.max(0, along * along + BOARD.outerLineR ** 2 - far(f) ** 2)) - along; // how far it has to slide to be off
        to('stay', place, { x: f.x - ux * D, z: f.z - uz * D }, f, 1.3 * Math.sqrt(0.1 + DRAG * out)); // hard enough that a weak one still clears it
        for (const s of [-1, 1]) { const q = Math.sqrt(1 - 0.45 ** 2); to('peel', place, { x: f.x - (ux * q - uz * 0.45 * s) * D, z: f.z - (uz * q + ux * 0.45 * s) * D }, f, 2.7); }
        // The disc that shoots leaves along the tangent: the touch must be where the tangent runs through the hole.
        const r = far(f);
        if (r > 1.02 * D) for (const s of [-1, 1]) {
          const co = -D / r, si = s * Math.sqrt(1 - co * co), nx = (f.x * co - f.z * si) / r, nz = (f.z * co + f.x * si) / r, c = { x: f.x + nx * D, z: f.z + nz * D }, l = far(c), tx = -c.x / l, tz = -c.z / l;
          const wx = c.x - p.x, wz = c.z - p.z, w = far({ x: wx, z: wz }), part = (wx * tx + wz * tz) / w; // share of the speed that is left after the touch
          if (part > 0.35) to('ricochet', place, c, f, Math.sqrt(0.2 + DRAG * l) / part);
        }
        // One of our own in the way: through it.
        for (const m of mine) {
          const gx = f.x - m.x, gz = f.z - m.z, g = far({ x: gx, z: gz }); if (g < 1.02 * D || g > 0.16) continue;
          const c = { x: m.x - (gx / g) * D, z: m.z - (gz / g) * D }, cut = ((m.x - p.x) * gx + (m.z - p.z) * gz) / (g * far({ x: m.x - p.x, z: m.z - p.z })); if (cut > 0.75) to('through', place, c, m, 1.15 * Math.sqrt(0.3 + DRAG * (g + out)) / cut);
        }
      }
    }
    for (let n = 0, some = true; some && n < me.named;) { some = false; for (const k of me.knows) { const l = ideas[k]; if (l.length === 0 || n >= me.named) continue; const [i] = l.splice(Math.min(l.length - 1, Math.floor(rand() * l.length)), 1); add(k, ...i!); n++; some = true; } }
  }

  // ---- and some on a hunch
  const all = plans.length + me.tries; let guard = me.tries * 12;
  while (plans.length < all && guard-- > 0) {
    const place = nearestFreePlace(board, seat, somewhere());
    if (foes.length === 0) {
      // Open board: draw to the hole, or now and then nudge one of our own in.
      const own = mine.length > 0 && rand() < 0.25 ? pick(mine) : null;
      const aim = own ? aimAt(seat, place, own.x, own.z) + (rand() - 0.5) * 0.08 : (rand() - 0.5) * 0.004;
      if (!own && firstContact(board, seat, place, aim).kind !== 'none' && rand() < 0.8) continue;
      add('any', place, aim, own ? 1.1 + rand() : 1.16 + rand() * 0.16);
      continue;
    }
    // Aim at a disc of the other side, full or cut; skip most shots that something else blocks.
    const f = pick(foes), p = placePosition(seat, place);
    const dist = Math.sqrt((f.x - p.x) * (f.x - p.x) + (f.z - p.z) * (f.z - p.z));
    if (dist < 2.05 * DISC.r) continue;
    const cut = (rand() * 2 - 1) * 0.95, aim = aimAt(seat, place, f.x, f.z) + Math.asin((cut * 2 * DISC.r) / dist);
    const hit = firstContact(board, seat, place, aim);
    if (!(hit.kind === 'disc' && hit.id === f.id) && rand() < 0.93) continue;
    // Enough to arrive with something left: v^2 = arrival^2 + 2 mu g distance.
    const arrive = 0.5 + 2.6 * rand() * rand();
    add('any', place, aim, Math.sqrt(arrive * arrive + DRAG * dist));
  }
  if (plans.length === 0) add('any', somewhere() * side, 0, 1.25);

  /** What the other side's best answer is likely to cost: a full hit on one of ours, or the open hole. */
  const answer = (p: Plan): number => {
    const r = after(board, seat, p, id), now = worth(r.board, r.twenties); if (theirsLeft === 0) return 0;
    const targets = r.board.filter((d) => d.owner === seat).map((d) => ({ d, o: openTo(r.board, d, foe) * discValue(d) })).sort((a, b) => b.o - a.o).slice(0, me.replies);
    if (targets.length === 0) return 5;
    let worst = 0;
    for (const { d } of targets) for (const place of [0, 0.5, -0.5]) {
      const aim = aimAt(foe, place, d.x, d.z), hit = firstContact(r.board, foe, place, aim); if (hit.kind !== 'disc' || hit.id !== d.id) continue;
      const q = placePosition(foe, place), e = after(r.board, foe, { place, aim, speed: Math.sqrt(1.6 + DRAG * far({ x: d.x - q.x, z: d.z - q.z })) }, id + 1);
      worst = Math.max(worst, now - worth(e.board, [r.twenties[0] + e.twenties[0], r.twenties[1] + e.twenties[1]])); break;
    }
    return 0.4 * worst;
  };

  plans.sort((a, b) => b.score - a.score);
  let best = plans[0]!, bestMean = -Infinity;
  if (me.slips > 0) {
    // At most two of a kind: five cuts that differ by a hair are one idea.
    const seen: Partial<Record<Kind, number>> = {}, way = rand() < 0.5 ? -1 : 1, last: Plan[] = [];
    for (const p of plans) { const k = (seen[p.kind] = (seen[p.kind] ?? 0) + 1); if (last.length < me.finalists && (p.kind === 'any' || k <= 2)) last.push(p); }
    for (const p of last) {
      let sum = p.score; for (const [a, v] of SLIPS.slice(0, me.slips)) sum += play(p, way * a * me.aimSd, v * me.powerSd) + (me.likes[p.kind] ?? 0);
      const mean = sum / (me.slips + 1) - (me.replies > 0 ? answer(p) : 0);
      if (mean > bestMean) { bestMean = mean; best = p; }
    }
  }
  return best;
}

/** Pick a shot. `rand` returns numbers in [0, 1); the same sequence always gives the same shot. */
export function chooseShot(state: GameState, seat: Seat, level: BotLevel, rand: () => number): Shot {
  const me = PLAYERS[level], best = think(state, seat, level, rand), off = (rand() < me.flub ? 2.2 : 1) * (1 + me.nerves * Math.min(2, state.twenties[seat]));
  return resolveShot(state.board, seat, { place: best.place, aim: best.aim + normal(rand) * me.aimSd * off, power: speedToPower(best.speed * Math.max(0.4, 1 + normal(rand) * me.powerSd * off)) });
}
