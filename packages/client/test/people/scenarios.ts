/** Every state and every change of state the opponent's hands can go through, as short timed scripts. Shared by the audit page and the test. */
import { BOARD, DISC, type AimPreview, type Pose, type Reaction } from '@crok/shared';
import type { Mood } from '../../src/contracts.ts';
import { character, type WhoId } from '../../src/people/cast.ts';
import { LOOKS } from '../../src/people/face.ts';
import { MOVES } from '../../src/people/moves.ts';
import type { Opponent } from '../../src/people/opponent.ts';

export interface Scenario { name: string; /** seconds recorded, after a settling time that is not */ len: number; pre?: (m: Opponent) => void; steps: [number, (m: Opponent) => void][]; group: string }
const A = (place: number, aim: number, drag: number): AimPreview => ({ place, aim, drag }), P = (p: Partial<Pose>): Pose => ({ side: 0, forward: 0, rise: 0, yaw: 0, ...p });
export const PMAX = 0.733;
export const LEANS: [string, Partial<Pose>][] = [['left', { side: -1 }], ['right', { side: 1 }], ['forward', { forward: 1 }], ['rise', { rise: 1 }], ['left-fwd', { side: -0.7, forward: 0.7 }], ['right-fwd', { side: 0.7, forward: 0.7 }], ['yaw', { yaw: 1 }]];
/** Whose habits are played: WHO=vera and so on. */ const who = await character((process.env.WHO ?? 'ray') as WhoId);
const out: Scenario[] = [], add = (group: string, name: string, len: number, steps: Scenario['steps'], pre?: Scenario['pre']) => out.push({ group, name, len, steps, ...(pre ? { pre } : {}) });

// at rest
for (const h of ['folded', 'apart', 'brace', 'open']) add('rest', `hold ${h}`, 0.4, [], (m) => m.hold(h));
for (const [a, b] of [['folded', 'apart'], ['apart', 'folded'], ['folded', 'brace'], ['brace', 'folded'], ['folded', 'open'], ['open', 'folded'], ['apart', 'open'], ['brace', 'open']] as const) add('rest', `${a} to ${b}`, 1.3, [[0.05, (m) => m.hold(b)]], (m) => m.hold(a));
add('rest', 'idle a minute', 60, []);
// moods
const MOODS: Mood[] = ['waiting', 'aiming', 'watching', 'happy', 'gutted', 'thinking'];
MOODS.forEach((a) => add('mood', `mood ${a}`, 1.6, [[0.05, (m) => m.setMood(a)], [1.0, (m) => m.setMood('waiting')]]));
add('mood', 'moods in quick turn', 3.2, MOODS.map((x, i) => [0.1 + i * 0.35, (m: Opponent) => m.setMood(x)]));
// reactions, in all their variants
for (const k of who.id === 'ray' ? LOOKS : Object.entries(who.scripts).map(([key, x]) => ({ key, n: x.length }))) for (let i = 0; i < k.n; i++) for (const h of ['folded', 'apart']) add('react', `${k.key} ${i} ${h}`, 4, [[0.05, (m) => m.face.play(k.key, 1, i)]], (m) => { m.hold(h); m.hold(null); });
for (const r of ['nice', 'wow', 'oops', 'thinking', 'laugh', 'gg'] as Reaction[]) add('react', `aiming, then ${r}`, 2, [[0.05, (m) => m.react(r)]], (m) => m.setAim(A(0.2, 0.05, 0.5)));
add('react', 'anticipate', 3, [[0.05, (m) => m.anticipate(1)], [1.6, (m) => m.anticipate(0)]]);
// what he does with himself, both ways round
const OWN = { ...MOVES, ...who.moves };
for (const n of Object.keys(OWN)) for (const flip of [false, true]) add('move', `move ${n}${flip ? ' flipped' : ''}`, OWN[n]!.len + 0.8, [[0.05, (m) => m.move(n, flip)]]);
for (const n of ['drum', 'loosen', 'palms', 'pat']) add('move', `move ${n}, then aim`, 3, [[0.05, (m) => m.move(n, false)], [1.6, (m) => m.setAim(A(0.2, 0, 0.2))]]);
// aiming, still
for (const p of [-PMAX, -0.5, -0.25, 0, 0.25, 0.5, PMAX]) for (const a of [-1.2, -0.6, -0.3, 0, 0.3, 0.6, 1.2]) add('aim', `aim ${p} ${a}`, 0.7, [[0.05, (m) => m.setAim(A(p, a, 1))]], (m) => m.setAim(A(p, a, 0)));
// reaching out, flicking and coming back
for (const p of [-PMAX, -0.35, 0, 0.35, PMAX]) for (const a of [-0.5, 0, 0.5]) add('shot', `shot ${p} ${a}`, 3, [[0.05, (m) => m.setAim(A(p, a, 0))], [0.8, (m) => m.setAim(A(p, a, 0.8))], [1.5, (m) => { m.flick(); m.setAim(null); }]]);
add('shot', 'aim swept', 3.6, Array.from({ length: 50 }, (_, i) => [0.05 + i * 0.066, (m: Opponent) => m.setAim(A(0.1, 0.9 * Math.sin(i * 0.25), 0.7))] as [number, (m: Opponent) => void]));
add('shot', 'place swept', 3.6, Array.from({ length: 50 }, (_, i) => [0.05 + i * 0.066, (m: Opponent) => m.setAim(A(PMAX * Math.sin(i * 0.2), 0, 0.2))] as [number, (m: Opponent) => void]));
add('shot', 'place jumps', 2.4, [[0.05, (m) => m.setAim(A(PMAX, 0, 0))], [0.8, (m) => m.setAim(A(-PMAX, 0, 0))], [1.6, (m) => m.setAim(A(0.3, 0.4, 0.6))]]);
// interrupted
add('cut', 'aim cancelled early', 1.8, [[0.05, (m) => m.setAim(A(-0.3, 0, 0))], [0.3, (m) => m.setAim(null)]]);
add('cut', 'aim cancelled late', 1.8, [[0.05, (m) => m.setAim(null)]], (m) => m.setAim(A(0.5, -0.3, 1)));
add('cut', 'on and off', 2.6, [0.05, 0.25, 0.4, 0.6, 0.8, 1.1, 1.3].map((t, i) => [t, (m: Opponent) => m.setAim(i % 2 ? null : A(0.2 * i - 0.5, 0.1, 0.4))]));
add('cut', 'flick then gutted', 2.2, [[0.05, (m) => { m.flick(); m.setAim(null); }], [0.12, (m) => { m.setMood('gutted'); m.reactToShot({ q: -0.9, label: 'ordinary', twenty: false, nearMiss: false, takeouts: 0 } as never, true); }]], (m) => m.setAim(A(0.1, 0, 0.9)));
add('cut', 'flick then thinking', 2.2, [[0.05, (m) => { m.flick(); m.setAim(null); }], [0.15, (m) => { m.setMood('thinking'); }]], (m) => m.setAim(A(-0.4, 0.2, 0.9)));
add('cut', 'flick then aim', 2, [[0.05, (m) => { m.flick(); m.setAim(null); }], [0.3, (m) => m.setAim(A(-0.5, 0, 0))]], (m) => m.setAim(A(0.4, 0, 0.9)));
add('cut', 'flick from rest', 1.8, [[0.05, (m) => m.flick()]]);
add('cut', 'thinking then aim', 1.6, [[0.05, (m) => { m.setMood('aiming'); m.setAim(A(0, 0, 0)); }]], (m) => m.setMood('thinking'));
add('cut', 'oops shrug then aim', 2, [[0.05, (m) => m.face.play('oops', 1, 2)], [0.5, (m) => m.setAim(A(0.2, 0, 0))]]);
// leaning
for (const [n, p] of LEANS) {
  add('lean', `lean ${n}`, 2.4, [[0.05, (m) => m.setPose(P(p))], [1.2, (m) => m.setPose(P({}))]]);
  for (const h of ['folded', 'apart', 'open']) add('lean', `lean ${n} ${h}`, 0.4, [], (m) => { m.setPose(P(p)); m.hold(h); });
  for (const [q, a] of [[-PMAX, 0], [0, 0.4], [0, -0.4], [PMAX, 0]] as const) add('lean', `lean ${n} shot ${q} ${a}`, 1.6, [[0.05, (m) => m.setAim(A(q, a, 0.8))], [0.7, (m) => { m.flick(); m.setAim(null); }]], (m) => { m.setPose(P(p)); m.setAim(A(q, a, 0)); });
  add('lean', `lean ${n} laugh`, 2, [[0.05, (m) => m.react('laugh')]], (m) => m.setPose(P(p)));
}
add('lean', 'lean swept while aiming', 4, Array.from({ length: 60 }, (_, i) => [0.05 + i * 0.066, (m: Opponent) => m.setPose(P({ side: Math.sin(i * 0.21) * 0.8, forward: 0.3 + 0.3 * Math.sin(i * 0.13) }))] as [number, (m: Opponent) => void]), (m) => m.setAim(A(0.1, 0, 0.6)));
// a disc in the hand, set down, and the change to the flick; the same with the lean that goes with it, and shots all the way through
const C = (place: number, up = 0.026) => ({ x: Math.sin(place) * BOARD.outerLineR, y: DISC.h / 2 + up, z: Math.cos(place) * BOARD.outerLineR });
for (const p of [-PMAX, -0.35, 0, 0.35, PMAX]) for (const [n, l] of [['', {}], [' leaning', { side: Math.sign(p || 1) * 0.7, forward: 0.3 }]] as [string, Partial<Pose>][]) {
  add('carry', `carry ${p}${n}`, 1.6, [[0.05, (m) => { m.setPose(P(l)); m.setCarry(C(p)); }]]);
  add('carry', `whole turn ${p}${n}`, 5, [[0.05, (m) => { m.setPose(P(l)); m.setCarry(C(p * 0.3)); }] as [number, (m: Opponent) => void], ...Array.from({ length: 20 }, (_, i) => [0.7 + i * 0.03, (m: Opponent) => m.setCarry(C(p * (0.3 + 0.7 * (0.5 - 0.5 * Math.cos((i / 19) * Math.PI)))))] as [number, (m: Opponent) => void]), [1.4, (m) => m.setCarry(C(p, 0))], [1.6, (m) => { m.setCarry(null); m.setAim(A(p, 0.1, 0)); }], [2.3, (m) => m.setAim(A(p, 0.05, 0.6))], [2.7, (m) => m.setAim(A(p, 0.05, 1))], [3.1, (m) => { m.flick(); m.setAim(null); m.setPose(P({})); }]]);
}
add('carry', 'carried right across', 3, Array.from({ length: 40 }, (_, i) => [0.05 + i * 0.06, (m: Opponent) => m.setCarry(C(PMAX * Math.sin(i * 0.16 - 1.5)))] as [number, (m: Opponent) => void]));
add('carry', 'carry dropped', 1.8, [[0.05, (m) => m.setCarry(null)]], (m) => m.setCarry(C(0.3)));
add('carry', 'laugh with a disc', 2, [[0.05, (m) => m.react('laugh')]], (m) => m.setCarry(C(0.2)));
// a long time over the line, on one cheek
for (const s of [-1, 1]) add('balance', `lines it up ${s}`, 8, Array.from({ length: 110 }, (_, i) => [0.05 + i * 0.07, (m: Opponent) => { const t = i * 0.07; m.setPose(P({ side: s * (0.65 + 0.07 * Math.sin(t * 2.5) + 0.035 * Math.sin(t * 5)), forward: 0.3 })); m.setAim(A(s * 0.35, 0.15 * Math.sin(t), 0)); }] as [number, (m: Opponent) => void]));
export const SCENARIOS = out;

/** Runs one script from a settled start. `each` sees every step of the fixed clock. */
export function play(m: Opponent, s: Scenario, each: (t: number, frame: number) => void, dt = 1 / 60): void {
  m.move(null); m.setAim(null); m.setCarry(null); m.setMood('waiting'); m.anticipate(0); m.hold(null); m.setPose(P({})); m.settle(5.5); s.pre?.(m); if (s.pre) m.settle(2.2); m.move(null); m.settle(1.2);
  let i = 0; const n = Math.round(s.len / dt);
  for (let f = 0; f <= n; f++) { const t = f * dt; while (i < s.steps.length && s.steps[i]![0] <= t) s.steps[i++]![1](m); m.update(dt); each(t, f); }
  m.hold(null);
}
