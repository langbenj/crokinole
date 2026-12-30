import { BOARD, DISC } from './constants.ts';
import { clamp } from './dmath.ts';
import { firstContact, nearestFreePlace, placePosition, PLACE_MAX, resolveShot, simulateWith, speedToPower } from './physics.ts';
import { discValue, judge } from './rules.ts';
import type { Disc, GameState, Seat, Shot } from './types.ts';

export type BotLevel = 'easy' | 'medium' | 'hard';

/**
 * tries: shots played out in the head; finalists: how many of the best are looked at again with the bot's own error added, `repeats` times each;
 * aimSd (radians) and powerSd (fraction of speed): human error of the shot really played.
 */
const LEVELS: Record<BotLevel, { tries: number; finalists: number; repeats: number; aimSd: number; powerSd: number; /** share of shots that simply go wrong */ flub: number; /** the error grows by this share for each 20 already made this round (two at most): nobody sinks one after another */ nerves?: number }> = {
  easy: { tries: 12, finalists: 1, repeats: 0, aimSd: 0.055, powerSd: 0.14, flub: 0.10 }, // an ordinary man in a bar: the default
  // Measured against easy over 80 games: easy hits 64% of the time and knocks a disc off with 29%, medium 68% and 33%, hard 76% and 40%. The old hard, at 95% and 71%, never seemed to miss.
  medium: { tries: 18, finalists: 1, repeats: 0, aimSd: 0.046, powerSd: 0.13, flub: 0.10 },
  // Hard is the one who chooses best, not the one who never misses: her hand is about as steady as medium's.
  hard: { tries: 40, finalists: 3, repeats: 2, aimSd: 0.047, powerSd: 0.13, flub: 0.16, nerves: 0.4 },
};

interface Plan { place: number; aim: number; speed: number; score: number }

/** Board after the shot as the seat sees it: own points less the other's, with a little for discs that are hard to remove. */
function worth(board: readonly Disc[], twenties: readonly [number, number], seat: Seat): number {
  let v = 20 * (twenties[seat] - twenties[seat === 0 ? 1 : 0]);
  for (const d of board) {
    const r = Math.sqrt(d.x * d.x + d.z * d.z), sheltered = r > 0.06 && r < BOARD.line15R + DISC.r ? 1.5 : 0;
    v += (d.owner === seat ? 1 : -1) * (discValue(d) + sheltered - 6 * r);
  }
  return v;
}

/** Pick a shot. `rand` returns numbers in [0, 1); the same sequence always gives the same shot. */
export function chooseShot(state: GameState, seat: Seat, level: BotLevel, rand: () => number): Shot {
  const lv = LEVELS[level], board = state.board, id = state.nextDiscId, side = seat === 0 ? 1 : -1;
  const gauss = (): number => Math.sqrt(-2 * Math.log(1 - clamp(rand(), 0, 0.999999))) * Math.cos(2 * Math.PI * rand());
  const pick = <T>(a: readonly T[]): T => a[Math.min(a.length - 1, Math.floor(rand() * a.length))]!;
  const play = (p: Plan, aimErr: number, powErr: number): number => {
    const shot = { place: p.place, aim: p.aim + aimErr, power: speedToPower(p.speed * (1 + powErr)) };
    const sim = simulateWith(board, seat, shot, id, { record: false, playOnly: true });
    const r = judge(board, seat, id, sim);
    return worth(r.board, r.twenties, seat);
  };
  /** Aim angle from a place to a point, in the shooter's terms. */
  const aimAt = (place: number, x: number, z: number): number => {
    const p = placePosition(seat, place), fx = -p.x, fz = -p.z, tx = x - p.x, tz = z - p.z;
    return Math.atan2(tz * fx - tx * fz, tx * fx + tz * fz);
  };

  const foes = board.filter((d) => d.owner !== seat), mine = board.filter((d) => d.owner === seat);
  const plans: Plan[] = [];
  const add = (p: Plan) => { p.place = nearestFreePlace(board, seat, p.place); p.aim = clamp(p.aim, -1.4, 1.4); p.score = play(p, 0, 0); plans.push(p); };
  const somewhere = (): number => (rand() < 0.35 ? 0 : (rand() * 2 - 1) * PLACE_MAX);

  let guard = lv.tries * 12;
  while (plans.length < lv.tries && guard-- > 0) {
    const place = nearestFreePlace(board, seat, somewhere());
    if (foes.length === 0) {
      // Open board: draw to the hole, or now and then nudge one of our own in.
      const own = mine.length > 0 && rand() < 0.25 ? pick(mine) : null;
      const aim = own ? aimAt(place, own.x, own.z) + (rand() - 0.5) * 0.08 : (rand() - 0.5) * 0.004;
      if (!own && firstContact(board, seat, place, aim).kind !== 'none' && rand() < 0.8) continue;
      add({ place, aim, speed: own ? 1.1 + rand() : 1.16 + rand() * 0.16, score: 0 });
      continue;
    }
    // Aim at a disc of the other side, full or cut; skip most shots that something else blocks.
    const f = pick(foes), p = placePosition(seat, place);
    const dist = Math.sqrt((f.x - p.x) * (f.x - p.x) + (f.z - p.z) * (f.z - p.z));
    if (dist < 2.05 * DISC.r) continue;
    const cut = (rand() * 2 - 1) * 0.95, aim = aimAt(place, f.x, f.z) + Math.asin((cut * 2 * DISC.r) / dist);
    const hit = firstContact(board, seat, place, aim);
    if (!(hit.kind === 'disc' && hit.id === f.id) && rand() < 0.93) continue;
    // Enough to arrive with something left: v^2 = arrival^2 + 2 mu g distance.
    const arrive = 0.5 + 2.6 * rand() * rand();
    add({ place, aim, speed: Math.sqrt(arrive * arrive + 4.34 * dist), score: 0 });
  }
  if (plans.length === 0) add({ place: somewhere() * side, aim: 0, speed: 1.25, score: 0 });

  plans.sort((a, b) => b.score - a.score);
  let best = plans[0]!, bestMean = -Infinity;
  if (lv.repeats > 0) {
    for (const p of plans.slice(0, lv.finalists)) {
      let sum = p.score * 0.5;
      for (let k = 0; k < lv.repeats; k++) sum += play(p, gauss() * lv.aimSd, gauss() * lv.powerSd);
      const mean = sum / (lv.repeats + 0.5);
      if (mean > bestMean) { bestMean = mean; best = p; }
    }
  }
  const off = (rand() < lv.flub ? 2.2 : 1) * (1 + (lv.nerves ?? 0) * Math.min(2, state.twenties[seat]));
  return resolveShot(board, seat, { place: best.place, aim: best.aim + gauss() * lv.aimSd * off, power: speedToPower(best.speed * Math.max(0.4, 1 + gauss() * lv.powerSd * off)) });
}
