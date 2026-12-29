/** Turns the simulation's trajectory into disc poses. Every movement is the simulation's own: slide, spin, tipping, the drop into the hole, the fall into the ditch. */
import { BOARD, DISC, type SimEvent, type SimResult, type Trajectory } from './core.ts';

/** A disc that has dropped into the hole rattles a hair before it lies flat: seconds, and the slope it starts with. The simulation stops at the last blow that matters to the game. */
export const RATTLE = { time: 0.34, slope: 0.06 } as const;
/** From the middle of the underside to where it begins to round. */
const FLAT = DISC.r - 0.0022;

/** y = height of the centre of the underside. sx, sz = its slopes, as in Trajectory.lift. */
export interface DiscPose { x: number; y: number; z: number; spin: number; sx: number; sz: number }

/**
 * One disc's path with the moment of every impact put back in. The simulation hands over 60 pictures a second, and at full speed a disc
 * moves two diameters between two of them: drawn straight from picture to picture it would turn before it touched. The events carry the exact
 * times, so each impact becomes a corner of its own: the path in is carried forward to it, the path out is carried back.
 */
export class Track {
  private t: number[] = []; private p: number[] = []; private corner: boolean[] = [];
  constructor(tr: Trajectory, id: number, events: SimEvent[]) {
    const k = tr.discs[id] ?? [], n = Math.floor(k.length / 3), dt = 1 / tr.fps; let e = 0;
    const hits = events.filter((q) => (q.a === id || (q.kind === 'disc' && q.b === id)) && (q.kind === 'disc' || q.kind === 'peg' || q.kind === 'rail')).sort((x, y) => x.t - y.t), ev = hits.map((q) => q.t);
    const at = (i: number, c: number) => k[i * 3 + c]!;
    const busy = (i: number) => ev.some((q) => q > i * dt + 1e-6 && q < (i + 1) * dt - 1e-6); // interval i..i+1
    for (let i = 0; i < n; i++) {
      let inside: number[] = []; while (e < ev.length && ev[e]! <= i * dt + 1e-6) e++;
      const hit = ev.some((q) => Math.abs(q - i * dt) <= 1e-6);
      this.t.push(i * dt); this.p.push(at(i, 0), at(i, 1), at(i, 2)); this.corner.push(hit);
      while (e < ev.length && ev[e]! < (i + 1) * dt - 1e-6) inside.push(ev[e++]!);
      if (!inside.length || i + 1 >= n) continue;
      inside = inside.filter((q, j) => j === 0 || q - inside[j - 1]! > 5e-4);
      const t0 = i * dt, pt = (q: number): number[] => {
        const s = q - t0, r = dt - s, first = q === inside[0], last = q === inside[inside.length - 1];
        const fwd = first && i > 0 && !busy(i - 1) ? [0, 1, 2].map((c) => at(i, c) + (at(i, c) - at(i - 1, c)) * (s / dt)) : null;
        const back = last && i + 2 < n && !busy(i + 1) ? [0, 1, 2].map((c) => at(i + 1, c) - (at(i + 2, c) - at(i + 1, c)) * (r / dt)) : null;
        // Spin and speed both change at the corner; where both sides are known they agree on the place, and the nearer one is the better witness.
        const w = s / dt, g = fwd && back ? [0, 1, 2].map((c) => fwd[c]! * (1 - w) + back[c]! * w) : fwd ?? back ?? [0, 1, 2].map((c) => at(i, c) + (at(i + 1, c) - at(i, c)) * w);
        // At an impact the disc's rim is on the recorded point of contact, so its centre is exactly one radius from it.
        const h = hits.find((m) => m.t === q)!, ex = g[0]! - h.x, ez = g[1]! - h.z, l = Math.hypot(ex, ez);
        if (h.kind !== 'rail' && l > DISC.r * 0.2) { g[0] = h.x + (ex / l) * DISC.r; g[1] = h.z + (ez / l) * DISC.r; }
        return g;
      };
      for (const q of inside) { const v = pt(q); this.t.push(q); this.p.push(v[0]!, v[1]!, v[2]!); this.corner.push(true); }
    }
  }
  get end() { return this.t[this.t.length - 1] ?? 0; }
  at(t: number, o: { x: number; z: number; spin: number }): boolean {
    const T = this.t, P = this.p, n = T.length; if (!n) return false;
    let a = 0, b = n - 1; if (t <= T[0]!) b = 0; else if (t >= T[b]!) a = b; else while (b - a > 1) { const m = (a + b) >> 1; if (T[m]! <= t) a = m; else b = m; }
    if (a === b || b === 0) { const q = b === 0 ? 0 : a; o.x = P[q * 3]!; o.z = P[q * 3 + 1]!; o.spin = P[q * 3 + 2]!; return true; }
    const h = T[b]! - T[a]!, u = (t - T[a]!) / h;
    // Between corners the true motion is a slowing glide: a cubic through the neighbours follows it to a few hundredths of a millimetre.
    const slope = (i: number, side: -1 | 1, c: number) => { const f = i + side; if (this.corner[i] || f < 0 || f >= n) return (P[b * 3 + c]! - P[a * 3 + c]!) / h; return (P[Math.max(i, f) * 3 + c]! - P[Math.min(i, f) * 3 + c]!) / (T[Math.max(i, f)]! - T[Math.min(i, f)]!) * 0.5 + (P[b * 3 + c]! - P[a * 3 + c]!) / h * 0.5; };
    const u2 = u * u, u3 = u2 * u, v = [0, 0, 0];
    for (let c = 0; c < 3; c++) v[c] = P[a * 3 + c]! * (2 * u3 - 3 * u2 + 1) + P[b * 3 + c]! * (3 * u2 - 2 * u3) + h * (slope(a, -1, c) * (u3 - 2 * u2 + u) + slope(b, 1, c) * (u3 - u2));
    o.x = v[0]!; o.z = v[1]!; o.spin = v[2]!; return true;
  }
}

export class Playback {
  readonly length: number;
  private tracks = new Map<number, Track>(); private rattles = new Map<number, { t: number; turn: number; k: number }>();
  /** still: no rattle, for those who want little motion. */
  constructor(readonly sim: SimResult, ids: number[], still = false) {
    const tr = sim.trajectory;
    for (const id of ids) if (tr.discs[id]) this.tracks.set(id, new Track(tr, id, sim.events));
    if (!still) for (const id of sim.sunk) { // the last time it came down on the floor; it rolls on round its rim from the side it landed on
      const e = sim.events.filter((q) => q.kind === 'hole' && q.a === id).pop(), l = tr.lift?.[id]; if (!e) continue;
      const i = l ? Math.min(Math.round(e.t * tr.fps), Math.floor(l.length / 3) - 1) * 3 : 0; this.rattles.set(id, { t: e.t, turn: l ? Math.atan2(l[i + 2]!, l[i + 1]!) : 0, k: RATTLE.slope * Math.min(1, Math.max(0.45, e.speed / 0.45)) });
    }
    this.length = Math.max(sim.duration + 0.1, (tr.frames - 1) / tr.fps + 0.1, ...[...this.rattles.values()].map((r) => r.t + RATTLE.time));
  }
  pose(id: number, t: number, o: DiscPose): boolean {
    if (!this.tracks.get(id)?.at(t, o)) return false;
    const l = this.sim.trajectory.lift?.[id]; o.y = o.sx = o.sz = 0;
    if (l && l.length >= 3) {
      const n = Math.floor(l.length / 3), f = Math.min(Math.max(t * this.sim.trajectory.fps, 0), n - 1), i = Math.floor(f), j = Math.min(i + 1, n - 1), u = f - i, at = (c: number) => l[i * 3 + c]! + (l[j * 3 + c]! - l[i * 3 + c]!) * u;
      o.y = at(0); o.sx = at(1); o.sz = at(2);
    }
    const r = this.rattles.get(id), q = r ? t - r.t : -1;
    if (r && q > 0 && q < RATTLE.time) { // quicker and quicker, lower and lower, like a coin; whatever the slope, the rim never goes through the floor
      const a = r.k * Math.min(1, q / 0.04) * (1 - q / RATTLE.time) ** 2, w = r.turn + 2 * Math.PI * (8 * q + 14 * q * q); o.sx += Math.cos(w) * a; o.sz += Math.sin(w) * a; o.y = Math.max(o.y, -BOARD.holeDepth + Math.hypot(o.sx, o.sz) * FLAT);
    }
    return true;
  }
}
/** True once a disc has left the playing surface for the ditch. */
export const inDitch = (x: number, z: number) => Math.hypot(x, z) > BOARD.surfaceR;
