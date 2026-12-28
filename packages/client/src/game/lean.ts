/** The seated head. Everything the player can do to the camera goes through here, and clampPose has the last word. */
import { clampPose, seatEffort, type Pose } from './core.ts';

export const UPRIGHT: Pose = { side: 0, forward: 0, rise: 0, yaw: 0 };
type Axis = keyof Pose;
const AXES: Axis[] = ['side', 'forward', 'rise', 'yaw'];
const TWO_WAY = { side: true, forward: false, rise: false, yaw: true } as const;

/** One to one at first, then heavier and heavier: x is how far the player has pushed, the result how far the body goes. */
const FREE = 0.55, SPAN = 1.7;
export function stretch(x: number): number {
  const s = Math.sign(x), a = Math.min(Math.abs(x), SPAN);
  if (a <= FREE) return s * a;
  const u = (a - FREE) / (SPAN - FREE); // slope 1 at the join would need this: ease-out whose start slope is matched below
  const p = (SPAN - FREE) / (1 - FREE);
  return s * (FREE + (1 - FREE) * (1 - Math.pow(1 - u, p)));
}
export function unstretch(y: number): number {
  const s = Math.sign(y), a = Math.min(Math.abs(y), 1);
  if (a <= FREE) return s * a;
  const p = (SPAN - FREE) / (1 - FREE);
  return s * (FREE + (SPAN - FREE) * (1 - Math.pow(1 - (a - FREE) / (1 - FREE), 1 / p)));
}

export class Lean {
  /** What is drawn. */
  pose: Pose = { ...UPRIGHT };
  private push: Pose = { ...UPRIGHT };
  private vel: Pose = { ...UPRIGHT };
  private held = false;

  /** Add to the lean, in pose units. */
  add(d: Partial<Pose>): void {
    for (const k of AXES) {
      const v = d[k]; if (v === undefined || !Number.isFinite(v)) continue;
      const lo = TWO_WAY[k] ? -SPAN : 0;
      this.push[k] = Math.min(SPAN, Math.max(lo, this.push[k] + v));
    }
  }
  hold(on: boolean): void {
    if (this.held && !on) { // let go: no dead travel left in the arm, and a body at its limit eases back a touch
      const t = this.target();
      const ease = 1 - 0.07 * Math.max(0, seatEffort(t) - 0.85) / 0.15;
      for (const k of AXES) this.push[k] = unstretch(t[k] * ease);
    }
    this.held = on;
  }
  recentre(): void { this.push = { ...UPRIGHT }; }
  set(p: Pose): void { const c = clampPose(p); for (const k of AXES) this.push[k] = unstretch(c[k]); }
  target(): Pose {
    const p = this.push;
    return clampPose({ side: stretch(p.side), forward: stretch(p.forward), rise: stretch(p.rise), yaw: stretch(p.yaw) });
  }
  effort(): number { return seatEffort(this.pose); }

  /** Critically damped, exact for any time step. */
  update(dt: number): Pose {
    if (!(dt > 0)) return this.pose;
    const t = this.target(), w = this.held ? 26 : 13, next = { ...this.pose };
    const e = Math.exp(-w * dt);
    for (const k of AXES) {
      const x = this.pose[k] - t[k], v = this.vel[k], c = v + w * x;
      next[k] = t[k] + (x + c * dt) * e; this.vel[k] = (v - w * c * dt) * e;
      if (!Number.isFinite(next[k]) || !Number.isFinite(this.vel[k])) { next[k] = 0; this.vel[k] = 0; }
    }
    this.pose = clampPose(next);
    return this.pose;
  }
}
