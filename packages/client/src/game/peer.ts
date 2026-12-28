/** On your turn: the mouse moves the head, and the head moves the seat. Pure numbers, no camera. */
import { clampPose, type Pose } from './core.ts';

/** The head on your turn is already bent over the board a little. */
const BENT = 0.42, REACH = 1.3;
/** From WARN on the screen says so. Past 1 only balance keeps the last cheek down; at OFF for this long (s) it goes, and so does the turn. */
export const WARN = 0.86, OFF = 1.24, GRACE = 0.5;
const DOWN = 0.5, LIE = 1.25, UP = 2.2;
const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export class Peer {
  /** Where the player wants to look, -1..1: x to the right, y down the screen. */
  x = 0; y = 0;
  private off = 0; private t = -1; private thud = false; private sat = false; side = 1;
  /** A new turn. A mouse that happens to be parked at the edge of the screen tips nobody over: it has to have been near the middle first. */
  begin() { this.x = this.y = 0; this.off = 0; this.sat = false; }
  get fallen() { return this.t >= 0; }
  get landed() { return this.t >= DOWN; }
  to(x: number, y: number) { this.x = Math.min(1, Math.max(-1, x)); this.y = Math.min(1, Math.max(-1, y)); }
  /** The mouse left the table for a button: sit back on one cheek. */
  settle() { this.x = Math.min(0.66, Math.max(-0.66, this.x)); }
  private raw(): Pose { return { side: this.x * REACH, forward: BENT - this.y * 0.25, rise: 0, yaw: 0 }; }
  private effort() { const p = this.raw(); return Math.hypot(p.side, p.forward); }
  /** What the rule allows of it. This is all that is ever sent to the other player. */
  pose(): Pose { return clampPose(this.raw()); }
  /** The spot on the board being looked at, seat frame, metres. */
  look() { return { x: this.x * 0.1, z: 0.15 + this.y * 0.13 }; }
  get warn() { return !this.fallen && this.sat && this.effort() >= WARN; }
  /** 0..1: how near to going over. */
  get tip() { return this.fallen ? 1 : !this.sat ? 0 : Math.min(1, Math.max(0, (this.effort() - 1) / (OFF - 1))); }
  /** 0 seated, 1 on the floor. */
  get fall() { return this.t < 0 ? 0 : this.t < DOWN ? (this.t / DOWN) ** 2 : 1 - ease((this.t - LIE) / (UP - LIE)); }
  update(dt: number, on: boolean): 'fell' | 'thud' | 'back' | null {
    if (this.t >= 0) {
      this.t += dt; if (!this.thud && this.t >= DOWN) { this.thud = true; return 'thud'; }
      if (this.t >= UP) { this.t = -1; this.off = 0; this.x = this.y = 0; return 'back'; } return null;
    }
    if (Math.abs(this.x) > 0.02) this.side = Math.sign(this.x);
    if (this.effort() < WARN) this.sat = true;
    this.off = on && this.sat && this.effort() >= OFF ? this.off + dt : 0;
    if (this.off < GRACE) return null; this.t = 0; this.thud = false; return 'fell';
  }
}
