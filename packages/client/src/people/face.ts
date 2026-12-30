/**
 * How he feels, as layers that add up: a resting mood, anticipation while discs move, and timed reactions on top.
 * Brow/eye half and mouth half are driven separately, so the eyes can worry while the mouth smiles.
 * Every weight is a spring, reactions are written as beats in time, and no reaction repeats itself back to back.
 */
import type { Reaction, ShotGrade } from '@crok/shared';
import type { Mood } from '../contracts.ts';
import type { Moment } from './moments.ts';
import { EXPR, type Expr, type ExprUniforms } from './materials.ts';
import { clamp, drift, lerp, rng, smooth, Spring } from './motion.ts';
import type * as THREE from 'three';
import type { Lids } from './lids.ts';

/**
 * Looks nobody photographed, made by adding and taking away the ones we have. The photographed `rueful` is really a wry smile, so
 * regret has to come from here: a smile taken away pulls the corners of the mouth down, a laugh without its smile just parts the lips.
 */
const BLENDS = {
  parted: { laugh: 0.38, smile: -0.62, pout: 0.12 }, frown: { pout: 0.5, smile: -0.4 }, sag: { smile: -0.5, down: 0.15 }, wince: { grin: 0.5, smile: -0.75, pout: 0.15 }, worry: { concentrate: 0.5, brow: 0.45 },
} satisfies Record<string, Partial<Record<Expr, number>>>;
export type Mix = Partial<Record<Expr | keyof typeof BLENDS, number>>;
/** Small body language that goes with a face. Radians and metres; pitch + = down, shrug + = shoulders up, slump + = sinks. */
export interface Body { pitch: number; yaw: number; roll: number; slump: number; shrug: number; lean: number; breath: number }
const BODY: Body = { pitch: 0, yaw: 0, roll: 0, slump: 0, shrug: 0, lean: 0, breath: 1 };
/** One moment of a reaction: from time `at` (seconds) he heads for this look. `gaze` lets the eyes leave the board. */
export interface Beat { at: number; u?: Mix; l?: Mix; body?: Partial<Body>; gaze?: 'board' | 'you' | 'away' | 'down' | 'hand'; lids?: number; laugh?: number; /** one of the gestures in moves.ts goes with it, if his hands are free */ do?: string }
interface Act { t: number; /** beats begun */ next: number; beats: Beat[]; end: number; k: number }
export type Script = (r: () => number, k: number) => Beat[];

const j = (r: () => number, a: number, b: number) => a + (b - a) * r();

/**
 * Two or three ways to take everything that happens. k is strength 0..1.
 * One man all through: dry, friendly, a good loser. He enjoys a good shot, his or yours, with his mouth shut; when it goes wrong he breathes out and finds it a little
 * funny. The eyes are first, then the brow, then the mouth, the body last. The best of it lies between one and three seconds, when the player has looked up from the board.
 */
export const SCRIPTS: Record<string, Script[]> = {
  ownTwenty: [
    // knew it: a small nod to the disc, then a look across with one corner of the mouth
    (r, k) => [{ at: 0, u: { breath: 0.4, brow: 0.2 }, l: { parted: 0.3 }, body: { lean: 0.012, breath: 0.2 }, gaze: 'board' }, { at: 0.55, u: { smile: 0.4 }, l: { smirk: 0.5 * k, smile: 0.25 }, body: { pitch: 0.07 } }, { at: j(r, 1.1, 1.4), u: { smile: 0.6, brow: 0.2 }, l: { smirk: 0.6 * k, smile: 0.4 }, body: { pitch: -0.03, roll: 0.03 }, gaze: 'you' }, { at: 3, u: { smile: 0.45 }, l: { smile: 0.5 } }],
    // relief: the breath goes out, he sits back, and it turns into a smile
    (r, k) => [{ at: 0, u: { breath: 0.45 }, l: { parted: 0.35 }, body: { breath: 0.1, shrug: 0.01 }, gaze: 'board' }, { at: 0.6, u: { shut: 0.5, smile: 0.4 }, l: { parted: 0.2, smile: 0.35 }, lids: 0.9, body: { slump: 0.014, lean: -0.03, pitch: 0.03, shrug: -0.004 } }, { at: j(r, 1.15, 1.4), u: { smile: 0.75 }, l: { smile: 0.95 * k }, lids: 0, body: { lean: -0.04, slump: 0.008, pitch: -0.02 }, gaze: 'you' }, { at: 2.9, u: { smile: 0.6 }, l: { smile: 0.7 }, body: { lean: -0.02 } }],
    // mock surprise at himself, fingers tapping on the table
    (r, k) => [{ at: 0, u: { brow: 0.4, breath: 0.25 }, l: { parted: 0.3 }, gaze: 'board' }, { at: 0.6, u: { pout: 0.6, brow: 0.3 }, l: { pout: 0.75 * k }, body: { roll: 0.06, pitch: -0.02 }, do: 'tap' }, { at: j(r, 1.3, 1.6), u: { brow: 0.45, smile: 0.2 }, l: { pout: 0.35, smile: 0.3 }, body: { roll: 0.05 }, gaze: 'you' }, { at: 2.1, u: { smile: 0.7 }, l: { smile: 0.85 }, body: { pitch: 0.05 } }],
  ],
  ownTake: [
    (r, k) => [{ at: 0, u: { concentrate: 0.4 }, l: { sag: 0.2 }, gaze: 'board' }, { at: 0.5, u: { pout: 0.4 }, l: { pout: 0.6 * k }, body: { pitch: 0.08 } }, { at: 1, body: { pitch: -0.01 }, u: { smile: 0.4 }, l: { smirk: 0.55 * k } }, { at: j(r, 1.4, 1.7), u: { smile: 0.5, brow: 0.2 }, l: { smirk: 0.5, smile: 0.35 }, gaze: 'you', body: { roll: -0.03 } }],
    (r, k) => [{ at: 0, u: { breath: 0.4 }, l: { parted: 0.3 }, body: { lean: 0.02 }, gaze: 'board' }, { at: 0.7, u: { smile: 0.6 }, l: { smile: 0.8 * k }, body: { lean: -0.035, slump: 0.008 }, do: 'tap' }, { at: j(r, 1.7, 2.1), u: { smile: 0.55 }, l: { smirk: 0.4, smile: 0.4 }, gaze: 'you' }],
  ],
  ownGood: [
    (r, k) => [{ at: 0.1, u: { smile: 0.5 * k }, l: { smile: 0.8 * k }, body: { pitch: 0.05 } }, { at: j(r, 0.8, 1.2), u: { smile: 0.45 }, l: { smirk: 0.3, smile: 0.35 }, body: { pitch: -0.01 }, gaze: 'you' }],
    (_r, k) => [{ at: 0.1, u: { brow: 0.4 * k }, l: { pout: 0.35 * k }, body: { pitch: 0.07 } }, { at: 0.55, body: { pitch: -0.01 }, l: { pout: 0.3 * k, smile: 0.2 }, u: { brow: 0.3 } }, { at: 1, body: { pitch: 0.04 }, u: { smile: 0.4 }, l: { smile: 0.6 * k } }],
    (r, k) => [{ at: 0.15, u: { smile: 0.25 }, l: { smirk: 0.5 * k, smile: 0.2 } }, { at: j(r, 0.9, 1.3), u: { smile: 0.5 * k }, l: { smile: 0.7 * k }, body: { roll: 0.04 } }],
  ],
  // so close: breath held, then it goes out of him, and only at the end a wry look
  ownNear: [
    (r, k) => [{ at: 0, u: { breath: 0.6, worry: 0.3 }, l: { parted: 0.7 }, body: { lean: 0.03, shrug: 0.014, breath: 0 }, gaze: 'board' }, { at: 0.5, u: { shut: 0.6, concentrate: 0.5 }, l: { frown: 0.6 }, lids: 0.95, body: { lean: -0.005, slump: 0.025 * k, pitch: 0.12 * k } }, { at: j(r, 1.4, 1.8), u: { worry: 0.8 }, l: { sag: 0.7 }, lids: 0, body: { slump: 0.02, pitch: 0.04, roll: 0.04 }, gaze: 'board' }, { at: j(r, 2.5, 2.9), u: { brow: 0.4, smile: 0.2 }, l: { smirk: 0.45 }, body: { slump: 0.012 }, gaze: 'you' }],
    (r, k) => [{ at: 0, u: { breath: 0.5, brow: 0.3 }, l: { parted: 0.4 }, body: { lean: 0.03, roll: 0.05, breath: 0 }, gaze: 'board' }, { at: 0.65, u: { concentrate: 0.9 }, l: { frown: 0.8 }, body: { slump: 0.024 * k, pitch: 0.08 } }, { at: j(r, 1.4, 1.8), u: { worry: 0.8 }, l: { sag: 0.6, pout: 0.15 }, body: { yaw: 0.09, slump: 0.015 } }, { at: j(r, 2.4, 2.8), u: { brow: 0.4 }, l: { smirk: 0.4 }, body: { slump: 0.01 } }],
  ],
  ownPoor: [
    (r, k) => [{ at: 0.1, u: { concentrate: 0.6 * k }, l: { sag: 0.7 * k }, body: { pitch: 0.04 } }, { at: j(r, 0.9, 1.2), u: { worry: 0.6 }, l: { frown: 0.6 * k }, body: { roll: 0.04, slump: 0.01 } }],
    (_r, k) => [{ at: 0.1, u: { brow: 0.4 * k, concentrate: 0.25 }, l: { wince: 0.45 * k }, body: { yaw: 0.05 } }, { at: 0.95, u: { concentrate: 0.4 }, l: { sag: 0.6 }, gaze: 'down', body: { pitch: 0.05, slump: 0.008 } }, { at: 1.8, u: { worry: 0.4 }, l: { sag: 0.35 }, gaze: 'board' }],
    (r, k) => [{ at: 0.1, u: { concentrate: 0.5 }, l: { frown: 0.6 * k }, body: { slump: 0.012 } }, { at: j(r, 0.8, 1.1), u: { concentrate: 0.3, brow: 0.3 }, l: { pout: 0.35 * k, sag: 0.4 } }],
  ],
  // should have been done: the eyes close on it, and when they open again he can see the funny side
  ownMiss: [
    (r, k) => [{ at: 0, u: { breath: 0.35, concentrate: 0.4 }, l: { wince: 0.7 * k }, body: { shrug: 0.014, breath: 0.1 }, gaze: 'board' }, { at: 0.45, u: { shut: 0.7, concentrate: 0.5 }, l: { frown: 0.6 }, lids: 1, body: { pitch: 0.15 * k, slump: 0.024 * k, shrug: -0.002 } }, { at: j(r, 1.35, 1.7), u: { worry: 0.6, smile: 0.2 }, l: { smirk: 0.4, sag: 0.2 }, lids: 0, body: { pitch: 0.02, slump: 0.022, yaw: 0.05 }, gaze: 'down' }, { at: 2.2, u: { brow: 0.4, smile: 0.35 }, l: { smirk: 0.6 }, body: { slump: 0.016, pitch: 0.02 }, gaze: 'you' }],
    // looks for where it went, shakes his head at it, once each way
    (r, k) => [{ at: 0, u: { breath: 0.5, worry: 0.3 }, l: { parted: 0.7 * k }, body: { breath: 0.1, lean: 0.02 }, gaze: 'board' }, { at: 0.75, u: { concentrate: 0.7 }, l: { frown: 0.6 * k }, body: { yaw: 0.075, pitch: 0.05 } }, { at: 1.15, body: { yaw: -0.07, pitch: 0.06 }, u: { concentrate: 0.4, smile: 0.2 }, l: { sag: 0.5 } }, { at: j(r, 1.6, 1.8), body: { yaw: 0, pitch: 0.05, slump: 0.022 * k }, u: { brow: 0.35, smile: 0.3 }, l: { smirk: 0.55 } }, { at: 2.5, u: { smile: 0.4, brow: 0.2 }, l: { smirk: 0.55 }, body: { slump: 0.014 }, gaze: 'you' }],
    // it was the finger's fault
    (r, k) => [{ at: 0, u: { brow: 0.4, breath: 0.2 }, l: { parted: 0.35 }, gaze: 'board' }, { at: 0.8, u: { concentrate: 0.5 }, l: { pout: 0.55 * k }, body: { pitch: 0.06, roll: 0.05 }, gaze: 'hand' }, { at: j(r, 1.8, 2.1), u: { brow: 0.55 }, l: { pout: 0.4, smirk: 0.3 }, body: { roll: 0.05, pitch: -0.01 }, gaze: 'you' }, { at: 2.7, u: { smile: 0.4 }, l: { smirk: 0.55 }, body: { slump: 0.01 } }],
  ],
  // several of his discs gone at one stroke
  lostMany: [
    // takes stock, breathes out, sits back
    (r, k) => [{ at: 0, u: { breath: 0.6 }, l: { parted: 0.75 * k }, body: { breath: 0.1, lean: 0.015 }, gaze: 'board' }, { at: 0.8, u: { worry: 0.5 }, l: { pout: 0.4, parted: 0.15 }, body: { slump: 0.024 * k, lean: -0.045, shrug: -0.004 } }, { at: j(r, 1.6, 1.9), u: { brow: 0.5 }, l: { smirk: 0.5, pout: 0.2 }, body: { slump: 0.018, lean: -0.045, pitch: 0.02 }, gaze: 'you' }, { at: 2.6, u: { smile: 0.4, brow: 0.2 }, l: { smirk: 0.6, smile: 0.2 }, body: { lean: -0.03, pitch: 0.05 } }],
    // nothing to be done: palms up on the table
    (r, k) => [{ at: 0, u: { breath: 0.5, worry: 0.2 }, l: { wince: 0.6 * k }, body: { shrug: 0.012 }, gaze: 'board' }, { at: 0.7, u: { brow: 0.6 }, l: { pout: 0.65 }, body: { roll: 0.05, shrug: 0.006 }, do: 'palms' }, { at: j(r, 1.3, 1.5), u: { brow: 0.6 }, l: { pout: 0.6 }, body: { roll: 0.06, pitch: -0.01 }, gaze: 'you' }, { at: 2.3, u: { smile: 0.5 }, l: { smile: 0.55, smirk: 0.2 }, body: { slump: 0.012 } }],
    // a slow blink, and a nod that gives you that one
    (r, k) => [{ at: 0, u: { breath: 0.4, brow: 0.3 }, l: { parted: 0.5 }, body: { breath: 0.2 }, gaze: 'board' }, { at: 0.75, u: { shut: 0.6 }, l: { pout: 0.45 }, lids: 1, body: { slump: 0.016 * k } }, { at: 1.35, u: { pout: 0.6 }, l: { pout: 0.8 * k }, lids: 0, body: { pitch: 0.1, slump: 0.012 }, gaze: 'you' }, { at: 1.9, u: { pout: 0.4 }, l: { pout: 0.6 }, body: { pitch: -0.01 } }, { at: j(r, 2.4, 2.7), u: { smile: 0.5 }, l: { smile: 0.6 }, body: { pitch: 0.03 } }],
  ],
  // impressed: brows up, the mouth turned down in respect, a nod, then a smile
  yourTwenty: [
    (r, k) => [{ at: 0, u: { breath: 0.5, brow: 0.3 }, l: { parted: 0.6 }, gaze: 'board' }, { at: 0.6, u: { pout: 0.8 * k }, l: { pout: 0.85 * k }, body: { pitch: -0.02 } }, { at: 1.1, body: { pitch: 0.1 }, u: { pout: 0.6 }, l: { pout: 0.8 }, gaze: 'you' }, { at: 1.65, body: { pitch: -0.01 }, u: { pout: 0.4, smile: 0.2 }, l: { pout: 0.55, smile: 0.2 } }, { at: j(r, 2.2, 2.5), body: { pitch: 0.05 }, u: { smile: 0.55 }, l: { smile: 0.7 } }],
    (r, k) => [{ at: 0.1, u: { breath: 0.6 * k, brow: 0.2 }, l: { parted: 0.9 }, gaze: 'board' }, { at: 0.85, u: { smile: 0.4, brow: 0.3 }, l: { smirk: 0.5, smile: 0.2 }, body: { yaw: 0.07, pitch: 0.04 }, do: 'pat' }, { at: 1.3, body: { yaw: -0.06, pitch: 0.04 }, u: { smile: 0.6 }, l: { smile: 0.7 } }, { at: j(r, 1.8, 2.1), body: { yaw: 0, pitch: 0.02 }, u: { smile: 0.7 }, l: { smile: 0.8 }, gaze: 'you' }],
    (r, k) => [{ at: 0, u: { brow: 0.7 * k, breath: 0.25 }, l: { parted: 0.5 }, gaze: 'board' }, { at: 0.75, u: { brow: 0.8 }, l: { pout: 0.6 }, gaze: 'you', body: { roll: 0.05 } }, { at: j(r, 1.5, 1.9), u: { smile: 0.6 }, l: { smile: 0.6, smirk: 0.2 }, body: { pitch: 0.08, slump: 0.01 } }],
  ],
  yourTake: [
    (r, k) => [{ at: 0, u: { breath: 0.35, brow: 0.3 }, l: { parted: 0.35 }, gaze: 'board' }, { at: 0.65, u: { pout: 0.6 }, l: { pout: 0.75 * k }, body: { pitch: 0.08 } }, { at: 1.15, body: { pitch: -0.01 }, l: { pout: 0.6 }, u: { pout: 0.4 }, gaze: 'you' }, { at: j(r, 1.7, 2), u: { smile: 0.45 }, l: { smile: 0.5, smirk: 0.2 } }],
    (r, k) => [{ at: 0, u: { concentrate: 0.45 }, l: { sag: 0.3 }, body: { lean: 0.03 }, gaze: 'board' }, { at: 0.8, u: { brow: 0.6 * k }, l: { pout: 0.4, smirk: 0.3 }, body: { roll: 0.05, lean: 0.01 } }, { at: j(r, 1.4, 1.7), u: { brow: 0.4, smile: 0.3 }, l: { smirk: 0.55 * k, smile: 0.2 }, gaze: 'you', body: { pitch: 0.04 } }],
  ],
  yourGood: [
    (_r, k) => [{ at: 0.2, u: { brow: 0.4 * k }, l: { pout: 0.45 * k } }, { at: 0.8, body: { pitch: 0.06 }, u: { pout: 0.3 * k }, l: { pout: 0.4 * k } }, { at: 1.3, body: { pitch: 0 }, u: { smile: 0.2 }, l: { smile: 0.25 } }],
    (_r, k) => [{ at: 0.25, u: { concentrate: 0.4 * k }, l: { sag: 0.4 * k }, gaze: 'board' }, { at: 1.1, u: { brow: 0.3 }, l: { pout: 0.25 } }],
    (_r, k) => [{ at: 0.2, u: { breath: 0.25 * k, smile: 0.2 }, l: { smile: 0.45 * k } }, { at: 1, u: { smile: 0.4 }, l: { smile: 0.5 }, body: { roll: -0.04 }, gaze: 'you' }],
  ],
  // relief for him, sympathy for you
  yourNear: [
    (_r, k) => [{ at: 0, u: { breath: 0.55 * k, worry: 0.2 }, l: { parted: 0.7 }, body: { breath: 0, lean: 0.015 }, gaze: 'board' }, { at: 0.7, u: { smile: 0.3, brow: 0.3 }, l: { parted: 0.3, smile: 0.35 }, body: { slump: 0.018, pitch: 0.03 } }, { at: 1.4, gaze: 'you', u: { smile: 0.5 }, l: { smirk: 0.3, smile: 0.35 } }],
    (_r, k) => [{ at: 0, u: { breath: 0.5 * k }, l: { parted: 0.5 }, gaze: 'board' }, { at: 0.6, u: { shut: 0.5 }, l: { pout: 0.35 }, lids: 0.95, body: { slump: 0.018, pitch: 0.04 } }, { at: 1.15, lids: 0, u: { brow: 0.55 }, l: { smirk: 0.4, pout: 0.15 }, gaze: 'you' }],
    (_r, k) => [{ at: 0, u: { breath: 0.6 * k }, l: { wince: 0.7 }, body: { shrug: 0.012, breath: 0 }, gaze: 'board' }, { at: 0.75, u: { worry: 0.7 }, l: { wince: 0.35, frown: 0.2 }, body: { yaw: 0.06, roll: 0.04 }, gaze: 'you' }, { at: 1.6, u: { smile: 0.35, brow: 0.2 }, l: { smirk: 0.4 }, gaze: 'you' }],
  ],
  // he feels for you, and is not quite able to hide that it suits him
  yourMiss: [
    (r, k) => [{ at: 0.1, u: { breath: 0.3, worry: 0.3 }, l: { wince: 0.6 }, gaze: 'board' }, { at: 0.65, u: { smile: 0.4 }, l: { smirk: 0.5 * k, pout: 0.2 }, gaze: 'down', body: { pitch: 0.04 } }, { at: j(r, 1.3, 1.7), u: { smile: 0.5 }, l: { smirk: 0.5, smile: 0.25 }, gaze: 'you' }],
    (r, k) => [{ at: 0.1, u: { brow: 0.55 }, l: { parted: 0.5 }, gaze: 'board' }, { at: 0.7, u: { worry: 0.5 }, l: { frown: 0.4 }, gaze: 'you' }, { at: j(r, 1.4, 1.7), u: { smile: 0.4 }, l: { smirk: 0.6 * k }, gaze: 'board', body: { pitch: 0.05, roll: 0.03 } }],
    (_r, k) => [{ at: 0.1, u: { concentrate: 0.5 }, l: { wince: 0.8 * k }, gaze: 'board', body: { shrug: 0.008 } }, { at: 0.8, u: { worry: 0.6 }, l: { sag: 0.4, wince: 0.2 }, body: { yaw: -0.06, pitch: 0.03 } }, { at: 1.6, u: { brow: 0.3, smile: 0.2 }, l: { smirk: 0.4 }, gaze: 'you' }],
  ],
  roundWon: [
    (r, k) => [{ at: 0, u: { smile: 0.4 }, l: { smile: 0.5 * k }, body: { breath: 0.4 }, gaze: 'board' }, { at: 0.5, u: { smile: 0.7 }, l: { smile: 0.9 * k }, body: { lean: -0.03, slump: 0.01 }, gaze: 'you', do: 'fold' }, { at: j(r, 1.5, 1.8), body: { pitch: 0.07, lean: -0.03 }, u: { smile: 0.6 }, l: { smile: 0.7, smirk: 0.2 } }, { at: 2.4, u: { smile: 0.4 }, l: { smile: 0.5 }, gaze: 'board' }],
    (r, k) => [{ at: 0, u: { breath: 0.4 * k }, l: { parted: 0.3 }, body: { slump: 0.014 }, gaze: 'board' }, { at: 0.5, u: { brow: 0.4, smile: 0.3 }, l: { smirk: 0.6 * k, smile: 0.2 }, do: 'tap', gaze: 'you' }, { at: j(r, 1.7, 2), u: { smile: 0.55 }, l: { smile: 0.6 }, body: { pitch: 0.05 }, gaze: 'board' }],
  ],
  roundLost: [
    (r, k) => [{ at: 0, u: { shut: 0.4, brow: 0.2 }, l: { pout: 0.4 }, lids: 0.8 * k, body: { slump: 0.024 * k, lean: -0.02, shrug: -0.004 }, gaze: 'board' }, { at: 0.7, u: { pout: 0.4 }, l: { pout: 0.6 }, lids: 0, body: { pitch: 0.08, slump: 0.016 }, gaze: 'you' }, { at: j(r, 1.4, 1.7), u: { smile: 0.4, brow: 0.2 }, l: { smirk: 0.55 }, body: { slump: 0.012 } }, { at: 2.4, u: { smile: 0.3 }, l: { smile: 0.35 }, gaze: 'board' }],
    (r, k) => [{ at: 0, u: { brow: 0.5 * k }, l: { sag: 0.3, pout: 0.2 }, gaze: 'board' }, { at: 0.5, u: { brow: 0.6 }, l: { pout: 0.6 * k }, body: { roll: 0.05 }, do: 'palms', gaze: 'you' }, { at: j(r, 1.6, 1.9), u: { smile: 0.4 }, l: { smirk: 0.5, smile: 0.2 }, body: { pitch: 0.04 }, gaze: 'board' }],
  ],
  // the count is done and he looks up: how the last one went is still there, and the next one is on
  afterWon: [
    () => [{ at: 0.2, u: { smile: 0.5, brow: 0.2 }, l: { smirk: 0.5, smile: 0.3 }, gaze: 'you' }, { at: 1.2, u: { smile: 0.35 }, l: { smile: 0.4 }, body: { pitch: 0.04 } }],
    () => [{ at: 0.2, u: { smile: 0.6 }, l: { smile: 0.7 }, body: { roll: 0.03 }, gaze: 'you' }, { at: 1.3, u: { smile: 0.3 }, l: { smile: 0.35 }, gaze: 'board' }],
  ],
  afterLost: [
    () => [{ at: 0.2, u: { brow: 0.45 }, l: { smirk: 0.4, pout: 0.2 }, gaze: 'you' }, { at: 0.9, body: { pitch: 0.06, lean: 0.02 }, u: { concentrate: 0.4 }, l: { smirk: 0.3 }, gaze: 'board' }],
    () => [{ at: 0.2, u: { smile: 0.4 }, l: { smile: 0.45 }, body: { slump: 0.01 }, gaze: 'you' }, { at: 0.8, body: { pitch: 0.06 }, u: { smile: 0.35 }, l: { smile: 0.4 } }, { at: 1.4, u: { concentrate: 0.35 }, l: { sag: 0.15 }, gaze: 'board' }],
  ],
  // pleased, and no crowing; the nod is for the game you gave him
  matchWon: [
    () => [{ at: 0, u: { breath: 0.3, smile: 0.3 }, l: { smile: 0.6 }, body: { breath: 0.2 }, gaze: 'board' }, { at: 0.6, u: { grin: 0.65 }, l: { grin: 0.5, smile: 0.35 }, body: { lean: -0.035, pitch: -0.02 }, gaze: 'you' }, { at: 1.7, u: { smile: 0.75 }, l: { smile: 0.95 }, body: { pitch: 0.11, lean: -0.02 }, do: 'fold' }, { at: 2.3, u: { smile: 0.7 }, l: { smile: 0.9 }, body: { pitch: 0 } }, { at: 3.6, u: { smile: 0.55 }, l: { smile: 0.6 } }],
    () => [{ at: 0, u: { shut: 0.4, smile: 0.4 }, l: { smile: 0.6 }, lids: 0.9, body: { slump: 0.016, shrug: -0.004 } }, { at: 0.8, u: { smile: 0.8 }, l: { smile: 1 }, lids: 0, gaze: 'you', body: { roll: 0.04 } }, { at: 1.6, body: { pitch: 0.12 }, u: { smile: 0.75 }, l: { smile: 0.95 }, do: 'pat' }, { at: 2.2, body: { pitch: 0 }, u: { smile: 0.65 }, l: { smile: 0.8 } }, { at: 3.4, u: { smile: 0.5 }, l: { smile: 0.6 } }],
  ],
  matchLost: [
    // well played: he gives it to you with a nod and his fingers on the table
    () => [{ at: 0, u: { brow: 0.4 }, l: { pout: 0.55 }, body: { slump: 0.018, breath: 0.3 }, gaze: 'board' }, { at: 0.8, u: { pout: 0.5 }, l: { pout: 0.75 }, body: { pitch: 0.12 }, gaze: 'you', do: 'pat' }, { at: 1.4, u: { pout: 0.3, smile: 0.3 }, l: { pout: 0.4, smile: 0.4 }, body: { pitch: -0.01 } }, { at: 2, u: { smile: 0.7 }, l: { smile: 0.85 }, body: { pitch: 0.03 } }, { at: 3.6, u: { smile: 0.5 }, l: { smile: 0.55 } }],
    // breathes out, sits back, palms up: a wry smile that gets warmer
    () => [{ at: 0, u: { shut: 0.5, worry: 0.2 }, l: { parted: 0.25, sag: 0.2 }, lids: 1, body: { slump: 0.028, lean: -0.03, shrug: -0.005, pitch: 0.05 } }, { at: 0.9, u: { brow: 0.55 }, l: { smirk: 0.5, pout: 0.2 }, lids: 0, body: { lean: -0.045, slump: 0.02 }, gaze: 'you', do: 'palms' }, { at: 2, u: { smile: 0.6 }, l: { smile: 0.6, smirk: 0.3 }, body: { pitch: 0.08, lean: -0.03 } }, { at: 2.6, u: { smile: 0.6 }, l: { smile: 0.75 }, body: { pitch: 0, slump: 0.008 } }, { at: 3.8, u: { smile: 0.45 }, l: { smile: 0.5 } }],
  ],
  // nothing much happened: a flicker at most
  ordinary: [
    () => [{ at: 0.2, u: { concentrate: 0.25 }, l: { down: 0.25 } }, { at: 1, body: { pitch: 0.03 }, u: { concentrate: 0.1 } }],
    () => [{ at: 0.2, u: { brow: 0.25 }, l: { pout: 0.22 }, body: { roll: 0.03 } }],
    () => [{ at: 0.3, l: { sag: 0.25 }, u: { worry: 0.2 }, gaze: 'board' }, { at: 1.2, l: { smile: 0.12 } }],
    () => [{ at: 0.2, l: { smile: 0.25 }, u: { smile: 0.2 }, body: { pitch: 0.03 } }],
  ],
  // the six reactions a player can send
  nice: [
    () => [{ at: 0, u: { smile: 0.7 }, l: { smile: 0.8 }, gaze: 'you' }, { at: 0.3, body: { pitch: 0.14 }, u: { smile: 0.8 }, l: { smile: 0.95 } }, { at: 0.75, body: { pitch: -0.02 }, u: { smile: 0.8 }, l: { smile: 0.95 } }, { at: 1.2, body: { pitch: 0.07 }, u: { smile: 0.7 }, l: { smile: 0.85 } }, { at: 1.7, u: { smile: 0.6 }, l: { smile: 0.7 } }],
    () => [{ at: 0, u: { pout: 0.55 }, l: { pout: 0.75 }, gaze: 'you' }, { at: 0.25, u: { pout: 0.5 }, l: { pout: 0.75 }, body: { pitch: 0.13 } }, { at: 0.8, body: { pitch: -0.01 }, u: { brow: 0.3, smile: 0.4 }, l: { smile: 0.75 } }, { at: 1.6, u: { smile: 0.6 }, l: { smile: 0.7 } }],
    () => [{ at: 0, u: { brow: 0.6 }, l: { smirk: 0.5, smile: 0.2 }, body: { roll: 0.05 }, gaze: 'you' }, { at: 0.7, u: { grin: 0.7 }, l: { grin: 0.6 }, body: { pitch: 0.09, roll: 0.03 } }, { at: 1.3, u: { smile: 0.7 }, l: { smile: 0.8 } }],
  ],
  wow: [
    () => [{ at: 0, u: { breath: 0.8, brow: 0.2 }, l: { parted: 1.1 }, body: { lean: -0.018, pitch: -0.04, breath: 0 }, gaze: 'board' }, { at: 0.75, u: { breath: 0.45, brow: 0.3 }, l: { parted: 1 }, gaze: 'you' }, { at: 1.3, u: { grin: 0.7 }, l: { grin: 0.75 }, body: { pitch: -0.02 } }, { at: 2.2, u: { smile: 0.7 }, l: { smile: 0.8 } }],
    () => [{ at: 0, u: { pout: 0.8 }, l: { pout: 0.8 }, body: { lean: -0.02 }, gaze: 'you' }, { at: 0.8, u: { brow: 0.5, smile: 0.3 }, l: { pout: 0.3, smile: 0.4 }, body: { yaw: 0.06, pitch: 0.03 } }, { at: 1.3, u: { smile: 0.7 }, l: { smile: 0.8 }, body: { yaw: -0.04, pitch: 0.03 } }],
    () => [{ at: 0, u: { breath: 0.7 }, l: { parted: 1 }, body: { pitch: -0.04 }, gaze: 'board' }, { at: 0.65, u: { laugh: 0.75 }, l: { laugh: 0.75 }, lids: 0.35, laugh: 0.6, body: { pitch: -0.05 }, gaze: 'you' }, { at: 1.7, u: { smile: 0.75 }, l: { smile: 0.85 }, body: { pitch: 0.03 } }],
  ],
  oops: [
    () => [{ at: 0, u: { worry: 0.8 }, l: { wince: 1 }, body: { shrug: 0.018, pitch: 0.04 }, gaze: 'you' }, { at: 0.9, u: { worry: 0.8 }, l: { wince: 0.5, frown: 0.2 }, body: { roll: 0.05, shrug: 0.006 } }, { at: 1.6, u: { brow: 0.4, smile: 0.25 }, l: { smirk: 0.5 }, body: { roll: 0.03 } }],
    () => [{ at: 0, u: { shut: 0.8, concentrate: 0.4 }, l: { wince: 0.4, frown: 0.6 }, lids: 1, body: { pitch: 0.12 } }, { at: 0.85, lids: 0, u: { worry: 0.9 }, l: { sag: 0.5, wince: 0.2 }, body: { pitch: 0.03 }, gaze: 'you' }, { at: 1.7, u: { smile: 0.35, brow: 0.3 }, l: { rueful: 0.6 } }],
    () => [{ at: 0, u: { brow: 0.6, breath: 0.15 }, l: { frown: 0.9 }, body: { shrug: 0.016, roll: 0.03 }, gaze: 'you', do: 'palms' }, { at: 1.1, u: { brow: 0.3, smile: 0.3 }, l: { smirk: 0.5 } }],
  ],
  thinking: [
    () => [{ at: 0, u: { brow: 0.55 }, l: { pout: 0.4 }, body: { roll: 0.06 }, gaze: 'away' }, { at: 1.4, u: { concentrate: 0.6 }, l: { sag: 0.35, pout: 0.15 }, gaze: 'board' }],
    () => [{ at: 0, u: { concentrate: 0.75 }, l: { down: 0.4, sag: 0.25 }, body: { pitch: 0.04 }, gaze: 'board' }, { at: 1.5, u: { concentrate: 0.35, brow: 0.35 }, l: { pout: 0.35 }, body: { roll: 0.03 }, gaze: 'away' }],
    () => [{ at: 0, u: { concentrate: 0.5 }, l: { smirk: 0.25, pout: 0.3 }, body: { roll: -0.06, yaw: 0.05 }, gaze: 'board' }, { at: 1.6, u: { brow: 0.5 }, l: { pout: 0.4 }, body: { roll: -0.04 }, gaze: 'away' }],
  ],
  // a smile that breaks into laughter, rolls the body forward or back, dies down and leaves a smile
  laugh: [
    () => [{ at: 0, u: { smile: 0.7 }, l: { smile: 0.8 }, gaze: 'you' }, { at: 0.3, u: { laugh: 0.9 }, l: { laugh: 0.85 }, laugh: 1, lids: 0.62, body: { pitch: -0.12, lean: -0.03 }, gaze: 'you' }, { at: 1.5, u: { laugh: 0.9 }, l: { laugh: 0.75 }, laugh: 0.85, lids: 0.85, body: { pitch: 0.17, lean: 0.035, slump: 0.012 }, gaze: 'down' }, { at: 2.7, u: { smile: 0.9 }, l: { grin: 0.55, smile: 0.4 }, laugh: 0.3, lids: 0.25, body: { pitch: 0.03 }, gaze: 'you' }, { at: 3.6, u: { smile: 0.75 }, l: { smile: 0.85 }, gaze: 'you' }],
    () => [{ at: 0, u: { breath: 0.3, smile: 0.5 }, l: { smile: 0.8 }, gaze: 'you' }, { at: 0.35, u: { laugh: 0.85 }, l: { laugh: 0.75 }, laugh: 0.9, lids: 0.8, body: { pitch: 0.18, lean: 0.04, roll: 0.05 }, gaze: 'down' }, { at: 1.55, laugh: 0.9, body: { pitch: -0.08, yaw: 0.07, roll: -0.04 }, u: { laugh: 0.9 }, l: { laugh: 0.85 }, lids: 0.6, gaze: 'you' }, { at: 2.7, u: { smile: 0.8 }, l: { smile: 0.95 }, laugh: 0.15, lids: 0.15, gaze: 'you' }],
    () => [{ at: 0, l: { smirk: 0.9 }, u: { smile: 0.5 }, gaze: 'down' }, { at: 0.5, u: { shut: 0.4, laugh: 0.5 }, l: { grin: 0.6 }, laugh: 0.45, lids: 0.75, body: { pitch: 0.09, shrug: 0.008 }, gaze: 'down' }, { at: 1.2, u: { laugh: 0.9 }, l: { laugh: 0.8 }, laugh: 1, lids: 0.62, body: { roll: 0.07, pitch: -0.07 }, gaze: 'you' }, { at: 2.5, u: { smile: 0.8 }, l: { smile: 0.9 }, laugh: 0.2, lids: 0.1, body: { yaw: -0.06, pitch: 0.05 } }],
  ],
  gg: [
    () => [{ at: 0, u: { smile: 0.8 }, l: { smile: 0.95 }, gaze: 'you' }, { at: 0.3, body: { pitch: 0.17 }, u: { smile: 0.8 }, l: { smile: 0.95 } }, { at: 0.95, body: { pitch: 0 }, u: { grin: 0.6 }, l: { grin: 0.55 } }, { at: 1.8, u: { smile: 0.7 }, l: { smile: 0.8 } }],
    () => [{ at: 0, u: { grin: 0.75 }, l: { grin: 0.75 }, gaze: 'you' }, { at: 0.5, do: 'pat', body: { pitch: 0.13, roll: 0.04 }, u: { grin: 0.7 }, l: { grin: 0.65 } }, { at: 1.1, u: { smile: 0.75 }, l: { smile: 0.85 } }],
    () => [{ at: 0, u: { pout: 0.4, smile: 0.2 }, l: { pout: 0.6 }, gaze: 'you' }, { at: 0.25, u: { pout: 0.3, smile: 0.3 }, l: { pout: 0.6 }, body: { pitch: 0.15 } }, { at: 0.85, body: { pitch: -0.01 }, u: { smile: 0.75 }, l: { smile: 0.9 } }],
  ],
};
/** Every reaction and how many variants it has, for tests. */
export const LOOKS = Object.keys(SCRIPTS).map((key) => ({ key, n: SCRIPTS[key]!.length }));
/** The photographed closed eye was not quite closed: these reach past it, more the further the lids come down, until they really meet. */
const close = (x: number) => x * (1 + 0.5 * x ** 4);
/** Resting looks. Small on purpose: a neutral photo face is already alive. */
export interface MoodLook { u: Mix; l: Mix; body?: Partial<Body> }
export const MOODS: Record<Mood, MoodLook> = {
  waiting: { u: { smile: 0.12 }, l: { smile: 0.16 } }, aiming: { u: { concentrate: 0.6, down: 0.2 }, l: { down: 0.3, sag: 0.2 }, body: { breath: 0.6 } }, watching: { u: { concentrate: 0.18, brow: 0.12 }, l: { smile: 0.05 } },
  happy: { u: { smile: 0.5 }, l: { smile: 0.6 }, body: { pitch: -0.02 } }, gutted: { u: { brow: 0.25, smile: 0.25 }, l: { smirk: 0.35, smile: 0.12 }, body: { slump: 0.014, pitch: 0.02 } } /* a good loser */, thinking: { u: { concentrate: 0.45, brow: 0.2 }, l: { pout: 0.22 }, body: { roll: 0.04 } },
};

const TENSE: MoodLook = { u: { breath: 0.5, worry: 0.45 }, l: { parted: 0.55 } };

export class Face {
  constructor(private scripts: Record<string, Script[]> = SCRIPTS, private moods: Record<Mood, MoodLook> = MOODS, private suspense: MoodLook = TENSE, private stare = 0.6, private edges: Lids | null = null, /** How much of the upper half of the iris shows in a calm look, 1 = all of it. */ private open = 0.84) {}
  private U = EXPR.map(() => new Spring(0, 9)); private L = EXPR.map(() => new Spring(0, 9));
  private lid = [new Spring(0, 30), new Spring(0, 30)];
  private r = rng(20); private last: Record<string, number> = {}; private recent: { key: string; t: number }[] = [];
  private act: Act | null = null; private fade = new Spring(0, 5); private time = 0; private blinkAt = 1.4; private blinkT = -1; private blinkLen = 0.15;
  private tension = 0; private tense = new Spring(0, 7);
  mood: Mood = 'waiting'; gaze: Beat['gaze'] | null = null; shake = 0;
  /** One "ha" after another, 0..1, in bursts with a breath in between. */ ha = 0; private haT = 0; private haRate = 4.7;
  readonly body: Body = { ...BODY }; private bs = Object.fromEntries(Object.keys(BODY).map((k) => [k, new Spring(BODY[k as keyof Body], 6)])) as Record<keyof Body, Spring>;
  /** Current look, for tests and tuning. */
  readonly now = { key: '', variant: 0 };

  /** Starts a reaction. Asking for the same one again and again makes it smaller. */
  play(key: string, strength = 1, variant?: number): void {
    const set = this.scripts[key]; if (!set) return;
    this.recent = this.recent.filter((e) => this.time - e.t < 25);
    const again = this.recent.filter((e) => e.key === key).length; this.recent.push({ key, t: this.time });
    let i = variant ?? Math.floor(this.r() * set.length);
    if (variant === undefined && i === this.last[key]) i = (i + 1 + Math.floor(this.r() * (set.length - 1))) % set.length;
    this.last[key] = i; this.now.key = key; this.now.variant = i;
    const k = clamp(strength * Math.max(0.35, 0.72 ** again), 0.15, 1), stretch = 0.88 + this.r() * 0.3;
    const beats = set[i]!(this.r, k).map((b) => ({ ...b, at: b.at * stretch }));
    this.act = { t: 0, next: 0, beats, end: beats[beats.length - 1]!.at + 0.9 + this.r() * 0.8, k };
  }
  /** What happened, as he takes it. Most shots are ordinary, and then mostly nothing shows. Returns whether something does. */
  feel(m: Moment): boolean {
    const key = m.kind === 'plain' ? 'ordinary' : m.kind === 'round' || m.kind === 'after' || m.kind === 'match' ? `${m.kind}${m.own ? 'Won' : 'Lost'}` : m.kind === 'many' ? (m.own ? 'ownTake' : 'lostMany') : `${m.own ? 'own' : 'your'}${m.kind === 'poor' && !m.own ? 'Good' : m.kind[0]!.toUpperCase() + m.kind.slice(1)}`;
    const chance = m.kind === 'plain' ? 0.12 : m.kind === 'poor' ? (m.own ? 0.4 : 0) : m.kind === 'good' ? 0.35 : m.kind === 'round' || m.kind === 'match' || m.kind === 'after' ? 1 : 0.45 + m.much;
    if (this.r() > chance) return false; this.play(key, 0.45 + 0.6 * m.much); return true;
  }
  shot(g: ShotGrade, own: boolean): void { this.feel({ kind: g.twenty ? 'twenty' : g.nearMiss ? 'near' : g.q >= 0.7 ? 'take' : g.q >= 0.2 ? 'good' : g.q > -0.2 ? 'plain' : g.q <= -0.65 ? 'miss' : 'poor', own, much: Math.abs(g.q) }); }
  /** His own shot comes first: what is left on his face goes within half a second. */
  hush(): void { const a = this.act; if (a) a.end = Math.min(a.end, a.t + 0.5); this.wants = null; }
  /** Seconds until the look on his face wants a gesture, or null. */
  get gestureIn(): number | null { const a = this.act, b = a?.beats.slice(a.next).find((x) => x.do); return a && b ? b.at - a.t : this.wants ? 0 : null; }
  /** A gesture that the look on his face asks for; taken by whoever moves the hands. */ wants: string | null = null;
  react(r: Reaction): void { this.play(r, 1); }
  anticipate(t: number): void { this.tension = clamp(t); }
  /** True while the eyes are too busy to wander. */
  get busy(): boolean { return !!this.act || this.tension > 0.3; }
  blinkSoon(): void { if (this.blinkT < 0) this.blinkAt = Math.min(this.blinkAt, this.time + 0.05); }
  /** Puts him straight into a look, for stills. */
  settle(seconds: number): void { for (let t = 0; t < seconds; t += 1 / 30) this.update(1 / 30, 0); }

  update(dt: number, down: number): void {
    this.time += dt;
    const u = new Array<number>(EXPR.length).fill(0), l = new Array<number>(EXPR.length).fill(0), b: Body = { ...BODY };
    const put = (a: number[], m: Mix | undefined, k: number) => { if (m) for (const n in m) {
      const i = EXPR.indexOf(n as Expr), w = m[n as Expr]! * k; if (i >= 0) a[i]! += w; else { const mix: Partial<Record<Expr, number>> = BLENDS[n as keyof typeof BLENDS]; for (const e in mix) a[EXPR.indexOf(e as Expr)]! += mix[e as Expr]! * w; }
    } };
    const act = this.act; let lids = 0, laugh = 0; this.gaze = null;
    if (act) { act.t += dt; while (act.next < act.beats.length && act.beats[act.next]!.at <= act.t) this.wants = act.beats[act.next++]!.do ?? this.wants; if (act.t > act.end) this.act = null; }
    const on = this.fade.step(this.act ? 1 : 0, dt, this.act ? 14 : 1.7); // ease back over two to four seconds
    const calm = 1 - 0.85 * on, m = this.moods[this.mood];
    // a face at rest never holds perfectly still
    const w = 0.05; put(u, { brow: w * Math.max(0, drift(this.time, 1)), concentrate: w * Math.max(0, drift(this.time, 2)) }, 1); put(l, { smile: w * Math.max(0, drift(this.time, 3)), rueful: w * 1.4 * Math.max(0, drift(this.time, 4)) }, 1);
    put(u, m.u, calm); put(l, m.l, calm); for (const k in m.body) b[k as keyof Body] += (m.body![k as keyof Body]! - BODY[k as keyof Body]) * calm;
    if (this.act) {
      let cur: Beat | null = null; for (const q of this.act.beats) if (q.at <= this.act.t) { cur = q; if (q.gaze) this.gaze = q.gaze; } // the eyes stay where they went until a beat sends them elsewhere
      if (cur) { put(u, cur.u, 1); put(l, cur.l, 1); lids = cur.lids ?? 0; laugh = cur.laugh ?? 0; for (const k in cur.body) b[k as keyof Body] += cur.body![k as keyof Body]! - BODY[k as keyof Body]; }
    }
    const t = this.tense.step(this.tension, dt, this.tension > this.tense.x ? 6 : 3);
    if (t > 0.01) { for (let i = 0; i < u.length; i++) { u[i]! *= 1 - 0.7 * t; l[i]! *= 1 - 0.7 * t; } put(u, this.suspense.u, smooth(t)); put(l, this.suspense.l, smooth(t)); b.breath *= 1 - t; b.lean += 0.03 * t; b.pitch += 0.05 * t; b.shrug += 0.008 * t; }
    const cap = (a: number[]) => { const s = a.reduce((x, y) => x + Math.max(0, y), 0); if (s > 1.12) for (let i = 0; i < a.length; i++) a[i]! *= 1.12 / s; }; cap(u); cap(l);
    const low = clamp((down - 0.3) / 0.3); u[1]! *= 1 - 0.65 * low; // eyes that look down are never wide open, whatever he feels: the lid goes with them
    // brows and eyes lead, the mouth follows; coming back is slower than arriving
    for (let i = 0; i < EXPR.length; i++) { this.U[i]!.step(u[i]!, dt, Math.abs(u[i]!) > Math.abs(this.U[i]!.x) ? 13 : 5); this.L[i]!.step(l[i]!, dt, Math.abs(l[i]!) > Math.abs(this.L[i]!.x) ? 9.5 : 4.2); }
    for (const k in this.bs) { const key = k as keyof Body; this.body[key] = this.bs[key].step(b[key], dt, key === 'breath' ? 5 : 7); }
    this.shake = lerp(this.shake, laugh, 1 - Math.exp(-dt * 7));
    if (this.shake < 0.02) { this.haT = 0; this.ha = 0; } else {
      this.haT += dt; const burst = 1.15, gap = 0.42; if (this.haT > burst + gap) { this.haT = 0; this.haRate = 4.3 + this.r() * 0.9; }
      const s = Math.sin(this.haT * this.haRate * 2 * Math.PI - 0.5), pulse = this.haT < burst ? smooth(s * 0.62 + 0.38) * (1 - 0.5 * (this.haT / burst)) : 0; // each one a little weaker as the breath runs out
      this.ha += (pulse * this.shake - this.ha) * (1 - Math.exp(-dt * 34));
    }
    // blinks: uneven intervals, sometimes double, rarer when tense, always with a big gaze shift
    if (this.blinkT < 0 && this.time > this.blinkAt) { this.blinkT = 0; this.blinkLen = 0.13 + this.r() * 0.06; }
    let bl = 0;
    if (this.blinkT >= 0) { this.blinkT += dt / this.blinkLen; bl = this.blinkT < 0.34 ? smooth(this.blinkT / 0.34) : this.blinkT < 0.52 ? 1 : smooth((1.45 - this.blinkT) / 0.93); if (this.blinkT > 1.45) { this.blinkT = -1; this.blinkAt = this.time + (this.r() < 0.13 ? 0.12 : 1.3 + 4.6 * this.r() ** 1.4 + 4 * t); } }
    // lids ride low by nature, follow the gaze down, and narrow when he is amused
    const wide = this.U[1]!.x, merry = clamp(this.U[2]!.x * 0.5 + this.U[3]!.x + this.U[4]!.x * 1.15), shut = this.edges?.sides ? lids : Math.max(lids, clamp(down + 0.27 * merry) * (1 - this.stare * clamp(wide * 1.2) * (1 - low)));
    this.show.step(clamp(this.open + 0.17 * clamp(wide * 1.3) * (1 - 0.6 * low) - 0.30 * merry - 0.10 * clamp(this.U[0]!.x), 0.42, 0.99), dt);
    this.lid[0]!.step(shut, dt, 16); this.lid[1]!.step(shut, dt, 15);
    this.lids[0] = clamp(Math.max(bl, this.lid[0]!.x)); this.lids[1] = clamp(Math.max(bl * 0.98, this.lid[1]!.x));
  }
  private show = new Spring(0.84, 14);
  /** How fast the upper lid gains on the iris as the eyes go down: cast.ts. */
  droop = 0.75;
  readonly lids: [number, number] = [0, 0];
  /**
   * The upper lid rides on the eye: wherever the eye turns, in the very same moment, its edge lies the same way across the iris, so white never shows above it.
   * `at` is how high each eye points, radians from straight ahead of the head. Blinks and lids that a look lowers come on top.
   */
  private follow(at: [number, number], weights: (lids: [number, number], set: (n: string, w: number) => void) => void): void {
    const E = this.edges!, own: [number, number] = [this.lids[0], this.lids[1]];
    for (const s of [0, 1] as const) {
      const want = at[s] + E.iris * (this.show.x - this.droop * clamp(-at[s] - 0.06, 0, 0.45)), up = (x: number) => { const l: [number, number] = [own[0], own[1]]; l[s] = x; return E.edge(s, true, (set) => weights(l, set)); };
      if (up(own[s]) <= want) continue; let a = own[s], b = 1; for (let i = 0; i < 9; i++) { const c = (a + b) / 2; if (up(c) > want) a = c; else b = c; } this.lids[s] = b;
    }
  }

  /** Shapes taken whole from photographs: smile, grin and laugh together are never more than one full look. */
  whole = false;
  /** Hands the weights to the shapes and to the skin shader. */
  apply(meshes: THREE.Mesh[], x: ExprUniforms, at?: [number, number]): void {
    const s = EXPR.indexOf('shut');
    for (let i = 0; i < EXPR.length; i++) { x.wU.value[i] = clamp(this.U[i]!.x, -0.9, 1.1); x.wL.value[i] = clamp(this.L[i]!.x, -0.9, 1.1); } // taking a look away (below zero) is how BLENDS work
    // the jaw drops on every ha and comes part of the way back between them
    const li = EXPR.indexOf('laugh'), gi = EXPR.indexOf('grin'), open = x.wL.value[li]!, sh = clamp(this.shake * 1.3) * (1 - clamp(this.ha * 1.25)) * 0.42; x.wL.value[li] = open * (1 - sh); x.wL.value[gi] = Math.min(1.1, x.wL.value[gi]! + open * sh * 0.6);
    if (this.whole) for (const w of [x.wU.value, x.wL.value]) { const m = [EXPR.indexOf('smile'), gi, li], sum = m.reduce((a, i) => a + Math.max(0, w[i]!), 0); if (sum > 1) for (const i of m) if (w[i]! > 0) w[i]! /= sum; }
    const weights = (lids: [number, number], set: (n: string, v: number) => void) => {
      // shapes that open or narrow the eye give way as the lids close, so shut lids always meet
      const eyes = 1 - Math.max(lids[0], lids[1]);
      for (let i = 0; i < EXPR.length; i++) { const e = EXPR[i]!; if (i !== s) { const opens = e === 'breath' || e === 'pout' || e === 'brow' || e === 'down'; set(`${e}_U`, x.wU.value[i]! * (opens ? 0.25 + 0.75 * eyes : 0.45 + 0.55 * eyes)); set(`${e}_L`, x.wL.value[i]!); } }
      set('shut_U', Math.min(1, x.wU.value[s]! + 0.6 * (1 - eyes) ** 2)); set('shut_L', x.wL.value[s]!); set('blink_l', close(lids[0])); set('blink_r', close(lids[1])); for (const [i, sd] of [[0, 'l'], [1, 'r']] as const) { const x = Math.min(1, close(lids[i]) / 1.4); set(`half_${sd}`, 4 * x * (1 - x)); } /* a lid runs round the eyeball: tools/blender/people/prep.py; who has no such shape is left alone */
    };
    if (at && this.edges?.sides) this.follow(at, weights);
    x.wB.value.set(this.lids[0], this.lids[1]);
    for (const m of meshes) { const d = m.morphTargetDictionary, w = m.morphTargetInfluences; if (d && w) weights(this.lids, (n, v) => { const i = d[n]; if (i !== undefined) w[i] = v; }); }
  }
}
