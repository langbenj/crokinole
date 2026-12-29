/** Where the eyes are and where they look. The head comes from the seat rules alone; this file only chooses the gaze. */
import * as THREE from 'three';
import { BOARD, HEAD_REST, clampPose, headTransform, type Pose, type Seat } from './core.ts';

const D = Math.PI / 180;
/**
 * Vertical field of view on a landscape screen. From the seated eye the near shooting line is 52 degrees below level and
 * the opponent's hairline about 4 above it; both have to be in the picture while aiming, with room under the disc to pull back.
 */
const FOV = 66 * D;
/** Gaze while watching: the opponent's whole head, the room behind him, most of the board. */
const WATCH = 14 * D, WATCH_TALL = 20 * D;
/** Gaze while placing and aiming: at least this far down, and never so far that his hairline leaves the top. */
const AIM_MIN = 24 * D, HAIRLINE = 4.2 * D;
/** Half width of the board (with a little air) over its distance along the view: what a tall screen has to fit. */
const HALF_W = 0.6;
/** How much narrower the view gets on my turn. */
/** Half the height of the filmed petting at one metre (people/petfilm.ts). */
const PET_REEL = 0.348;
const ZOOM = 0.33, ZOOM_WIDE = 0.2; // on a wide screen the player's tray beside the board has to stay in the picture
/** Start screen: standing a little behind the chair, the rack of discs at the foot of the picture and the man at the top. */
const START = { y: 0.62, z: 0.8, low: 70.5 * D, lowWide: 67.5 * D };

/** place: standing back behind the chair, to see the whole room. Menus only. */
export type ViewKind = 'match' | 'home' | 'boards' | 'place';
export interface Head { x: number; y: number; z: number; pitch: number; yaw: number }

const EU = new THREE.Euler();
export class View {
  readonly cam = new THREE.PerspectiveCamera(50, 1, 0.05, 60);
  private w = 1; private h = 1; private fov = FOV;
  /** 0 = looking up at the table and the opponent, 1 = looking down at the disc. */
  focus = 0; focusTo = 0; private focusV = 0;
  private over = 0; overTo = 0; /** How far above the board the eyes have to be for all of it, trays too, to fit beside the count. */ private high = 0.75; private boards = 0; kind: ViewKind = 'match';
  private kick = 0; private kickT = 0; private t = 0;
  /** Part of the screen covered by a menu, CSS pixels; the picture moves aside for it. In a match only for the count at the end of a round. */
  covered = { left: 0, bottom: 0 }; private offX = 0; private offY = 0;
  reduced = false; seat: Seat = 0;
  /** 0 = watching, 1 = my turn: bent over the board. look: the spot being looked at, seat frame. */
  close = 0; closeTo = 0; look = { x: 0, z: 0 }; private lookNow = { x: 0, z: 0 }; private wide = 0; private den = 1; private zoom = ZOOM;
  /** Turning to the dog beside the chair: 0..1, and where his head is, seat frame. */
  pet = 0; petTo = 0; petAt = { x: 0.5, y: -0.05, z: 0.75 }; /** He sits this much further out: a wide table. */ petOut = 0;

  /** 1 = sitting back while the other player shoots: far enough for the dog beside the chair to be in the picture. */
  back = 0; backTo = 0;

  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h); const aspect = this.w / this.h;
    this.fov = 2 * Math.atan(Math.max(Math.tan(FOV / 2), HALF_W / aspect));
    this.zoom = aspect >= 1.5 ? ZOOM_WIDE : aspect > 0.8 ? 0.13 : ZOOM; this.cam.fov = this.fov / D; this.cam.aspect = aspect; this.cam.updateProjectionMatrix();
  }

  /** Seat-frame head and gaze. Pure: the fuzz test calls it too. */
  head(pose: Pose): Head {
    const p = headTransform(clampPose(pose)), half = Math.tan(this.fov / 2);
    const tall = Math.min(1, Math.max(0, (this.fov - FOV) / (30 * D))), restDisc = Math.atan2(HEAD_REST.y, HEAD_REST.z - BOARD.outerLineR);
    const room = Math.min(210, Math.max(130, this.h * 0.2)), low = Math.max(0.2, 1 - (2 * room) / this.h);
    const watch = WATCH + (WATCH_TALL - WATCH) * tall, aim = Math.max(AIM_MIN, Math.min(this.fov / 2 - HAIRLINE, restDisc - Math.atan(low * half)));
    // Leaning keeps the eyes on the same spot, so the gaze turns with the body.
    const track = (rest: number) => { const spot = HEAD_REST.z - HEAD_REST.y / Math.tan(rest); return Math.atan2(p.y, Math.max(0.05, p.z - spot)); };
    const disc = Math.atan2(p.y, Math.max(0.02, p.z - BOARD.outerLineR)), up = track(watch), down = Math.max(track(aim), disc - Math.atan(0.82 * half));
    const f = this.focus;
    return { x: p.x, y: p.y, z: p.z, pitch: up + (down - up) * f, yaw: p.yaw };
  }

  impact(speed: number) { if (!this.reduced) { this.kick = Math.min(1, Math.max(this.kick, speed / 3)); this.kickT = 0; } }

  update(dt: number, pose: Pose) {
    this.t += dt;
    const w = 9.5, e = Math.exp(-w * dt), x = this.focus - this.focusTo, c = this.focusV + w * x;
    this.focus = this.focusTo + (x + c * dt) * e; this.focusV = (this.focusV - w * c * dt) * e;
    const go = (v: number, to: number, s: number) => v + Math.sign(to - v) * Math.min(Math.abs(to - v), dt / s);
    this.over = go(this.over, this.overTo, this.reduced ? 0.01 : 1.1); this.boards = go(this.boards, this.kind === 'boards' ? 1 : 0, this.reduced ? 0.01 : 0.9);
    this.wide = go(this.wide, this.kind === 'place' ? 1 : 0, this.reduced ? 0.01 : 1.3); this.den = go(this.den, this.kind === 'home' ? 1 : 0, this.reduced ? 0.01 : 0.9); if (this.kind !== 'match') this.closeTo = 0;
    this.pet = go(this.pet, this.petTo, this.reduced ? 0.01 : 0.75); this.back = go(this.back, this.kind === 'match' ? this.backTo : 0, this.reduced ? 0.01 : 1.15); const cl = this.reduced ? 1 : 1 - Math.exp(-dt * 8); this.close += (this.closeTo - this.close) * cl; if (Math.abs(this.closeTo - this.close) < 0.001) this.close = this.closeTo;
    this.lookNow.x += (this.look.x - this.lookNow.x) * cl; this.lookNow.z += (this.look.z - this.lookNow.z) * cl;
    const dn = this.denU(), half = Math.tan(this.fov / 2), petHalf = Math.min(half * 0.54, 0.6 / this.cam.aspect, this.cam.aspect < 1 ? 0.43 : 9), wideNow = half * (1 - this.zoom * this.close) * (1 - 0.18 * Math.min(1, Math.max(0, (1.5 - this.cam.aspect) / 0.8)) * this.back * (1 - this.close) * (1 - this.over)) * (1 - dn) + this.startTan() * dn, f = (2 * Math.atan(wideNow + (petHalf - wideNow) * this.pet)) / D; /* from any view, the start screen too, to the dog */ if (Math.abs(f - this.cam.fov) > 1e-4) { this.cam.fov = f; this.cam.updateProjectionMatrix(); }
    const m = this.kind === 'match' || this.petTo > 0, k = this.reduced ? 1 : 1 - Math.exp(-dt * 7), wx = m && !this.overTo ? 0 : -this.covered.left / 2, wy = this.overTo && this.petTo <= 0 ? this.covered.bottom / 2 : this.petTo > 0 ? -Math.max(0, (1 - PET_REEL / petHalf) / 2) * this.h /* the filmed hand reaches down to here: the foot of the picture goes no lower */ : m ? 0 : Math.min(this.covered.bottom / 2, this.h * (this.kind === 'boards' || this.kind === 'place' ? 0.3 : 0.17));
    this.offX = Math.abs(wx - this.offX) < 0.3 ? wx : this.offX + (wx - this.offX) * k; this.offY = Math.abs(wy - this.offY) < 0.3 ? wy : this.offY + (wy - this.offY) * k;
    if (this.offX || this.offY) this.cam.setViewOffset(this.w, this.h, this.offX, this.offY, this.w, this.h); else if (this.cam.view?.enabled) this.cam.clearViewOffset();
    if (this.overTo) { const to = 0.485 * this.h / (half * Math.max(120, Math.min(this.h - this.covered.bottom, this.w - this.covered.left))); this.high = this.over ? this.high + (to - this.high) * k : to; }
    this.apply(pose);
  }

  private denU() { const v = this.den; return v * v * v * (v * (v * 6 - 15) + 10); }
  /** Half the start screen's picture height at one metre: tall screens need more of it to fit the rack's width. */
  private startTan() { return Math.max(0.74, 0.425 / Math.max(0.3, (this.w - this.covered.left) / this.h)); }
  apply(pose: Pose) {
    const s = this.seat === 0 ? 1 : -1, h = this.head(pose), cam = this.cam, ss = (v: number) => v * v * v * (v * (v * 6 - 15) + 10);
    this.kickT += 1 / 60; this.kick *= 0.86; if (this.kick < 0.002) this.kick = 0;
    const k = this.kick * 0.0016; // a tenth of a degree: felt in the table, never moves the head itself
    let { x, y, z, pitch, yaw } = h;
    pitch += k * Math.sin(this.kickT * 95);
    if (this.kind === 'home' && !this.reduced) { yaw += 0.012 * Math.sin(this.t * 0.21); pitch += 0.006 * Math.sin(this.t * 0.17); }
    const free = this.kind === 'boards' ? (this.w - this.covered.left) / Math.max(1, this.h) : cam.aspect, far = Math.max(1, 0.47 / (Math.tan(this.fov / 2) * Math.min(1, free)));
    const b = ss(this.boards), o = ss(this.over), dn = this.denU(); if (dn > 0) { x *= 1 - dn; y += (START.y - y) * dn; z += (START.z - z) * dn; pitch += ((this.w > this.h * 0.8 ? START.lowWide : START.low) - Math.atan(this.startTan()) + (this.reduced ? 0 : 0.004 * Math.sin(this.t * 0.17)) - pitch) * dn; }
    if (b > 0) { x *= 1 - b; yaw *= 1 - b; y += (0.68 * Math.max(1, far * 0.9) - y) * b; z += (0.46 - z) * b; pitch += (Math.atan2(y, z - 0.02) - pitch) * b; }
    if (o > 0) { x *= 1 - o; yaw *= 1 - o; y += (this.high - y) * o; z += (0.05 - z) * o; pitch += (Math.atan2(y, z) - pitch) * o; }
    const w = ss(this.wide); let roll = 0;
    if (w > 0) { // a slow look from side to side; further back or aside than this the rooms show their edges
      const t = this.reduced ? 0 : this.t, px = 0.22 * Math.sin(t * 0.17), py = 0.9, pz = 1.55; x += (px - x) * w; y += (py - y) * w; z += (pz - z) * w; yaw += (0.16 * Math.sin(t * 0.23) - yaw) * w; pitch += (0.2 - pitch) * w;
    }
    const bk = ss(this.back) * (1 - this.close) * (1 - o); if (bk > 0) {
      const tall = Math.min(1, Math.max(0, (1.5 - cam.aspect) / 0.8)); const side = 1 - tall; x += (x * 0.5 + 0.06 * side - x) * bk; y += (0.64 + (0.75 - 0.64) * tall - y) * bk; z += (1.10 + (0.94 - 1.10) * tall - z) * bk; yaw += (yaw * 0.5 + 0.07 * side - yaw) * bk; pitch += (0.33 + (0.36 - 0.33) * tall - pitch) * bk; // an upright phone looks straight on, from the player's own chair, and from higher up, so that the table and not the floor fills the foot of the picture
    }
    if (this.close > 0) {
      const c = this.close, dx = this.lookNow.x - x, dz = z - this.lookNow.z; yaw += (Math.atan2(dx, dz) - yaw) * c; pitch += (Math.atan2(y, Math.hypot(dx, dz)) - pitch) * c;
    }
    if (this.pet > 0) { const p = ss(this.pet), t = this.petAt, sx = Math.sign(t.x); x += (sx * (0.36 + this.petOut) - x) * p; y += (0.55 - y) * p; z += (0.60 - z) * p; const dx = t.x - x, dz = z - t.z; yaw += (Math.atan2(dx, dz) - yaw) * p; pitch += (Math.atan2(y - t.y, Math.hypot(dx, dz)) - pitch) * p; }
    cam.position.set(x * s, y, z * s);
    cam.rotation.set(-pitch, (this.seat === 0 ? 0 : Math.PI) - yaw, roll, 'YXZ');
    cam.updateMatrixWorld();
  }
  /** Where the eyes will be once they are on the dog: the filmed dog hangs there from the start, so it does not swim while they turn. */
  petPose(out: THREE.Matrix4): THREE.Matrix4 {
    const s = this.seat === 0 ? 1 : -1, t = this.petAt, x = Math.sign(t.x) * (0.36 + this.petOut), y = 0.55, z = 0.60, dx = t.x - x, dz = z - t.z; EU.set(-Math.atan2(y - t.y, Math.hypot(dx, dz)), (this.seat === 0 ? 0 : Math.PI) - Math.atan2(dx, dz), 0, 'YXZ');
    return out.makeRotationFromEuler(EU).setPosition(x * s, y, z * s);
  }
  /** How far from the middle of the screen (0..1) the end of the shooting line lies while nobody leans. */
  lineEnd(pose: Pose, look: { x: number; z: number }): number {
    const p = headTransform(pose), a = Math.SQRT1_2 * BOARD.outerLineR, pitch = Math.atan2(p.y, p.z - look.z), z = p.z - a, depth = z * Math.cos(pitch) + p.y * Math.sin(pitch);
    return a / (depth * Math.tan(this.fov / 2) * (1 - this.zoom) * (this.w / this.h));
  }
  get scripted() { return this.over > 0 || this.boards > 0 || this.wide > 0 || this.den > 0 || this.pet > 0; }
  /** The room is being shown off, so the player's own arm stays out of it. */
  get apart() { return (this.wide > 0.01 || this.den > 0.01 || this.back > 0.12) && this.pet < 0.35; }

  /** Screen position (CSS pixels) of a board point. */
  project(x: number, y: number, z: number) { const v = new THREE.Vector3(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h }; }
  /** Like hit, but above the horizon it is a point very far off in that direction, so pointing works everywhere on the screen. */
  aimAt(px: number, py: number, y = 0): { x: number; z: number } {
    const g = this.hit(px, py, y), c = this.cam.position; if (g && Math.hypot(g.x - c.x, g.z - c.z) < 40) return g;
    const v = new THREE.Vector3((px / this.w) * 2 - 1, 1 - (py / this.h) * 2, 0.5).unproject(this.cam).sub(c), k = 40 / Math.max(1e-6, Math.hypot(v.x, v.z)); return { x: c.x + v.x * k, z: c.z + v.z * k };
  }
  /** Board point under a screen position, or null above the horizon. */
  hit(px: number, py: number, y = 0): { x: number; z: number } | null {
    const v = new THREE.Vector3((px / this.w) * 2 - 1, 1 - (py / this.h) * 2, 0.5).unproject(this.cam).sub(this.cam.position); if (v.y > -1e-4) return null;
    const t = (y - this.cam.position.y) / v.y; return { x: this.cam.position.x + v.x * t, z: this.cam.position.z + v.z * t };
  }
}
