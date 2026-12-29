/**
 * On my own turn the eyes follow the disc and the mouse, and the corner in which the sign and my tray lie leaves the picture. Then both slide over the table together, by the least that keeps them whole in it.
 * The place follows from the picture alone, without a memory: it is as steady as the eyes are, and nothing moves while both are inside. No picture makes new objects here.
 */
import * as THREE from 'three';
import { EDGE } from './view.ts';

/** What to do with sign and tray, seat frame: grown by g about the anchor, moved by x and z, then drawn towards the eye by s (1: not at all), which changes nothing in the picture. */
export interface Kept { x: number; z: number; g: number; s: number; ex: number; ey: number; ez: number }
/** Points of the sign and the tray, seat frame, x y z each. hull: every corner. top: what could hide the board. foot: what stands on the table. caps: foot and head of a capital, in pairs. */
export interface Things { ax: number; az: number; hull: Float64Array; top: Float64Array; foot: Float64Array; caps: Float64Array }
/** hold: on an upright phone they always stay at the left edge (1), or the right (-1): the arm that shoots comes in from the other side and must not lie over the power. */
export interface Frame { l: number; r: number; b: number; hold?: number }

const v = new THREE.Vector3(), TABLE = -0.052, RAIL = EDGE[0][1] + 0.003, R = EDGE[1][0];
/** Smallest capitals, CSS pixels, and the most that sign and tray may grow for them. */
const CAP = 12.4, MOST = 1.45;

export class Keeper {
  readonly out: Kept = { x: 0, z: 0, g: 1, s: 1, ex: 0, ey: 1, ez: 0 };
  private cam!: THREE.Camera; private w = 1; private h = 1; private turn = 1; private t!: Things; private x0 = 0; private x1 = 0; private y1 = 0;
  private put(a: Float64Array, i: number) { const o = this.out, t = this.t; v.set(t.ax + o.x + (a[i]! - t.ax) * o.g, TABLE + (a[i + 1]! - TABLE) * o.g, t.az + o.z + (a[i + 2]! - t.az) * o.g); }
  private see() { v.x *= this.turn; v.z *= this.turn; v.project(this.cam); v.x = ((v.x + 1) / 2) * this.w; v.y = ((1 - v.y) / 2) * this.h; }
  private box() { let x0 = 1e9, x1 = -1e9, y1 = -1e9; const a = this.t.hull; for (let i = 0; i < a.length; i += 3) { this.put(a, i); this.see(); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y1 = Math.max(y1, v.y); } this.x0 = x0; this.x1 = x1; this.y1 = y1; }
  /** Over the table by so many pixels to the right and down. */
  private slide(px: number, py: number) {
    const o = this.out, t = this.t, X = t.ax + o.x, Z = t.az + o.z, d = 0.005; v.set(X, TABLE, Z); this.see(); const x = v.x, y = v.y; v.set(X + d, TABLE, Z); this.see(); const a = (v.x - x) / d, c = (v.y - y) / d; v.set(X, TABLE, Z + d); this.see(); const b = (v.x - x) / d, e = (v.y - y) / d, det = a * e - b * c;
    if (Math.abs(det) < 1) return; o.x += Math.max(-0.2, Math.min(0.2, (px * e - py * b) / det)); o.z += Math.max(-0.2, Math.min(0.2, (py * a - px * c) / det));
  }
  private inside(f: Frame): boolean { this.box(); const px = f.hold ? (f.hold > 0 ? f.l + 4 - this.x0 : f.r - 4 - this.x1) : this.x0 < f.l ? f.l - this.x0 : this.x1 > f.r ? Math.max(f.r - this.x1, f.l - this.x0) : 0, py = this.y1 > f.b ? f.b - this.y1 : 0; if (Math.abs(px) < 0.05 && Math.abs(py) < 0.05) return true; this.slide(px, py); return false; }
  /** How far the nearest part is from hiding the board, metres at the rim. */
  private air(): number { const o = this.out, a = this.t.top; let n = 9; for (let i = 0; i < a.length; i += 3) { this.put(a, i); const x = v.x, y = v.y, z = v.z; for (let k = 0; k < EDGE.length; k++) { const q = (o.ey - EDGE[k]![1]) / (o.ey - y); n = Math.min(n, Math.hypot(o.ex + (x - o.ex) * q, o.ez + (z - o.ez) * q) - EDGE[k]![0]); } } return n; }
  /** Height of the smallest capitals, had nothing grown. */
  private capital(): number { const a = this.t.caps; let n = 1e9; for (let i = 0; i < a.length; i += 6) { this.put(a, i); this.see(); const x = v.x, y = v.y; this.put(a, i + 3); this.see(); n = Math.min(n, Math.hypot(v.x - x, v.y - y)); } return n / this.out.g; }

  /** seat: whose eyes. f: the part of the picture they have to be in, CSS pixels. */
  keep(cam: THREE.Camera, seat: number, w: number, h: number, f: Frame, t: Things): Kept {
    const o = this.out; this.cam = cam; this.w = w; this.h = h; this.t = t; this.turn = seat ? -1 : 1; o.x = o.z = 0; o.g = o.s = 1; o.ex = cam.position.x * this.turn; o.ey = cam.position.y; o.ez = cam.position.z * this.turn;
    // No room beside the board: the letters go down to the size that is still easy to read. Where even so the sign would come near the shooting line (a finger dragging the look far up on a small phone) a little further.
    let tight = 0, last = 0;
    for (let i = 0; i < 8; i++) {
      const g = Math.min(MOST, CAP / this.capital()); o.g = (g > 1 ? g : 1 - (1 - g) * tight) * (1 - 0.15 * last); for (let j = 0; j < 3; j++) if (this.inside(f)) break;
      const short = 0.002 - this.air(); if (i === 0) tight = Math.min(1, Math.max(0, short / 0.03)); if (i === 4) last = Math.min(1, Math.max(0, (short - 0.072) / 0.012)); if (short <= 0) continue; // over the rim: to the left, where it curves away, as far as the picture goes
      if (i < 7) { this.box(); this.slide(-Math.min(Math.max(0, this.x0 - f.l), short * h * 1.6), 0); }
    }
    for (let j = 0; j < 8; j++) if (this.inside(f)) break;
    // Where there is no room beside the board they lie on its rim: drawn towards the eye until they are above it. The picture is the same, only that nothing sticks in the wood.
    for (let i = 0; i < t.foot.length; i += 3) { this.put(t.foot, i); if (Math.hypot(v.x, v.z) < R) { o.s = (o.ey - RAIL) / (o.ey - TABLE); break; } } return o;
  }
}
