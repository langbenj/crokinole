/** What an evening at the table asks of him, frame by frame: whole turns as the practice opponent and the scene drive them, gestures, changes of rest, and all of it cut short. */
import { BOARD, DISC, type Pose } from '@crok/shared';
import type { Character } from '../../src/people/cast.ts';
import { MOVES } from '../../src/people/moves.ts';
import type { Opponent } from '../../src/people/opponent.ts';

const P0: Pose = { side: 0, forward: 0, rise: 0, yaw: 0 }, clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
export interface Bit { name: string; len: number; /** before the clock starts */ pre?: (m: Opponent) => void; /** every frame, before the update; what it returns is where his disc is */ step?: (m: Opponent, t: number, dt: number) => { x: number; y: number; z: number } | null | void }
export interface Shot { place: number; aim: number; power: number; seed?: number }
/** One whole turn, like practice.ts `aim` seen through scene.ts: the disc comes from beside the board, over to the line, down, he lines up, winds up, flicks, leans back. */
export function turn({ place, aim, power, seed = 0 }: Shot): Bit {
  const take = 0.65, slide = 0.7 + 0.8 * Math.abs(place), down = take + slide + 0.26, trn = 1.1, load = 0.48 + 0.42 * power, hold = 0.3, shot = down + 0.26 + trn * 0.8 + load + hold, over = seed % 2 ? 0.08 : -0.08, past = seed % 2 ? 0.05 : -0.05;
  const way = Math.abs(place) > 0.12 ? Math.sign(place) : seed % 2 ? 1 : -1, far = Math.min(0.62, 0.4 + 0.25 * Math.abs(place));
  let hover = 0.026, sent = false, p = 0, a = 0, d = 0, w = 0, taken = -1, tick = -1, back: Pose | null = null, now: Pose = P0;
  return { name: `turn ${place} ${aim} ${power}`, len: shot + 2.6, pre: () => { hover = 0.026; sent = false; p = a = d = 0; tick = -1; back = null; now = P0; taken = -99; }, step(m, t, dt) {
    if (taken === -99) taken = -Math.min(1.2, m.pause?.() ?? 0); taken += dt;
    if (Math.floor(t / 0.05) !== tick && !sent) { tick = Math.floor(t / 0.05); const k = ease(t / (take + slide)), l = ease((t - down - 0.26 - trn * 0.8) / load), busy = k * (1 - 0.75 * l); now = { side: way * (far * k + 0.07 * busy * Math.sin(t * 2.5) + 0.035 * busy * Math.sin(t * 5.2)), forward: 0.3 * k + 0.05 * busy * Math.sin(t * 2), rise: 0, yaw: -place * 0.35 * k }; m.setPose(now); }
    if (sent) { const s = t - shot, k = 1 - ease(Math.floor(s / 0.066) / 14); back = { side: now.side * k, forward: now.forward * k, rise: 0, yaw: now.yaw * k }; m.setPose(back); return null; }
    const u = clamp((t - take) / slide), q = t - down - 0.26, W = q <= 0 ? 0 : ease(q / trn), f = 1 - Math.exp(-dt * 14); w = place * ease(u) + past * Math.sin(Math.PI * Math.max(0, (u - 0.55) / 0.45)); p += (w - p) * f; a += (aim * W + over * Math.sin(clamp(q / trn) * Math.PI) * (q > 0 ? 1 : 0) - a) * f; d += (power * ease((q - trn * 0.8) / load) - d) * f;
    if (t < down) hover += (0.026 - hover) * (1 - Math.exp(-dt * 11)); else hover = Math.max(0, hover - dt * (0.12 + (0.026 - Math.min(0.026, hover)) * 9));
    if (t > shot) { sent = true; m.setCarry(null); m.setAim({ place: p, aim: a, drag: d }); m.flick(); m.setAim(null); return null; }
    const e = ease(taken / 0.5), D = { x: 0.3 + (Math.sin(p) * BOARD.outerLineR - 0.3) * e, z: 0.455 + (Math.cos(p) * BOARD.outerLineR - 0.455) * e, y: -0.012 + (DISC.h / 2 + hover + 0.012) * e + 0.035 * Math.sin(Math.PI * e) };
    const held = taken >= 0 && (t < down || hover > 0); m.setCarry(held ? D : null); m.setAim(!held && taken >= 0 ? { place: p, aim: a, drag: d } : null); m.lookAt({ x: D.x, y: D.y, z: D.z } as never); return taken >= 0 ? D : null;
  } };
}
/** Something else happens at a moment of a bit. */
export const cut = (b: Bit, at: number, name: string, then: (m: Opponent) => void, more = 2): Bit => { let done = false; return { ...b, name: `${b.name} | ${name} at ${at}`, len: at + more, pre: (m) => { done = false; b.pre?.(m); }, step(m, t, dt) { if (t < at) return b.step?.(m, t, dt); if (!done) { done = true; m.setCarry(null); m.setAim(null); m.setPose(P0); m.lookAt(null); then(m); } return null; } }; };
export const SHOTS: Shot[] = [{ place: -0.74, aim: -0.1, power: 0.5 }, { place: -0.74, aim: 0.45, power: 0.8, seed: 1 }, { place: -0.35, aim: 0.2, power: 0.4 }, { place: 0, aim: 0, power: 0.35 }, { place: 0, aim: -0.4, power: 1, seed: 1 }, { place: 0, aim: 0.4, power: 0.7 }, { place: 0.35, aim: -0.2, power: 0.6, seed: 1 }, { place: 0.74, aim: 0.1, power: 0.45 }, { place: 0.74, aim: -0.45, power: 0.9, seed: 1 }];
export function course(who: Character): Bit[] {
  const own = { ...MOVES, ...who.moves }, out: Bit[] = SHOTS.map(turn), at = (len: number, name: string, steps: [number, (m: Opponent) => void][], pre?: (m: Opponent) => void): void => { let i = 0; out.push({ name, len, pre: (m) => { i = 0; pre?.(m); }, step(m, t) { while (i < steps.length && steps[i]![0] <= t) steps[i++]![1](m); return null; } }); };
  for (const n in own) for (const f of [false, true]) if (own[n]!.keys.length > 1 || own[n]!.keys[0]!.r) at(own[n]!.len + 1, `${n}${f ? ' flipped' : ''}`, [[0.05, (m) => m.move(n, f)]]);
  for (const [a, b] of [['folded', 'apart'], ['apart', 'folded'], ['folded', 'brace'], ['brace', 'folded']] as const) at(1.8, `${a} to ${b}`, [[0.1, (m) => m.hold(b)]], (m) => m.hold(a));
  const T = turn(SHOTS[1]!), Q = turn(SHOTS[8]!), wait = (_: Opponent) => {}, quick = Object.keys(own).filter((n) => own[n]!.often === 0 && own[n]!.keys.some((k) => k.r)).slice(0, 7);
  for (const s of [0.15, 0.35, 0.7, 1.2, 1.7, 2.2, 3.2]) { out.push(cut(T, s, 'called off', wait), cut(Q, s, 'called off', wait)); }
  for (const [i, n] of quick.entries()) { at(3, `${n}, then ${quick[(i + 1) % quick.length]}`, [[0.05, (m) => m.move(n, false)], [0.5, (m) => m.move(quick[(i + 1) % quick.length]!, true)]]); const b = turn(SHOTS[(i * 2) % 9]!); out.push({ ...b, name: `${n} then ${b.name}`, len: 2, pre: (m) => { b.pre!(m); }, step(m, t, dt) { if (t < 0.45) { if (t < dt) m.move(n, false); return null; } return b.step!(m, t - 0.45, dt); } }); }
  for (const [n, p] of [['left', { side: -1 }], ['right', { side: 1 }], ['forward', { forward: 1 }], ['up', { rise: 1 }]] as [string, Partial<Pose>][]) out.push({ name: `leans ${n}`, len: 3, step(m, t) { const k = ease(t / 0.45) * (1 - ease((t - 1.4) / 0.45)); m.setPose({ side: (p.side ?? 0) * k, forward: (p.forward ?? 0) * k, rise: (p.rise ?? 0) * k, yaw: 0 }); return null; } });
  for (const k of Object.keys(who.scripts)) who.scripts[k]!.forEach((f, i) => { if (f(() => 0.5, 1).some((b) => b.do)) at(3.4, `feels ${k} ${i}`, [[0.05, (m) => m.face.play(k, 1, i)]]); });
  at(20, 'left to himself', []);
  return out;
}
export function reset(m: Opponent): void { m.move(null); m.setAim(null); m.setCarry(null); m.setMood('waiting'); m.lookAt(null); m.hold(null); m.setPose(P0); m.settle(2.2); m.move(null); m.settle(0.8); }
export function run(m: Opponent, b: Bit, each: (t: number, disc: { x: number; y: number; z: number } | null, dt: number) => void, dt = 1 / 60): void { reset(m); b.pre?.(m); if (b.name.includes(' to ')) m.settle(2); for (let i = 0; i < Math.round(b.len / dt); i++) { const d = b.step?.(m, i * dt, dt) ?? null; m.update(dt); each(i * dt, d, dt); } }
