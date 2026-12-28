import { PEGS, simulateWith, type Disc, type SimOptions, type Body, type SimResult } from '../src/index.ts';

export function lcg(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
export function gauss(rnd: () => number): number { return Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()); }

/** n discs at random on the board, none overlapping. */
export function randomBoard(n: number, rnd: () => number): Disc[] {
  const b: Disc[] = [];
  for (let guard = 0; b.length < n && guard < 20000; guard++) {
    const r = 0.2885 * Math.sqrt(rnd()), a = rnd() * 2 * Math.PI, x = r * Math.sin(a), z = r * Math.cos(a);
    if (r < 0.0355 || b.some((o) => Math.hypot(o.x - x, o.z - z) < 0.03202) || PEGS.some((p) => Math.hypot(p.x - x, p.z - z) < 0.0208)) continue;
    b.push({ id: b.length + 1, owner: (b.length % 2) as 0 | 1, x: Math.round(x * 1e5) / 1e5, z: Math.round(z * 1e5) / 1e5 });
  }
  return b;
}
export type Start = NonNullable<SimOptions['bodies']>[number];
const NO_SHOT = { place: 0, aim: 0, power: 0 };
export function run(bodies: Start[], opt: Omit<SimOptions, 'bodies'> = {}): SimResult { return simulateWith([], 0, NO_SHOT, -1, { ...opt, bodies }); }

/** State of every body the first time `when` holds after a step, else at the end. */
export function until(bodies: Start[], when: (b: readonly Body[], t: number) => boolean, opt: Omit<SimOptions, 'bodies' | 'probe'> = {}): Map<number, Body> {
  let out: Body[] | null = null, last: Body[] = [];
  run(bodies, { ...opt, record: false, probe: (t, b) => { last = b.map((q) => ({ ...q })); if (!out && when(b, t)) out = last; } });
  return new Map((out ?? last).map((b) => [b.id, b]));
}
export const deg = (r: number): number => (r * 180) / Math.PI;
