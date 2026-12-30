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
interface Key { at: number; r?: Rest; l?: Rest; body?: Partial<Sway>; look?: V3; shake?: Shake; /** fingers drum on the table, 0..1 */ drum?: number; /** so many pats with all fingers */ pat?: number; /** up and down on the seat, metres, until told otherwise */ bounce?: number }
export interface Move { len: number; keys: Key[]; /** how often, against the others; 0 = only as a gesture */ often: number; /** springs of the hands, per second */ pace?: number }

const UP = SHAPES;
const beside = (y = 0.36): Rest => free([0.27, y, 0.66], [-0.25, 0.9, 0.1], [0.75, 0.2, -0.5], UP.relaxed, 0.6, [1, -0.5, -0.2]);
const apartR = lie(0.325, 0.55, 0.12, SHAPES.drape), apartL = lie(0.33, 0.542, 0.15, SHAPES.relaxed), wideR = lie(0.36, 0.535, 0.05, SHAPES.flat, [0.7, -0.75, 0.3]);
const tapR = lie(0.3, 0.548, 0.14, SHAPES.drape), openR = free([0.33, TABLE_TOP + 0.02, 0.53], [0.12, 0.05, -0.99], [0.5, -0.86, 0], SHAPES.offer);

/**
 * One hand over the other. Between the board and the edge of the table there is no more than a hand's breadth of wood: fingers that pointed forward came to lie on the rail, and both hands hung in the air
 * ten centimeters above the table. So the forearms lie along the edge and the hands across, the lower one flat on the wood.
 */
export const FOLDED: { r: Rest; l: Rest } = { r: lie(0.09, 0.545, 0.4, SHAPES.over, [1, -0.7, -0.05]), l: lie(0.06, 0.54, 0.3, SHAPES.under, [1, -0.7, -0.05]) };
/** His hands stay on the table: lifted to his face, clapping or drawing in the air they never looked right. */
export const MOVES: Record<string, Move> = {
  // drums with his fingers
  drum: { len: 5, often: 1.2, keys: [{ at: 0, r: lie(0.27, 0.545, 0.16, SHAPES.relaxed), l: apartL, body: { roll: 0.03 } }, { at: 0.7, drum: 1 }, { at: 2.4, drum: 0, body: { roll: 0.05, yaw: 0.06 } }, { at: 2.9, drum: 1 }, { at: 4.3, drum: 0, body: {} }] },
  // stiff neck: ear to one shoulder, then the other, shoulders up and round
  loosen: { len: 5.6, often: 1, keys: [{ at: 0, r: wideR, l: wideR, body: { roll: 0.4, yaw: 0.05, pitch: 0.03 } }, { at: 1.2, body: { roll: -0.4, yaw: -0.05, pitch: 0.05 } }, { at: 2.5, body: { shrug: 0.034, pitch: -0.05, y: 0.004 } }, { at: 3.2, body: { shrug: 0.03, z: 0.025, pitch: -0.1 } }, { at: 3.8, body: { shrug: -0.004, y: -0.012, pitch: 0.03 } }, { at: 4.7, body: {} }] },
  // reads the board: the head goes over to one side, then the other, chin in. Getting down low for it only pushed the chin out
  sight: { len: 6.2, often: 1.2, pace: 5, keys: [{ at: 0, r: wideR, l: wideR, body: { roll: 0.1, x: 0.03, pitch: 0.05 }, look: [0.05, 0, 0.1] }, { at: 1.6, body: { roll: 0.05, x: 0.01, pitch: 0.06 }, look: [0, 0, -0.04] }, { at: 3.1, body: { roll: -0.1, x: -0.03, pitch: 0.05 }, look: [-0.06, 0, 0.06] }, { at: 4.9, body: {}, r: apartR, l: apartL }] },
  // sees what goes on in the room behind you, and to the side
  around: { len: 6, often: 1.2, keys: [{ at: 0, r: apartR, l: apartL, body: { yaw: 0.42, turn: 0.16, x: 0.015, pitch: -0.03 }, look: [1.6, 0.4, -0.6] }, { at: 2, body: { yaw: 0.3, turn: 0.1, pitch: 0 }, look: [1.2, 0.1, -1.1] }, { at: 3, body: { yaw: -0.34, turn: -0.14, x: -0.015 }, look: [-1.5, 0.35, -0.7] }, { at: 4.8, body: {} }] },
  // a deep breath and a sigh
  sigh: { len: 4.4, often: 0.8, keys: [{ at: 0, body: { shrug: 0.022, y: 0.01, z: 0.02, pitch: -0.05 } }, { at: 1.5, body: { shrug: -0.004, y: -0.02, z: -0.005, pitch: 0.09 } }, { at: 3, body: {} }] },

  // ---- gestures
  // a few light taps of the fingers
  tap: { len: 1.9, often: 0, keys: [{ at: 0, r: tapR, l: apartL }, { at: 0.35, drum: 0.7 }, { at: 1.25, drum: 0 }] },
  // two pats of the flat fingers: well played
  pat: { len: 1.7, often: 0, keys: [{ at: 0, r: tapR, l: apartL }, { at: 0.4, pat: 2 }] },
  // opens his hands on the table: nothing to be done
  palms: { len: 2.6, often: 0, pace: 6, keys: [{ at: 0, r: openR, l: openR }, { at: 1.8, r: apartR, l: apartL }] },
  // folds his hands
  fold: { len: 4, often: 0, pace: 4.5, keys: [{ at: 0, ...FOLDED }] },
};
export const IDLE = Object.keys(MOVES).filter((k) => MOVES[k]!.often > 0);

/** Plays one move at a time and says where hands and body should be now. */
export class Mover {
  name: string | null = null; r: Rest | null = null; l: Rest | null = null; body: Sway = { ...NO_SWAY }; look: V3 | null = null; drum = 0; bounce = 0; /** 0..1: how far the fingers are lifted for a pat */ lift = 0; private pats = 0; private patT = 0; pace = 6.5; private shake: Shake | null = null;
  private t = 0; private next = 0; private flip = false; private wait: number; private recent: string[] = [];
  private readonly idle: string[];
  /** moves: what this person can do; how often he does a thing of his own accord stands in each. */
  constructor(private readonly rand: () => number, readonly moves: Record<string, Move> = MOVES) { this.idle = Object.keys(moves).filter((k) => moves[k]!.often > 0); this.wait = 5 + rand() * 4; }
  private then: [string, boolean] | null = null; private outT = 0;
  /** On his way out of a move whose hands were behind his head: they come round the side first, never through him. */
  get leaving(): boolean { return this.outT > 0; }
  /** Enough of this; whatever comes next has to wait while `leaving`. */
  leave(): void {
    if (!this.name || this.outT > 0) return; const up = (x: Rest | null) => !!x && x.head > 0.5; if (!up(this.r) && !up(this.l)) { this.stop(); return; }
    if (up(this.r)) this.r = beside(0.3); if (up(this.l)) this.l = beside(0.3); this.body = { ...NO_SWAY }; this.look = null; this.shake = null; this.drum = 0; this.pace = 10; this.outT = 0.5;
  }
  play(name: string, flip = this.rand() < 0.4): void { const m = this.moves[name]; if (!m) return; this.leave(); if (this.leaving) { this.then = [name, flip]; return; } this.stop(); this.name = name; this.flip = flip; this.pace = m.pace ?? 6.5; this.recent = [...this.recent.slice(-3), name]; }
  stop(): void { this.name = null; this.outT = 0; this.t = 0; this.next = 0; this.r = this.l = null; this.body = { ...NO_SWAY }; this.look = null; this.shake = null; this.drum = 0; this.bounce = 0; this.lift = this.pats = 0; this.pace = 6.5; }
  /** idle: nothing else is going on, so he may start something of his own. */
  update(dt: number, idle: boolean): void {
    if (!this.name) {
      this.wait = idle ? this.wait - dt : Math.max(this.wait, 2.5); if (this.wait > 0) return;
      const can = this.idle.filter((n) => !this.recent.includes(n)); let x = this.rand() * can.reduce((s, n) => s + this.moves[n]!.often, 0); this.play(can.find((n) => (x -= this.moves[n]!.often) <= 0) ?? can[0]!); this.wait = 3.5 + this.rand() * 6;
    }
    if (this.outT > 0) { if ((this.outT -= dt) <= 0) { const n = this.then; this.then = null; this.stop(); if (n) this.play(...n); } return; }
    if (this.pats) { this.patT += dt / 0.3; this.lift = this.patT >= this.pats ? 0 : Math.sin(Math.PI * (this.patT % 1) ** 0.75) ** 2; if (this.patT >= this.pats) this.pats = 0; }
    const m = this.moves[this.name!]!; this.t += dt; if (this.t > m.len) { this.stop(); return; }
    while (this.next < m.keys.length && m.keys[this.next]!.at <= this.t) {
      const k = m.keys[this.next++]!, s = this.flip ? -1 : 1, [r, l] = this.flip ? [k.l, k.r] : [k.r, k.l]; if (r) this.r = r; if (l) this.l = l;
      if (k.body) { const b = { ...NO_SWAY, ...k.body }; b.x *= s; b.yaw *= s; b.roll *= s; b.turn *= s; this.body = b; } if (k.look) this.look = [k.look[0] * s, k.look[1], k.look[2]]; if (k.shake) this.shake = k.shake; if (k.drum !== undefined) this.drum = k.drum; if (k.bounce !== undefined) this.bounce = k.bounce; if (k.pat) { this.pats = k.pat; this.patT = 0; }
    }
  }
  /** Seconds into the move. */
  get time(): number { return this.t; }
  /** Which hand the drumming is for. */
  get hand(): 'l' | 'r' { return this.flip ? 'l' : 'r'; }
  shaking(side: 'l' | 'r', out: V3): V3 { const s = this.shake; if (!s) { out[0] = out[1] = out[2] = 0; return out; } const p = Math.sin(2 * Math.PI * (this.t * s.hz + (side === 'l' ? s.off ?? 0 : 0))); out[0] = s.by[0] * p; out[1] = s.by[1] * p; out[2] = s.by[2] * p; return out; }
}
