/**
 * How he feels, as layers that add up: a resting mood, anticipation while discs move, and timed reactions on top.
 * Brow/eye half and mouth half are driven separately, so the eyes can worry while the mouth smiles.
 * Every weight is a spring, reactions are written as beats in time, and no reaction repeats itself back to back.
 */
import type { Reaction, ShotGrade } from '@crok/shared';
import type { Mood } from '../contracts.ts';
import { EXPR, type Expr, type ExprUniforms } from './materials.ts';
import { clamp, drift, lerp, rng, smooth, Spring } from './motion.ts';
import type * as THREE from 'three';

type Mix = Partial<Record<Expr, number>>;
/** Small body language that goes with a face. Radians and metres; pitch + = down, shrug + = shoulders up, slump + = sinks. */
export interface Body { pitch: number; yaw: number; roll: number; slump: number; shrug: number; lean: number; breath: number }
const BODY: Body = { pitch: 0, yaw: 0, roll: 0, slump: 0, shrug: 0, lean: 0, breath: 1 };
/** One moment of a reaction: from time `at` (seconds) he heads for this look. `gaze` lets the eyes leave the board. */
interface Beat { at: number; u?: Mix; l?: Mix; body?: Partial<Body>; gaze?: 'board' | 'you' | 'away' | 'down'; lids?: number; laugh?: number }
interface Act { t: number; beats: Beat[]; end: number; k: number }
type Script = (r: () => number, k: number) => Beat[];

const j = (r: () => number, a: number, b: number) => a + (b - a) * r();

/** At least three ways to take every kind of shot. k is strength 0..1. */
const SCRIPTS: Record<string, Script[]> = {
  ownBrilliant: [
    (r, k) => [{ at: 0, u: { breath: 0.9 }, l: { breath: 0.5 }, body: { lean: 0.012, breath: 0 }, gaze: 'board' }, { at: j(r, 0.45, 0.8), u: { breath: 0.55, smile: 0.4 }, l: { smile: 0.6 }, body: { pitch: -0.04 } }, { at: j(r, 0.95, 1.4), u: { grin: 0.95 }, l: { grin: k }, body: { pitch: -0.07, shrug: 0.012 }, gaze: 'you' }, { at: j(r, 2.4, 3), u: { smile: 0.9 }, l: { smile: 1, grin: 0.2 }, body: { roll: 0.04 } }],
    (r, k) => [{ at: 0, u: { brow: 0.8, breath: 0.3 }, l: { breath: 0.3 }, gaze: 'board' }, { at: 0.55, u: { laugh: 0.9 }, l: { laugh: k }, body: { pitch: -0.12, shrug: 0.014 }, laugh: 0.9, gaze: 'away' }, { at: j(r, 1.7, 2.1), u: { grin: 0.8 }, l: { grin: 0.75 }, body: { pitch: 0.04, yaw: 0.05 }, laugh: 0.3, gaze: 'you' }, { at: 2.9, u: { smile: 0.7 }, l: { smile: 0.8 } }],
    (r, k) => [{ at: 0, u: { breath: 0.7 }, l: { pout: 0.25 }, body: { breath: 0.1 }, gaze: 'board' }, { at: 0.7, u: { shut: 0.9, grin: 0.4 }, l: { smirk: 0.7 }, lids: 1, body: { pitch: 0.09 } }, { at: j(r, 1.25, 1.6), u: { grin: 0.85 }, l: { grin: 0.9 * k }, lids: 0, body: { pitch: -0.05, roll: -0.05 }, gaze: 'you' }, { at: 2.7, u: { smile: 0.8, brow: 0.2 }, l: { smirk: 0.5, smile: 0.4 } }],
  ],
  ownGood: [
    (r, k) => [{ at: 0.1, u: { smile: 0.5 * k }, l: { smile: 0.8 * k }, body: { pitch: 0.05 } }, { at: j(r, 0.8, 1.2), u: { smile: 0.3 }, l: { smirk: 0.45 }, body: { pitch: -0.01 }, gaze: 'you' }],
    (_r, k) => [{ at: 0.1, u: { brow: 0.5 * k }, l: { pout: 0.35 * k }, body: { pitch: 0.07 } }, { at: 0.55, body: { pitch: -0.02 }, l: { pout: 0.4 * k }, u: { brow: 0.4 } }, { at: 1, body: { pitch: 0.04 }, u: { smile: 0.4 }, l: { smile: 0.6 * k } }],
    (r, k) => [{ at: 0.15, u: { concentrate: 0.25 }, l: { smirk: 0.8 * k } }, { at: j(r, 0.9, 1.3), u: { smile: 0.5 * k }, l: { smile: 0.7 * k }, body: { roll: 0.05 } }],
  ],
  ownNear: [
    (r, k) => [{ at: 0, u: { breath: 1 }, l: { breath: 0.8, grin: 0.12 }, body: { lean: 0.03, shrug: 0.02, breath: 0 }, gaze: 'board' }, { at: 0.5, u: { shut: 0.85, concentrate: 0.4 }, l: { rueful: 0.8 }, lids: 0.9, body: { lean: -0.01, slump: 0.03 * k, pitch: 0.16 * k } }, { at: j(r, 1.5, 1.9), u: { rueful: 0.8, brow: 0.3 }, l: { rueful: 1 }, lids: 0, body: { slump: 0.02, pitch: 0.05, roll: 0.05 }, gaze: 'you' }],
    (r, k) => [{ at: 0, u: { breath: 0.9 }, l: { pout: 0.3 }, body: { lean: 0.035, roll: 0.07, breath: 0 }, gaze: 'board' }, { at: 0.65, u: { concentrate: 1 }, l: { pout: 0.5 }, body: { slump: 0.028 * k, pitch: 0.1 } }, { at: j(r, 1.3, 1.7), u: { smile: 0.4, brow: 0.5 }, l: { rueful: 0.9, smile: 0.2 }, body: { yaw: 0.12, slump: 0.015 } }],
    (r, k) => [{ at: 0, u: { breath: 1 }, l: { breath: 0.6 }, body: { lean: 0.03, breath: 0 }, gaze: 'board' }, { at: 0.55, u: { laugh: 0.4, concentrate: 0.4 }, l: { grin: 0.45 }, lids: 0.6, body: { pitch: -0.1 * k, slump: 0.01 }, gaze: 'away' }, { at: j(r, 1.4, 1.8), u: { rueful: 0.7 }, l: { rueful: 0.9 }, body: { yaw: -0.1, slump: 0.025 }, lids: 0 }],
  ],
  ownPoor: [
    (r, k) => [{ at: 0.1, u: { concentrate: 0.8 * k }, l: { rueful: 0.6 }, body: { pitch: 0.05 } }, { at: j(r, 0.9, 1.2), u: { rueful: 0.6 }, l: { pout: 0.4 * k }, body: { roll: 0.05, slump: 0.01 } }],
    (_r, k) => [{ at: 0.1, u: { brow: 0.7 * k }, l: { rueful: 0.8 * k }, body: { yaw: 0.08 } }, { at: 1.1, u: { down: 0.4 }, l: { rueful: 0.6 }, gaze: 'down', body: { pitch: 0.08 } }],
    (r, k) => [{ at: 0.1, u: { concentrate: 0.6 }, l: { smirk: 0.5 * k }, body: { slump: 0.012 } }, { at: j(r, 0.8, 1.1), u: { concentrate: 0.35, brow: 0.3 }, l: { pout: 0.5 * k } }],
  ],
  ownBlunder: [
    (r, k) => [{ at: 0, u: { breath: 0.5, concentrate: 0.4 }, l: { grin: 0.35 }, body: { shrug: 0.022, breath: 0 } }, { at: 0.35, u: { shut: 1, concentrate: 0.6 }, l: { rueful: 0.6, grin: 0.25 }, lids: 1, body: { pitch: 0.3 * k, slump: 0.03 * k, shrug: 0.01 } }, { at: j(r, 1.6, 2.1), u: { rueful: 0.9 }, l: { rueful: 1 }, lids: 0.15, body: { pitch: 0.16, slump: 0.03, yaw: 0.06 }, gaze: 'down' }],
    (r, k) => [{ at: 0, u: { breath: 0.9 }, l: { breath: 0.7 }, body: { breath: 0 }, gaze: 'board' }, { at: 0.7, u: { concentrate: 1 }, l: { pout: 0.6 * k }, body: { yaw: 0.16, pitch: 0.06 } }, { at: 1.05, body: { yaw: -0.13, pitch: 0.09 }, u: { shut: 0.6, concentrate: 0.5 }, lids: 0.7, l: { rueful: 0.7 } }, { at: j(r, 1.6, 2), body: { yaw: 0.03, pitch: 0.12, slump: 0.03 * k }, u: { rueful: 0.8 }, l: { rueful: 0.9 }, lids: 0, gaze: 'down' }],
    (r, k) => [{ at: 0, u: { breath: 0.4 }, l: { pout: 0.4 } }, { at: 0.4, u: { shut: 1 }, l: { smirk: 0.7 }, lids: 1, body: { pitch: -0.13 * k, slump: 0.015 }, gaze: 'away' }, { at: j(r, 1.4, 1.8), u: { rueful: 0.7, laugh: 0.2 }, l: { rueful: 0.8, smile: 0.25 }, lids: 0, body: { pitch: 0.12, slump: 0.03 }, gaze: 'you' }],
  ],
  yourBrilliant: [
    (r, k) => [{ at: 0, u: { breath: 0.7, brow: 0.3 }, l: { breath: 0.3 }, gaze: 'board' }, { at: 0.6, u: { pout: k }, l: { pout: k }, body: { pitch: -0.03 } }, { at: 1.1, body: { pitch: 0.12 }, u: { pout: 0.8 }, l: { pout: 0.9 }, gaze: 'you' }, { at: 1.6, body: { pitch: -0.02 }, u: { pout: 0.7 }, l: { pout: 0.8 } }, { at: j(r, 2.1, 2.4), body: { pitch: 0.09 }, u: { brow: 0.4, smile: 0.3 }, l: { smile: 0.5, pout: 0.3 } }],
    (r, k) => [{ at: 0.1, u: { breath: 0.8 * k }, l: { rueful: 0.4 }, gaze: 'board' }, { at: 0.8, u: { rueful: 0.6, smile: 0.4 }, l: { smile: 0.5, rueful: 0.6 }, body: { yaw: 0.1, pitch: 0.05 } }, { at: 1.15, body: { yaw: -0.09, pitch: 0.06 }, u: { smile: 0.6 }, l: { smile: 0.7, rueful: 0.4 } }, { at: j(r, 1.6, 2), body: { yaw: 0, pitch: 0.02 }, u: { smile: 0.7 }, l: { smile: 0.8 }, gaze: 'you' }],
    (r, k) => [{ at: 0, u: { brow: k, breath: 0.4 }, l: { breath: 0.4 }, gaze: 'board' }, { at: 0.7, u: { brow: 1 }, l: { smirk: 0.5, pout: 0.3 }, gaze: 'you', body: { roll: 0.06 } }, { at: j(r, 1.5, 1.9), u: { smile: 0.6 }, l: { rueful: 0.5, smile: 0.5 }, body: { pitch: 0.1, slump: 0.015 } }],
  ],
  yourGood: [
    (_r, k) => [{ at: 0.2, u: { brow: 0.45 * k }, l: { pout: 0.5 * k } }, { at: 0.8, body: { pitch: 0.07 }, u: { pout: 0.4 * k }, l: { pout: 0.4 * k } }, { at: 1.2, body: { pitch: 0 }, u: { concentrate: 0.2 } }],
    (_r, k) => [{ at: 0.25, u: { concentrate: 0.5 * k }, l: { rueful: 0.5 * k }, gaze: 'board' }, { at: 1.1, u: { concentrate: 0.3 }, l: { smirk: 0.3 } }],
    (_r, k) => [{ at: 0.2, u: { breath: 0.35 * k }, l: { smile: 0.4 * k } }, { at: 1, u: { smile: 0.3 }, l: { rueful: 0.4 }, body: { roll: -0.04 }, gaze: 'you' }],
  ],
  yourNear: [
    (_r, k) => [{ at: 0, u: { breath: 0.9 * k }, l: { breath: 0.7 }, body: { breath: 0, lean: 0.015 }, gaze: 'board' }, { at: 0.7, u: { smile: 0.5, brow: 0.3 }, l: { smile: 0.6 }, body: { slump: 0.02, pitch: 0.04 } }, { at: 1.4, gaze: 'you', u: { smile: 0.5 }, l: { smirk: 0.6 } }],
    (_r, k) => [{ at: 0, u: { breath: 0.8 * k }, l: { rueful: 0.3 }, gaze: 'board' }, { at: 0.6, u: { shut: 0.6 }, l: { pout: 0.3 }, lids: 0.8, body: { slump: 0.02, pitch: 0.05 } }, { at: 1.1, lids: 0, u: { brow: 0.6 }, l: { rueful: 0.6, smile: 0.2 }, gaze: 'you' }],
    (_r, k) => [{ at: 0, u: { breath: k }, l: { grin: 0.2 }, body: { shrug: 0.015, breath: 0 }, gaze: 'board' }, { at: 0.7, u: { rueful: 0.6 }, l: { rueful: 0.8 }, body: { yaw: 0.08, roll: 0.04 } }],
  ],
  yourBlunder: [
    (r, k) => [{ at: 0.15, u: { breath: 0.3 }, l: { smirk: 0.5 }, gaze: 'board' }, { at: 0.6, u: { smile: 0.5 }, l: { smirk: k, smile: 0.35 }, gaze: 'down', body: { pitch: 0.06 } }, { at: j(r, 1.2, 1.6), u: { concentrate: 0.35, smile: 0.4 }, l: { smirk: 0.9 }, gaze: 'away', body: { yaw: 0.12 } }],
    (r, k) => [{ at: 0.1, u: { brow: 0.6 }, l: { rueful: 0.4 } }, { at: 0.65, u: { smile: 0.6 }, l: { smile: 0.55, smirk: 0.5 * k }, gaze: 'you' }, { at: j(r, 1.2, 1.5), u: { down: 0.6, smile: 0.4 }, l: { smirk: 0.9 * k }, gaze: 'down', body: { pitch: 0.09, roll: 0.04 } }],
    (_r, k) => [{ at: 0.1, u: { concentrate: 0.4 }, l: { grin: 0.2, rueful: 0.4 }, gaze: 'board' }, { at: 0.7, u: { smile: 0.55 }, l: { smirk: 0.9 * k }, body: { yaw: -0.08, pitch: 0.03 }, gaze: 'away' }, { at: 1.6, u: { rueful: 0.4 }, l: { smile: 0.5 }, gaze: 'you' }],
  ],
  ordinary: [
    () => [{ at: 0.2, u: { concentrate: 0.3 }, l: { rueful: 0.2 } }, { at: 1, body: { pitch: 0.03 } }],
    () => [{ at: 0.2, u: { brow: 0.25 }, l: { pout: 0.2 }, body: { roll: 0.03 } }],
    () => [{ at: 0.3, l: { rueful: 0.35 }, u: { concentrate: 0.15 }, gaze: 'board' }, { at: 1.2, l: { smile: 0.15 } }],
    () => [{ at: 0.2, l: { smile: 0.3 }, u: { smile: 0.2 }, body: { pitch: 0.03 } }],
  ],
  // the six reactions a player can send
  nice: [
    () => [{ at: 0, u: { smile: 0.8 }, l: { smile: 0.9 }, body: { pitch: 0.12 }, gaze: 'you' }, { at: 0.35, body: { pitch: -0.03 }, u: { smile: 0.8 }, l: { smile: 1 } }, { at: 0.7, body: { pitch: 0.09 }, u: { smile: 0.7 }, l: { smile: 0.9 } }, { at: 1.1, u: { smile: 0.6 }, l: { smile: 0.7 } }],
    () => [{ at: 0, u: { pout: 0.8 }, l: { pout: 0.9 }, body: { pitch: 0.1 }, gaze: 'you' }, { at: 0.45, body: { pitch: -0.01 }, u: { brow: 0.6 }, l: { smile: 0.8 } }, { at: 1.4, u: { smile: 0.5 }, l: { smile: 0.6 } }],
    () => [{ at: 0, u: { brow: 0.9 }, l: { smirk: 0.8 }, body: { roll: 0.07 }, gaze: 'you' }, { at: 0.8, u: { smile: 0.8 }, l: { grin: 0.5 }, body: { pitch: 0.08 } }],
  ],
  wow: [
    () => [{ at: 0, u: { breath: 1, pout: 0.3 }, l: { breath: 0.8 }, body: { lean: -0.02, pitch: -0.05, breath: 0 }, gaze: 'board' }, { at: 0.8, u: { breath: 0.7, grin: 0.3 }, l: { grin: 0.6 }, gaze: 'you' }, { at: 1.8, u: { smile: 0.7 }, l: { smile: 0.8 } }],
    () => [{ at: 0, u: { pout: 1 }, l: { pout: 0.7 }, body: { lean: -0.025 }, gaze: 'you' }, { at: 0.9, u: { breath: 0.5, smile: 0.4 }, l: { smile: 0.8 }, body: { yaw: 0.07 } }],
    () => [{ at: 0, u: { breath: 1 }, l: { grin: 0.3 }, body: { pitch: -0.06 } }, { at: 0.6, u: { laugh: 0.7 }, l: { laugh: 0.8 }, laugh: 0.6, gaze: 'you' }],
  ],
  oops: [
    () => [{ at: 0, u: { concentrate: 0.7 }, l: { grin: 0.4, rueful: 0.4 }, body: { shrug: 0.025, pitch: 0.05 }, gaze: 'you' }, { at: 0.8, u: { rueful: 0.8 }, l: { rueful: 1 }, body: { roll: 0.07 } }],
    () => [{ at: 0, u: { shut: 1 }, l: { rueful: 0.9 }, lids: 1, body: { pitch: 0.15 } }, { at: 0.8, lids: 0, u: { rueful: 0.8, smile: 0.2 }, l: { rueful: 0.7, smile: 0.3 }, gaze: 'you' }],
    () => [{ at: 0, u: { brow: 0.8 }, l: { pout: 0.8 }, body: { shrug: 0.03 }, gaze: 'you' }, { at: 1, u: { smile: 0.4 }, l: { rueful: 0.8 } }],
  ],
  thinking: [
    () => [{ at: 0, u: { brow: 0.7 }, l: { pout: 0.45 }, body: { roll: 0.08 }, gaze: 'away' }, { at: 1.4, u: { concentrate: 0.7 }, l: { rueful: 0.4 }, gaze: 'board' }],
    () => [{ at: 0, u: { concentrate: 0.9 }, l: { rueful: 0.5 }, body: { pitch: 0.05 }, gaze: 'board' }, { at: 1.5, u: { concentrate: 0.4, brow: 0.4 }, l: { smirk: 0.4 }, gaze: 'away' }],
    () => [{ at: 0, u: { concentrate: 0.5 }, l: { smirk: 0.5 }, body: { roll: -0.07, yaw: 0.05 }, gaze: 'board' }, { at: 1.6, u: { brow: 0.6 }, l: { pout: 0.4 } }],
  ],
  // a smile that breaks into laughter, rolls the body forward or back, dies down and leaves a smile
  laugh: [
    () => [{ at: 0, u: { smile: 0.7 }, l: { smile: 0.8 }, gaze: 'you' }, { at: 0.3, u: { laugh: 0.9 }, l: { laugh: 0.85 }, laugh: 1, lids: 0.62, body: { pitch: -0.12, lean: -0.03 }, gaze: 'you' }, { at: 1.5, u: { laugh: 0.9 }, l: { laugh: 0.75 }, laugh: 0.85, lids: 0.85, body: { pitch: 0.17, lean: 0.035, slump: 0.012 }, gaze: 'down' }, { at: 2.7, u: { smile: 0.9 }, l: { grin: 0.55, smile: 0.4 }, laugh: 0.3, lids: 0.25, body: { pitch: 0.03 }, gaze: 'you' }, { at: 3.6, u: { smile: 0.75 }, l: { smile: 0.85 }, gaze: 'you' }],
    () => [{ at: 0, u: { breath: 0.3, smile: 0.5 }, l: { smile: 0.8 }, gaze: 'you' }, { at: 0.35, u: { laugh: 0.85 }, l: { laugh: 0.75 }, laugh: 0.9, lids: 0.8, body: { pitch: 0.18, lean: 0.04, roll: 0.05 }, gaze: 'down' }, { at: 1.55, laugh: 0.9, body: { pitch: -0.08, yaw: 0.07, roll: -0.04 }, u: { laugh: 0.9 }, l: { laugh: 0.85 }, lids: 0.6, gaze: 'you' }, { at: 2.7, u: { smile: 0.8 }, l: { smile: 0.95 }, laugh: 0.15, lids: 0.15, gaze: 'you' }],
    () => [{ at: 0, l: { smirk: 0.9 }, u: { smile: 0.5 }, gaze: 'down' }, { at: 0.5, u: { shut: 0.4, laugh: 0.5 }, l: { grin: 0.6 }, laugh: 0.45, lids: 0.75, body: { pitch: 0.09, shrug: 0.008 }, gaze: 'down' }, { at: 1.2, u: { laugh: 0.9 }, l: { laugh: 0.8 }, laugh: 1, lids: 0.62, body: { roll: 0.07, pitch: -0.07 }, gaze: 'you' }, { at: 2.5, u: { smile: 0.8 }, l: { smile: 0.9 }, laugh: 0.2, lids: 0.1, body: { yaw: -0.06, pitch: 0.05 } }],
  ],
  gg: [
    () => [{ at: 0, u: { smile: 0.8 }, l: { smile: 1 }, gaze: 'you' }, { at: 0.3, body: { pitch: 0.17 }, u: { smile: 0.8 }, l: { smile: 1 } }, { at: 0.95, body: { pitch: 0 }, u: { smile: 0.7 }, l: { grin: 0.4, smile: 0.5 } }],
    () => [{ at: 0, u: { grin: 0.8 }, l: { grin: 0.8 }, gaze: 'you' }, { at: 0.5, body: { pitch: 0.12, roll: 0.04 }, u: { smile: 0.7 }, l: { smile: 0.9 } }],
    () => [{ at: 0, u: { pout: 0.6 }, l: { pout: 0.7 }, body: { pitch: 0.13 }, gaze: 'you' }, { at: 0.8, body: { pitch: -0.02 }, u: { smile: 0.8 }, l: { smile: 0.9 } }],
  ],
};
/** Resting looks. Small on purpose: a neutral photo face is already alive. */
const MOODS: Record<Mood, { u: Mix; l: Mix; body?: Partial<Body> }> = {
  waiting: { u: { smile: 0.12 }, l: { smile: 0.16 } }, aiming: { u: { concentrate: 0.6, down: 0.2 }, l: { rueful: 0.25 }, body: { breath: 0.6 } }, watching: { u: { concentrate: 0.18, brow: 0.12 }, l: { smile: 0.05 } },
  happy: { u: { smile: 0.7 }, l: { smile: 0.75 }, body: { pitch: -0.02 } }, gutted: { u: { rueful: 0.6, concentrate: 0.25 }, l: { rueful: 0.8 }, body: { slump: 0.028, pitch: 0.09 } }, thinking: { u: { concentrate: 0.45, brow: 0.2 }, l: { pout: 0.22 }, body: { roll: 0.04 } },
};

export class Face {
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
    const set = SCRIPTS[key]; if (!set) return;
    this.recent = this.recent.filter((e) => this.time - e.t < 25);
    const again = this.recent.filter((e) => e.key === key).length; this.recent.push({ key, t: this.time });
    let i = variant ?? Math.floor(this.r() * set.length);
    if (variant === undefined && i === this.last[key]) i = (i + 1 + Math.floor(this.r() * (set.length - 1))) % set.length;
    this.last[key] = i; this.now.key = key; this.now.variant = i;
    const k = clamp(strength * Math.max(0.35, 0.72 ** again), 0.15, 1), stretch = 0.88 + this.r() * 0.3;
    const beats = set[i]!(this.r, k).map((b) => ({ ...b, at: b.at * stretch }));
    this.act = { t: 0, beats, end: beats[beats.length - 1]!.at + 0.9 + this.r() * 0.8, k };
  }
  shot(g: ShotGrade, own: boolean): void {
    const a = Math.abs(g.q), big = clamp(0.45 + 0.6 * a), who = own ? 'own' : 'your';
    if (g.twenty || g.q >= 0.7) this.play(`${who}Brilliant`, big);
    else if (g.nearMiss) this.play(`${who}Near`, 0.85);
    else if (g.q >= 0.2) this.play(`${who}Good`, big);
    else if (g.q > -0.2) this.play('ordinary', 0.8);
    else if (own) this.play(g.q <= -0.65 ? 'ownBlunder' : 'ownPoor', big);
    else this.play('yourBlunder', g.q <= -0.65 ? 1 : 0.6);
  }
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
    const put = (a: number[], m: Mix | undefined, k: number) => { if (m) for (const n in m) { const i = EXPR.indexOf(n as Expr); if (i >= 0) a[i]! += m[n as Expr]! * k; } };
    const act = this.act; let lids = 0, laugh = 0; this.gaze = null;
    if (act) { act.t += dt; if (act.t > act.end) this.act = null; }
    const on = this.fade.step(this.act ? 1 : 0, dt, this.act ? 14 : 1.7); // ease back over two to four seconds
    const calm = 1 - 0.85 * on, m = MOODS[this.mood];
    // a face at rest never holds perfectly still
    const w = 0.05; put(u, { brow: w * Math.max(0, drift(this.time, 1)), concentrate: w * Math.max(0, drift(this.time, 2)) }, 1); put(l, { smile: w * Math.max(0, drift(this.time, 3)), rueful: w * 1.4 * Math.max(0, drift(this.time, 4)) }, 1);
    put(u, m.u, calm); put(l, m.l, calm); for (const k in m.body) b[k as keyof Body] += (m.body![k as keyof Body]! - BODY[k as keyof Body]) * calm;
    if (this.act) {
      let cur: Beat | null = null; for (const q of this.act.beats) if (q.at <= this.act.t) cur = q;
      if (cur) { put(u, cur.u, 1); put(l, cur.l, 1); lids = cur.lids ?? 0; laugh = cur.laugh ?? 0; this.gaze = cur.gaze ?? null; for (const k in cur.body) b[k as keyof Body] += cur.body![k as keyof Body]! - BODY[k as keyof Body]; }
    }
    const t = this.tense.step(this.tension, dt, this.tension > this.tense.x ? 6 : 3);
    if (t > 0.01) { for (let i = 0; i < u.length; i++) { u[i]! *= 1 - 0.7 * t; l[i]! *= 1 - 0.7 * t; } put(u, { breath: 0.95 * smooth(t), concentrate: 0.35 * t * (1 - t) * 2 }, 1); put(l, { breath: 0.75 * t, pout: 0.12 * t }, 1); b.breath *= 1 - t; b.lean += 0.03 * t; b.pitch += 0.05 * t; b.shrug += 0.008 * t; }
    const cap = (a: number[]) => { const s = a.reduce((x, y) => x + y, 0); if (s > 1.12) for (let i = 0; i < a.length; i++) a[i]! *= 1.12 / s; }; cap(u); cap(l);
    // brows and eyes lead, the mouth follows; coming back is slower than arriving
    for (let i = 0; i < EXPR.length; i++) { this.U[i]!.step(u[i]!, dt, u[i]! > this.U[i]!.x ? 13 : 5); this.L[i]!.step(l[i]!, dt, l[i]! > this.L[i]!.x ? 9.5 : 4.2); }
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
    if (this.blinkT >= 0) { this.blinkT += dt / this.blinkLen; bl = this.blinkT < 0.38 ? smooth(this.blinkT / 0.38) : smooth((1.35 - this.blinkT) / 0.97); if (this.blinkT > 1.35) { this.blinkT = -1; this.blinkAt = this.time + (this.r() < 0.13 ? 0.12 : 1.3 + 4.6 * this.r() ** 1.4 + 4 * t); } }
    // lids ride low by nature, follow the gaze down, and narrow when he is amused
    const wide = this.U[1]!.x, merry = clamp(this.U[2]!.x * 0.5 + this.U[3]!.x + this.U[4]!.x * 1.15), shut = Math.max(lids, clamp(down + 0.27 * merry) * (1 - 0.95 * clamp(wide * 1.2)));
    this.lid[0]!.step(shut, dt, 16); this.lid[1]!.step(shut, dt, 15);
    this.lids[0] = clamp(Math.max(bl, this.lid[0]!.x)); this.lids[1] = clamp(Math.max(bl * 0.98, this.lid[1]!.x));
  }
  readonly lids: [number, number] = [0, 0];

  /** Hands the weights to the shapes and to the skin shader. */
  apply(meshes: THREE.Mesh[], x: ExprUniforms): void {
    const s = EXPR.indexOf('shut');
    for (let i = 0; i < EXPR.length; i++) { x.wU.value[i] = clamp(this.U[i]!.x, 0, 1.1); x.wL.value[i] = clamp(this.L[i]!.x, 0, 1.1); }
    // the jaw drops on every ha and comes part of the way back between them
    const li = EXPR.indexOf('laugh'), gi = EXPR.indexOf('grin'), open = x.wL.value[li]!, sh = clamp(this.shake * 1.3) * (1 - clamp(this.ha * 1.25)) * 0.42; x.wL.value[li] = open * (1 - sh); x.wL.value[gi] = Math.min(1.1, x.wL.value[gi]! + open * sh * 0.6);
    x.wB.value.set(this.lids[0], this.lids[1]);
    for (const m of meshes) {
      const d = m.morphTargetDictionary, w = m.morphTargetInfluences; if (!d || !w) continue;
      const set = (n: string, v: number) => { const i = d[n]; if (i !== undefined) w[i] = v; };
      // shapes that open or narrow the eye give way as the lids close, so shut lids always meet
      const eyes = 1 - Math.max(this.lids[0], this.lids[1]);
      for (let i = 0; i < EXPR.length; i++) { const e = EXPR[i]!; if (i !== s) { const opens = e === 'breath' || e === 'pout' || e === 'brow' || e === 'down'; set(`${e}_U`, x.wU.value[i]! * (opens ? 0.25 + 0.75 * eyes : 0.45 + 0.55 * eyes)); set(`${e}_L`, x.wL.value[i]!); } }
      set('shut_U', x.wU.value[s]!); set('shut_L', x.wL.value[s]!); set('blink_l', this.lids[0]); set('blink_r', this.lids[1]);
    }
  }
}
