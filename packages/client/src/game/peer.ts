/** On your turn: the mouse moves the head a little over the board. Pure numbers, no camera. */
import { clampPose, type Pose } from './core.ts';

/** The head on your turn is already bent over the board a little. */
export const BENT = 0.42; const REACH = 1.3;
/** Up to here (0..1 to the side) the pointer moves freely; the ends of the shooting line lie inside it. */
export const WARN = 0.55;

export class Peer {
  /** Where the player wants to look, -1..1: x to the right, y down the screen. */
  x = 0; y = 0;
  begin() { this.x = this.y = 0; }
  to(x: number, y: number) { this.x = Math.min(1, Math.max(-1, x)); this.y = Math.min(1, Math.max(-1, y)); }
  /** The mouse left the table for a button: back towards the middle. */
  settle() { this.x = Math.min(0.5, Math.max(-0.5, this.x)); }
  pose(): Pose { return clampPose({ side: this.x * REACH, forward: BENT - this.y * 0.25, rise: 0, yaw: 0 }); }
  /** The spot on the board being looked at, seat frame, metres. */
  look() { return { x: this.x * 0.1, z: 0.15 + this.y * 0.13 }; }
}
