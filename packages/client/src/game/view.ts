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

export type ViewKind = 'match' | 'home' | 'boards';
export interface Head { x: number; y: number; z: number; pitch: number; yaw: number }

export class View {
  readonly cam = new THREE.PerspectiveCamera(50, 1, 0.05, 60);
  private w = 1; private h = 1; private fov = FOV;
  /** 0 = looking up at the table and the opponent, 1 = looking down at the disc. */
  focus = 0; focusTo = 0; private focusV = 0;
  private over = 0; overTo = 0; private boards = 0; kind: ViewKind = 'match';
  private kick = 0; private kickT = 0; private t = 0;
  /** Part of the screen covered by a menu, CSS pixels; the picture moves aside for it. Never used in a match. */
  covered = { left: 0, bottom: 0 }; private offX = 0; private offY = 0;
  reduced = false; seat: Seat = 0;

  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h); const aspect = this.w / this.h;
    this.fov = 2 * Math.atan(Math.max(Math.tan(FOV / 2), HALF_W / aspect));
    this.cam.fov = this.fov / D; this.cam.aspect = aspect; this.cam.updateProjectionMatrix();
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
    const m = this.kind === 'match', k = this.reduced ? 1 : 1 - Math.exp(-dt * 7), wx = m ? 0 : -this.covered.left / 2, wy = m ? 0 : Math.min(this.covered.bottom / 2, this.h * (this.kind === 'boards' ? 0.3 : 0.17));
    this.offX = Math.abs(wx - this.offX) < 0.3 ? wx : this.offX + (wx - this.offX) * k; this.offY = Math.abs(wy - this.offY) < 0.3 ? wy : this.offY + (wy - this.offY) * k;
    if (this.offX || this.offY) this.cam.setViewOffset(this.w, this.h, this.offX, this.offY, this.w, this.h); else if (this.cam.view?.enabled) this.cam.clearViewOffset();
    this.apply(pose);
  }

  apply(pose: Pose) {
    const s = this.seat === 0 ? 1 : -1, h = this.head(pose), cam = this.cam, ss = (v: number) => v * v * v * (v * (v * 6 - 15) + 10);
    this.kickT += 1 / 60; this.kick *= 0.86; if (this.kick < 0.002) this.kick = 0;
    const k = this.kick * 0.0016; // a tenth of a degree: felt in the table, never moves the head itself
    let { x, y, z, pitch, yaw } = h;
    pitch += k * Math.sin(this.kickT * 95);
    if (this.kind === 'home' && !this.reduced) { yaw += 0.012 * Math.sin(this.t * 0.21); pitch += 0.006 * Math.sin(this.t * 0.17); }
    const free = this.kind === 'boards' ? (this.w - this.covered.left) / Math.max(1, this.h) : cam.aspect, far = Math.max(1, 0.47 / (Math.tan(this.fov / 2) * Math.min(1, free)));
    const b = ss(this.boards), o = ss(this.over);
    if (b > 0) { x *= 1 - b; yaw *= 1 - b; y += (0.68 * Math.max(1, far * 0.9) - y) * b; z += (0.46 - z) * b; pitch += (Math.atan2(y, z - 0.02) - pitch) * b; }
    if (o > 0) { x *= 1 - o; yaw *= 1 - o; y += (far * 1.02 - y) * o; z += (0.12 - z) * o; pitch += (Math.atan2(y, z) - pitch) * o; }
    cam.position.set(x * s, y, z * s);
    cam.rotation.set(-pitch, (this.seat === 0 ? 0 : Math.PI) - yaw, 0, 'YXZ');
    cam.updateMatrixWorld();
  }
  get scripted() { return this.over > 0 || this.boards > 0; }

  /** Screen position (CSS pixels) of a board point. */
  project(x: number, y: number, z: number) { const v = new THREE.Vector3(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h }; }
  /** Board point under a screen position, or null above the horizon. */
  hit(px: number, py: number, y = 0): { x: number; z: number } | null {
    const v = new THREE.Vector3((px / this.w) * 2 - 1, 1 - (py / this.h) * 2, 0.5).unproject(this.cam).sub(this.cam.position); if (v.y > -1e-4) return null;
    const t = (y - this.cam.position.y) / v.y; return { x: this.cam.position.x + v.x * t, z: this.cam.position.z + v.z * t };
  }
}
