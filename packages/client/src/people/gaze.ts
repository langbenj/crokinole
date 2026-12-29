/**
 * Eyes that follow discs as eyes do: they rest on something, keep up with it while it is slow, and jump after it when it gets away. Never a glide across the
 * board. First the disc that was shot, then whichever matters most: the fast one, the one creeping at the hole, the one on its way off the board.
 */
import * as THREE from 'three';
import { BOARD } from '@crok/shared';

/** One disc as he sees it, in his own frame. */
export interface Seen { id: number; x: number; y: number; z: number }
/** Seconds: how long he needs to notice, how long the eyes stay at least, how long they stay on the last disc when all is still. Radians and radians per second. */
const EYE = { notice: 0.13, dwell: 0.24, linger: 0.7, off: 0.055, soft: 0.025, keep: 0.6 } as const;

export class Gaze {
  /** Something moves, or did a moment ago. */
  on = false; /** Where the eyes are, his own frame. */ readonly at = new THREE.Vector3(); /** The disc he looks at. */ focus = -1; /** Jumps so far, for tests. */ jumps = 0;
  private was = new Map<number, { x: number; z: number; v: number }>(); private still = 9; private wait = 0; private since = 0; private want = -1; private wantFor = 0; private goal = new THREE.Vector3(); private last = new THREE.Vector3();
  constructor(private readonly rand: () => number) {}

  step(dt: number, seen: readonly Seen[], eye: THREE.Vector3): void {
    if (!(dt > 0)) return; let best = -1, top = 0, mine = 0;
    for (const s of seen) {
      const w = this.was.get(s.id); if (!w) { this.was.set(s.id, { x: s.x, z: s.z, v: 0 }); continue; }
      const step = Math.hypot(s.x - w.x, s.z - w.z), v = step > 0.35 ? 0 /* laid out anew, not slid */ : step / dt, r = Math.hypot(s.x, s.z), out = r > Math.hypot(w.x, w.z); w.x = s.x; w.z = s.z; w.v += (v - w.v) * Math.min(1, dt * 25); if (w.v < 0.02 || r > BOARD.surfaceR + 0.06) continue;
      const score = Math.min(1.5, w.v) + (out ? (r > 0.25 ? 0.4 : 0) : 1.1 * Math.exp(-((r / 0.09) ** 2))); if (s.id === this.focus) mine = score; if (score > top) { top = score; best = s.id; }
    }
    if (this.was.size > seen.length + 8) { const ids = new Set(seen.map((s) => s.id)); for (const id of this.was.keys()) if (!ids.has(id)) this.was.delete(id); }
    this.still = top > 0 ? 0 : this.still + dt; this.since += dt; this.wait -= dt; const on = this.still < EYE.linger;
    if (on && !this.on) { this.focus = -1; this.wait = EYE.notice; this.at.copy(this.last); } this.on = on; if (!on) return;
    // another disc has to be clearly more worth it, and for a moment, before he changes over
    if (best >= 0 && best !== this.focus && (this.focus < 0 || top > mine * 1.35 + 0.08)) { if (best !== this.want) { this.want = best; this.wantFor = 0; } this.wantFor += dt; if (this.focus < 0 || (this.wantFor > EYE.notice && this.since > EYE.dwell)) { this.focus = best; this.since = 0; } } else this.want = -1;
    const f = seen.find((s) => s.id === this.focus); if (f && Math.hypot(f.x, f.z) < BOARD.surfaceR + 0.08) this.goal.set(f.x, f.y, f.z); // off the board or lifted off it: the eyes stay where it was last seen
    const far = Math.max(0.2, this.goal.distanceTo(eye)), gap = this.at.distanceTo(this.goal), err = gap / far;
    if ((err > EYE.off && this.wait <= 0) || (err > EYE.soft && this.wait < -0.35)) { this.at.lerp(this.goal, 0.9 + 0.08 * this.rand()); this.wait = 0.15 + 0.13 * this.rand(); this.jumps++; } // a jump falls a little short, as they do
    else if (gap > 1e-5) this.at.lerp(this.goal, Math.min(1, (EYE.keep * far * dt) / gap) * (err > EYE.off ? 0.35 : 1));
    this.last.copy(this.at);
  }
  /** Where the eyes were while nothing moved, so that following starts from there. */
  rest(p: THREE.Vector3): void { this.last.copy(p); }
}
