/**
 * What he does with himself: small moves while he waits, and gestures that go with a reaction. Each is a few moments in time; springs make the way
 * between them. Hands are written for his right side (the left is the mirror image), so any move can be done the other way round by swapping hands.
 */
import { SHAPES, type HandShape } from './arm.ts';
import { TABLE_TOP } from './motion.ts';

export type V3 = [number, number, number];
/**
 * How a hand rests, written for his right side; the left is the mirror image. A lying hand (`lay` 1) is only told where its wrist goes on the
 * table and how far it turns in from the line of the forearm: height, slope and the bend of every finger come from touching what is under it.
 * A free hand (`lay` 0) has a place and a direction of its own, in the room or fixed to his head.
 */
export interface Rest { pos: V3; turn: number; fwd: V3; back: V3; lay: number; head: number; shape: HandShape; elbow: V3 }
export const lie = (x: number, z: number, turn: number, shape: HandShape, elbow: V3 = [0.75, -0.8, 0.25]): Rest => ({ pos: [x, TABLE_TOP + 0.03, z], turn, fwd: [-0.3, -0.1, -0.95], back: [0, 1, 0], lay: 1, head: 0, shape, elbow });
export const free = (pos: V3, fwd: V3, back: V3, shape: HandShape, head = 0, elbow: V3 = [0.6, -0.8, 0.25]): Rest => ({ pos, turn: 0, fwd, back, lay: 0, head, shape, elbow });

/** Metres and radians on top of the lean. x = to his right, z + = back in the chair; pitch + = down, shrug + = shoulders up, turn = the chest. */
export interface Sway { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; shrug: number; turn: number }
export const NO_SWAY: Sway = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, shrug: 0, turn: 0 };
/** Quick small motion of a hand on top of where it is: how far (metres) and how often a second. `off` shifts the left hand against the right one. */
interface Shake { by: V3; hz: number; off?: number }
interface Key { at: number; r?: Rest; l?: Rest; body?: Partial<Sway>; look?: V3; shake?: Shake; /** fingers drum on the table, 0..1 */ drum?: number }
export interface Move { len: number; keys: Key[]; /** how often, against the others; 0 = only as a gesture */ often: number; /** springs of the hands, per second */ pace?: number }

const UP = SHAPES;
const chin = free([0.055, 0.262, 0.622], [-0.28, 0.93, 0.12], [0.12, 0.12, -0.98], SHAPES.chin, 1, [0.8, -0.6, -0.55]);
const beside = (y = 0.36): Rest => free([0.27, y, 0.66], [-0.25, 0.9, 0.1], [0.75, 0.2, -0.5], UP.relaxed, 0.6, [1, -0.5, -0.2]);
const nape = free([0.15, 0.405, 0.78], [-0.78, 0.12, 0.6], [0.55, 0.15, 0.8], UP.drape, 1, [1, -0.15, -0.35]);
const crown = free([0.125, 0.475, 0.875], [-0.93, 0.2, 0.2], [0.2, 0.1, 0.97], UP.drape, 1, [1, 0.12, 0.25]);
const temple = free([0.165, 0.43, 0.735], [-0.32, 0.92, 0.2], [0.9, 0.3, -0.2], UP.relaxed, 1, [1, -0.5, -0.35]);
const brow = free([0.035, 0.375, 0.585], [-0.12, 0.96, 0.22], [0.05, 0.2, -0.97], UP.flat, 1, [0.8, -0.6, -0.5]);
const palms = (y: number, z: number, x = 0.034): Rest => free([x, y, z], [-0.12, 0.42, -0.9], [0.98, 0.1, 0], UP.flat, 0, [0.9, -0.7, 0.1]);
const fist = (y: number, z: number): Rest => free([0.27, y, z], [-0.12, 0.88, -0.42], [0.55, 0.3, -0.75], UP.chin, 0, [0.7, -0.9, 0.2]);
const trace = (x: number, z: number): Rest => free([x, 0.075, z], [-0.3, -0.32, -0.9], [0.3, 0.9, -0.25], UP.released, 0, [0.8, -0.7, 0.2]);
const apartR = lie(0.325, 0.55, 0.12, SHAPES.drape), apartL = lie(0.33, 0.542, 0.15, SHAPES.relaxed), wideR = lie(0.36, 0.535, 0.05, SHAPES.flat, [1, -0.5, 0.05]);

export const MOVES: Record<string, Move> = {
  // rubs the back of his neck and tips his head into the hand
  neck: { len: 5.6, often: 1, keys: [{ at: 0, r: beside(), l: apartL }, { at: 0.55, r: nape, body: { pitch: 0.12, roll: -0.06, shrug: 0.006 } }, { at: 1.1, shake: { by: [0.004, 0.022, 0.008], hz: 1.5 }, body: { pitch: 0.2, roll: -0.12, shrug: 0.008, y: -0.012 } }, { at: 2.7, body: { pitch: 0.16, roll: 0.1, yaw: 0.05, y: -0.01 } }, { at: 4.1, r: beside(), shake: { by: [0, 0, 0], hz: 1 }, body: {} }, { at: 4.6, r: apartR }] },
  // scratches his head over the board
  scratch: { len: 4.6, often: 1, keys: [{ at: 0, r: beside(0.38), l: apartL }, { at: 0.45, r: temple, body: { roll: -0.07, pitch: 0.05 } }, { at: 0.95, shake: { by: [0.003, 0.013, 0.006], hz: 3.4 }, body: { roll: -0.1, pitch: 0.06, yaw: 0.04 } }, { at: 2.2, shake: { by: [0, 0, 0], hz: 3 } }, { at: 2.6, shake: { by: [0.003, 0.012, 0.005], hz: 3.8 } }, { at: 3.4, r: beside(0.3), shake: { by: [0, 0, 0], hz: 1 }, body: {} }, { at: 3.8, r: apartR }] },
  // strokes his chin
  stroke: { len: 6.4, often: 1.2, keys: [{ at: 0, r: chin, l: lie(0.05, 0.545, 0.27, SHAPES.relaxed, [1, -0.42, -0.1]), body: { pitch: 0.04, roll: 0.03 } }, { at: 1.1, shake: { by: [0.004, 0.011, 0.003], hz: 0.9 }, body: { roll: 0.07, yaw: 0.05, z: -0.02 } }, { at: 3.4, body: { roll: -0.03, yaw: -0.08, pitch: 0.02 } }, { at: 5.4, shake: { by: [0, 0, 0], hz: 1 }, r: apartR, l: apartL, body: {} }] },
  // leans back, hands behind his head
  recline: { len: 8, often: 0.8, pace: 5, keys: [{ at: 0, r: beside(0.34), body: { z: 0.03, shrug: 0.004, roll: 0.03 } }, { at: 0.35, l: beside(0.34) }, { at: 0.75, r: crown, body: { z: 0.06, y: -0.006 } }, { at: 1.1, l: crown, body: { z: 0.075, y: -0.012, pitch: -0.08 } }, { at: 2.8, body: { z: 0.085, y: -0.016, pitch: -0.03 }, look: [0.5, 0.3, -0.6] }, { at: 4.6, body: { z: 0.08, y: -0.014, pitch: -0.05 }, look: [0, 0.6, -1.1] }, { at: 6, r: beside(0.32), l: beside(0.32), body: { z: 0.03 } }, { at: 6.6, r: apartR, l: apartL, body: {} }] },
  // warms his hands
  rub: { len: 3.8, often: 1, keys: [{ at: 0, r: palms(0.075, 0.57), l: palms(0.075, 0.57), body: { z: 0.01 } }, { at: 0.7, shake: { by: [0, 0.01, 0.026], hz: 2.7, off: 0.5 }, body: { z: -0.012, shrug: 0.008, pitch: 0.03 } }, { at: 2.5, shake: { by: [0, 0, 0], hz: 2 }, body: { shrug: 0 } }, { at: 2.8, r: apartR, l: apartL }] },
  // drums with his fingers
  drum: { len: 5, often: 1.2, keys: [{ at: 0, r: lie(0.27, 0.545, 0.16, SHAPES.relaxed), l: apartL, body: { roll: 0.03 } }, { at: 0.7, drum: 1 }, { at: 2.4, drum: 0, body: { roll: 0.05, yaw: 0.06 } }, { at: 2.9, drum: 1 }, { at: 4.3, drum: 0, body: {} }] },
  // stiff neck: ear to one shoulder, then the other, shoulders up and round
  loosen: { len: 5.6, often: 1, keys: [{ at: 0, r: wideR, l: wideR, body: { roll: 0.4, yaw: 0.05, pitch: 0.03 } }, { at: 1.2, body: { roll: -0.4, yaw: -0.05, pitch: 0.05 } }, { at: 2.5, body: { shrug: 0.034, pitch: -0.05, y: 0.004 } }, { at: 3.2, body: { shrug: 0.03, z: 0.025, pitch: -0.1 } }, { at: 3.8, body: { shrug: -0.004, y: -0.012, pitch: 0.03 } }, { at: 4.7, body: {} }] },
  // gets down low and looks along the line, from one side and then the other
  sight: { len: 6.8, often: 1.5, pace: 5.5, keys: [{ at: 0, r: wideR, l: wideR, body: { z: -0.07, y: -0.06, x: 0.05, roll: 0.1, turn: -0.06 }, look: [0.05, 0, 0.1] }, { at: 1.5, body: { z: -0.1, y: -0.09, x: 0.1, roll: 0.17, turn: -0.1 }, look: [0, 0, 0] }, { at: 3, body: { z: -0.09, y: -0.08, x: -0.09, roll: -0.14, turn: 0.1 }, look: [-0.05, 0, -0.1] }, { at: 4.6, body: { z: -0.03, y: -0.02, pitch: 0.06 } }, { at: 5.4, body: {}, r: apartR, l: apartL }] },
  // draws his shot in the air
  trace: { len: 5, often: 1, keys: [{ at: 0, r: trace(0.2, 0.5), l: apartL, body: { z: -0.03, roll: 0.04 }, look: [0.1, 0, 0.3] }, { at: 0.8, r: trace(0.13, 0.4), look: [0.05, 0, 0.12] }, { at: 1.5, r: trace(0.06, 0.36), look: [-0.04, 0, -0.05] }, { at: 2.1, r: trace(0.17, 0.44), look: [0.1, 0, 0.25] }, { at: 2.8, r: trace(0.08, 0.38), look: [0, 0, 0], body: { z: -0.04, roll: -0.03, pitch: 0.03 } }, { at: 3.7, r: apartR, body: {} }] },
  // sees what goes on in the room behind you, and to the side
  around: { len: 6, often: 1.2, keys: [{ at: 0, r: apartR, l: apartL, body: { yaw: 0.42, turn: 0.16, x: 0.015, pitch: -0.03 }, look: [1.6, 0.4, -0.6] }, { at: 2, body: { yaw: 0.3, turn: 0.1, pitch: 0 }, look: [1.2, 0.1, -1.1] }, { at: 3, body: { yaw: -0.34, turn: -0.14, x: -0.015 }, look: [-1.5, 0.35, -0.7] }, { at: 4.8, body: {} }] },
  // a deep breath and a sigh
  sigh: { len: 4.4, often: 0.8, keys: [{ at: 0, body: { shrug: 0.022, y: 0.01, z: 0.02, pitch: -0.05 } }, { at: 1.5, body: { shrug: -0.004, y: -0.02, z: -0.005, pitch: 0.09 } }, { at: 3, body: {} }] },

  // ---- gestures
  pump: { len: 2.3, often: 0, pace: 9, keys: [{ at: 0.15, r: fist(0.21, 0.55), l: apartL, body: { z: 0.02, shrug: 0.01 } }, { at: 0.6, r: fist(0.1, 0.59), body: { y: -0.018, pitch: 0.07, turn: 0.07 } }, { at: 0.95, r: fist(0.16, 0.57), body: { y: 0 } }, { at: 1.5, r: apartR, body: {} }] },
  arms: { len: 2.8, often: 0, pace: 8, keys: [{ at: 0.2, r: fist(0.34, 0.6), l: fist(0.34, 0.6), body: { z: 0.05, pitch: -0.1, shrug: 0.012 } }, { at: 0.75, shake: { by: [0, 0.02, 0], hz: 2.6 } }, { at: 1.6, shake: { by: [0, 0, 0], hz: 2 }, r: apartR, l: apartL, body: {} }] },
  palm: { len: 3.8, often: 0, pace: 7, keys: [{ at: 0.35, r: brow, l: apartL, body: { pitch: 0.22, y: -0.02 } }, { at: 1.4, shake: { by: [0.014, 0, 0], hz: 0.9 }, body: { pitch: 0.24, y: -0.026, yaw: 0.06 } }, { at: 2.6, shake: { by: [0, 0, 0], hz: 1 }, r: apartR, body: {} }] },
  crown: { len: 3.6, often: 0, pace: 7, keys: [{ at: 0.2, r: beside(0.42), l: beside(0.42), body: { z: 0.03 } }, { at: 0.6, r: temple, l: temple, body: { z: 0.05, pitch: -0.08 } }, { at: 1.7, body: { pitch: 0.12, y: -0.02 } }, { at: 2.5, r: apartR, l: apartL, body: {} }] },
  clap: { len: 3.2, often: 0, pace: 8, keys: [{ at: 0.1, r: palms(0.1, 0.56, 0.07), l: palms(0.1, 0.56, 0.07) }, { at: 0.55, shake: { by: [0.038, 0.004, 0], hz: 2.9 }, body: { pitch: 0.04 } }, { at: 2.1, shake: { by: [0, 0, 0], hz: 2.9 } }, { at: 2.25, r: apartR, l: apartL, body: {} }] },
};
export const IDLE = Object.keys(MOVES).filter((k) => MOVES[k]!.often > 0);

/** Plays one move at a time and says where hands and body should be now. */
export class Mover {
  name: string | null = null; r: Rest | null = null; l: Rest | null = null; body: Sway = { ...NO_SWAY }; look: V3 | null = null; drum = 0; pace = 6.5; private shake: Shake | null = null;
  private t = 0; private next = 0; private flip = false; private wait: number; private recent: string[] = [];
  constructor(private readonly rand: () => number) { this.wait = 5 + rand() * 4; }
  private then: [string, boolean] | null = null; private outT = 0;
  /** On his way out of a move whose hands were behind his head: they come round the side first, never through him. */
  get leaving(): boolean { return this.outT > 0; }
  /** Enough of this; whatever comes next has to wait while `leaving`. */
  leave(): void {
    if (!this.name || this.outT > 0) return; const up = (x: Rest | null) => !!x && x.head > 0.5; if (!up(this.r) && !up(this.l)) { this.stop(); return; }
    if (up(this.r)) this.r = beside(0.3); if (up(this.l)) this.l = beside(0.3); this.body = { ...NO_SWAY }; this.look = null; this.shake = null; this.drum = 0; this.pace = 10; this.outT = 0.5;
  }
  play(name: string, flip = this.rand() < 0.4): void { const m = MOVES[name]; if (!m) return; this.leave(); if (this.leaving) { this.then = [name, flip]; return; } this.stop(); this.name = name; this.flip = flip; this.pace = m.pace ?? 6.5; this.recent = [...this.recent.slice(-3), name]; }
  stop(): void { this.name = null; this.outT = 0; this.t = 0; this.next = 0; this.r = this.l = null; this.body = { ...NO_SWAY }; this.look = null; this.shake = null; this.drum = 0; this.pace = 6.5; }
  /** idle: nothing else is going on, so he may start something of his own. */
  update(dt: number, idle: boolean): void {
    if (!this.name) {
      this.wait = idle ? this.wait - dt : Math.max(this.wait, 2.5); if (this.wait > 0) return;
      const can = IDLE.filter((n) => !this.recent.includes(n)); let x = this.rand() * can.reduce((s, n) => s + MOVES[n]!.often, 0); this.play(can.find((n) => (x -= MOVES[n]!.often) <= 0) ?? can[0]!); this.wait = 3.5 + this.rand() * 6;
    }
    if (this.outT > 0) { if ((this.outT -= dt) <= 0) { const n = this.then; this.then = null; this.stop(); if (n) this.play(...n); } return; }
    const m = MOVES[this.name!]!; this.t += dt; if (this.t > m.len) { this.stop(); return; }
    while (this.next < m.keys.length && m.keys[this.next]!.at <= this.t) {
      const k = m.keys[this.next++]!, s = this.flip ? -1 : 1, [r, l] = this.flip ? [k.l, k.r] : [k.r, k.l]; if (r) this.r = r; if (l) this.l = l;
      if (k.body) { const b = { ...NO_SWAY, ...k.body }; b.x *= s; b.yaw *= s; b.roll *= s; b.turn *= s; this.body = b; } if (k.look) this.look = [k.look[0] * s, k.look[1], k.look[2]]; if (k.shake) this.shake = k.shake; if (k.drum !== undefined) this.drum = k.drum;
    }
  }
  /** Which hand the drumming is for. */
  get hand(): 'l' | 'r' { return this.flip ? 'l' : 'r'; }
  shaking(side: 'l' | 'r', out: V3): V3 { const s = this.shake; if (!s) { out[0] = out[1] = out[2] = 0; return out; } const p = Math.sin(2 * Math.PI * (this.t * s.hz + (side === 'l' ? s.off ?? 0 : 0))); out[0] = s.by[0] * p; out[1] = s.by[1] * p; out[2] = s.by[2] * p; return out; }
}
