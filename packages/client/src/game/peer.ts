/** On your turn: the mouse moves the head, and the head moves the seat. Pure numbers, no camera. */
import { clampPose, type Pose } from './core.ts';

/** The head on your turn is already bent over the board a little. */
export const BENT = 0.42; const REACH = 1.3;
/** From WARN on (how far to the side, 0..1) the second cheek is going and the screen says so; a balance budget runs down until it is gone.
 *  Just past WARN it lasts EDGE seconds; at DEEP, or while still moving outward, only QUICK. Never less than FLOOR after the warning. Back inside is safe at once. */
export const WARN = 0.55, DEEP = 0.8, EDGE = 1.3, QUICK = 0.55, FLOOR = 0.4;
const BACK = WARN - 0.02, REFILL = 0.5;
const DOWN = 0.5, LIE = 1.25, UP = 2.2;
const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export class Peer {
  /** Where the player wants to look, -1..1: x to the right, y down the screen. */
  x = 0; y = 0;
  private spent = 0; private since = 0; private going = false; private was = 0; private speed = 0; private t = -1; private thud = false; private sat = false; side = 1;
  /** A new turn. A mouse that happens to be parked at the edge of the screen tips nobody over: it has to have been near the middle first. */
  /** Leaving the table: whatever was going on is over. */
  reset() { this.t = -1; this.thud = false; this.begin(); }
  begin() { this.x = this.y = this.was = this.speed = 0; this.steady(); this.sat = false; }
  /** Sit back and count nothing until the mouse has been near the middle again. */
  park() { this.settle(); this.steady(); this.sat = false; }
  private steady() { this.spent = this.since = 0; this.going = false; }
  get fallen() { return this.t >= 0; }
  get landed() { return this.t >= DOWN; }
  to(x: number, y: number) { this.x = Math.min(1, Math.max(-1, x)); this.y = Math.min(1, Math.max(-1, y)); }
  /** The mouse left the table for a button: sit back on one cheek. */
  settle() { this.x = Math.min(0.5, Math.max(-0.5, this.x)); }
  private raw(): Pose { return { side: this.x * REACH, forward: BENT - this.y * 0.25, rise: 0, yaw: 0 }; }
  /** What the rule allows of it. This is all that is ever sent to the other player. */
  pose(): Pose { return clampPose(this.raw()); }
  /** The spot on the board being looked at, seat frame, metres. */
  look() { return { x: this.x * 0.1, z: 0.15 + this.y * 0.13 }; }
  get warn() { return !this.fallen && this.going; }
  /** 0..1: how much of the balance is gone. */
  get tip() { return this.fallen ? 1 : Math.min(1, this.spent); }
  /** 0 seated, 1 on the floor. */
  get fall() { return this.t < 0 ? 0 : this.t < DOWN ? (this.t / DOWN) ** 2 : 1 - ease((this.t - LIE) / (UP - LIE)); }
  update(dt: number, on: boolean): 'fell' | 'thud' | 'back' | null {
    if (this.t >= 0) {
      this.t += dt; if (!this.thud && this.t >= DOWN) { this.thud = true; return 'thud'; }
      if (this.t >= UP) { this.t = -1; this.begin(); this.sat = true; return 'back'; } return null;
    }
    if (Math.abs(this.x) > 0.02) this.side = Math.sign(this.x);
    const far = Math.abs(this.x); if (far < WARN) this.sat = true;
    if (dt > 0) this.speed += ((far - this.was) / dt - this.speed) * (1 - Math.exp(-dt * 12)); this.was = far;
    this.going = on && this.sat && far >= (this.going ? BACK : WARN);
    if (!this.going) { this.since = 0; this.spent = Math.max(0, this.spent - dt / REFILL); return null; }
    const hurry = Math.max(Math.min(1, (far - WARN) / (DEEP - WARN)), Math.min(1, Math.max(0, this.speed) / 0.4));
    this.since += dt; this.spent += dt * (1 / EDGE + (1 / QUICK - 1 / EDGE) * hurry);
    if (this.spent < 1 || this.since < FLOOR) return null; this.t = 0; this.thud = false; return 'fell';
  }
}
