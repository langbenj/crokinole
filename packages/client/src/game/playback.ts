/**
 * Turns the simulation's trajectory into disc poses. The path on the surface is always the simulation's own;
 * only what the 2D simulation cannot know is added here: tipping into the hole, going over the edge, lying in the ditch.
 */
import { BOARD, DISC, type SimResult, type Trajectory } from './core.ts';

export interface DiscPose { x: number; y: number; z: number; spin: number; /** Tilt about a horizontal axis. */ tilt: number; axisX: number; axisZ: number; gone: boolean }
const G = 9.81;

/** Position at time t with Catmull-Rom between frames, straight lines across an impact so nothing overshoots into another disc. */
export function sampleTrack(tr: Trajectory, id: number, t: number, out: { x: number; z: number; spin: number }): boolean {
  const k = tr.discs[id]; if (!k || k.length < 3) return false;
  const n = Math.floor(k.length / 3), f = Math.min(Math.max(t * tr.fps, 0), n - 1), i = Math.min(Math.floor(f), n - 1), j = Math.min(i + 1, n - 1), u = f - i;
  const at = (q: number, c: number) => k[Math.min(Math.max(q, 0), n - 1) * 3 + c]!;
  const x1 = at(i, 0), z1 = at(i, 1), x2 = at(j, 0), z2 = at(j, 1);
  const ax = x1 - at(i - 1, 0), az = z1 - at(i - 1, 1), bx = x2 - x1, bz = z2 - z1, cx = at(j + 1, 0) - x2, cz = at(j + 1, 1) - z2;
  const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), lc = Math.hypot(cx, cz);
  const smooth = i > 0 && j < n - 1 && la > 1e-6 && lb > 1e-6 && lc > 1e-6 && (ax * bx + az * bz) > 0.985 * la * lb && (bx * cx + bz * cz) > 0.985 * lb * lc && Math.abs(la - lb) < 0.3 * lb && Math.abs(lc - lb) < 0.3 * lb;
  if (smooth) {
    const u2 = u * u, u3 = u2 * u, h1 = u3 - 2 * u2 + u, h2 = u3 - u2, h01 = -2 * u3 + 3 * u2;
    out.x = x1 + bx * h01 + (ax + bx) / 2 * h1 + (bx + cx) / 2 * h2; out.z = z1 + bz * h01 + (az + bz) / 2 * h1 + (bz + cz) / 2 * h2;
  } else { out.x = x1 + bx * u; out.z = z1 + bz * u; }
  out.spin = at(i, 2) + (at(j, 2) - at(i, 2)) * u;
  return true;
}

interface Exit { kind: 'hole' | 'ditch'; t: number; x: number; z: number; vx: number; vz: number; spin: number; vs: number; restR: number; ang: number }

/** Outer wall and floor of the ditch as the disc sees them. */
const DITCH_IN = BOARD.surfaceR, DITCH_OUT = BOARD.surfaceR + BOARD.ditchWidth;
const FLOOR = -BOARD.ditchDepth + DISC.h / 2, TOP = DISC.h / 2;

export class Playback {
  readonly length: number;
  private exits = new Map<number, Exit>();
  private tmp = { x: 0, z: 0, spin: 0 };

  constructor(readonly sim: SimResult, ids: number[]) {
    const tr = sim.trajectory; let end = Math.max(sim.duration, (tr.frames - 1) / tr.fps);
    for (const id of ids) {
      const k = tr.discs[id]; if (!k) continue; const n = Math.floor(k.length / 3);
      const holeEv = sim.sunk.includes(id) ? sim.events.filter((e) => e.kind === 'hole' && e.a === id).pop() : undefined;
      if (sim.sunk.includes(id)) {
        let i = holeEv ? Math.round(holeEv.t * tr.fps) : n - 1; i = Math.min(Math.max(i, 1), n - 1);
        this.exits.set(id, this.exit('hole', k, i, tr.fps)); end = Math.max(end, i / tr.fps + 0.45);
      } else {
        for (let i = 1; i < n; i++) if (Math.hypot(k[i * 3]!, k[i * 3 + 1]!) > DITCH_IN) { this.exits.set(id, this.exit('ditch', k, i, tr.fps)); end = Math.max(end, i / tr.fps + 0.7); break; }
      }
    }
    this.length = end + 0.12;
  }
  private exit(kind: Exit['kind'], k: number[], i: number, fps: number): Exit {
    const x = k[i * 3]!, z = k[i * 3 + 1]!, j = Math.max(0, i - 2), w = fps / Math.max(1, i - j);
    const vx = (x - k[j * 3]!) * w, vz = (z - k[j * 3 + 1]!) * w;
    return { kind, t: i / fps, x, z, vx, vz, spin: k[i * 3 + 2]!, vs: (k[i * 3 + 2]! - k[j * 3 + 2]!) * w, restR: 0, ang: Math.atan2(x, z) };
  }

  pose(id: number, t: number, o: DiscPose): boolean {
    const e = this.exits.get(id);
    o.gone = false; o.tilt = 0; o.axisX = 1; o.axisZ = 0; o.y = TOP;
    if (!e || t <= e.t) { if (!sampleTrack(this.sim.trajectory, id, t, this.tmp)) return false; o.x = this.tmp.x; o.z = this.tmp.z; o.spin = this.tmp.spin; return true; }
    const s = t - e.t; o.spin = e.spin + e.vs * 0.12 * (1 - Math.exp(-s / 0.12));
    if (e.kind === 'hole') this.hole(e, s, o); else this.ditch(e, s, o);
    return true;
  }

  /** Leading edge drops, the disc knocks the far wall of the hole, rocks, and sits flat 20-deep. */
  private hole(e: Exit, s: number, o: DiscPose) {
    const v = Math.hypot(e.vx, e.vz), dx = v > 1e-4 ? e.vx / v : -Math.sin(e.ang), dz = v > 1e-4 ? e.vz / v : -Math.cos(e.ang);
    const slack = BOARD.holeR - DISC.r, tau = 0.03;
    // Slides on to the far wall, then settles back towards the middle.
    const run = Math.min(v * s, slack * 0.9 + 0.001), settle = 1 - Math.exp(-Math.max(0, s - 0.05) / 0.05);
    const k = Math.exp(-s / tau), cx = dx * run * (1 - 0.5 * settle), cz = dz * run * (1 - 0.5 * settle);
    o.x = e.x * k + cx * (1 - k); o.z = e.z * k + cz * (1 - k);
    const depth = BOARD.holeDepth, fall = Math.min(1, (0.5 * G * s * s) / depth), tl = Math.sqrt((2 * depth) / G);
    const after = Math.max(0, s - tl);
    const hop = after > 0 ? 0.0011 * Math.exp(-after / 0.05) * Math.abs(Math.sin(after * 46)) : 0;
    o.y = TOP - depth * fall + hop;
    // Nose-down while falling, then a quick rock that dies out.
    const nose = 0.2 * Math.sin(Math.min(1, s / tl) * Math.PI);
    o.tilt = nose + (after > 0 ? 0.075 * Math.exp(-after / 0.07) * Math.sin(after * 58) : 0);
    o.axisX = dz; o.axisZ = -dx;
  }

  /** Over the edge: tips about the rim, falls, meets the rail, slides a little and lies flat. */
  private ditch(e: Exit, s: number, o: DiscPose) {
    const r0 = Math.hypot(e.x, e.z), ux = e.x / r0, uz = e.z / r0, vr = Math.max(0.12, e.vx * ux + e.vz * uz), vt = e.vx * uz - e.vz * ux;
    const maxR = DITCH_OUT - DISC.r - 0.001, minR = DITCH_IN + DISC.r + 0.001;
    // Radius: out at speed, one soft bounce off the rail, friction stops it.
    let r = r0, v = vr; const dt = 1 / 480;
    for (let q = 0; q < s; q += dt) { r += v * dt; if (r > maxR) { r = maxR; v = -v * 0.28; } if (v < 0 && r < minR) { r = minR; v = 0; } v -= Math.sign(v) * Math.min(Math.abs(v), 3.4 * dt); if (v === 0 && r < minR) r += (minR - r) * 18 * dt; }
    const clear = Math.max(0, s - 0.25 * DISC.r / vr), tl = Math.sqrt((2 * BOARD.ditchDepth) / G);
    const y = TOP - 0.5 * G * clear * clear, land = clear > tl ? clear - tl : -1;
    o.y = Math.max(FLOOR, y); if (land > 0) o.y += 0.0022 * Math.exp(-land / 0.06) * Math.abs(Math.sin(land * 34));
    const swing = (vt / r0) * 0.16 * (1 - Math.exp(-s / 0.16)), a = Math.atan2(ux, uz) + swing;
    o.x = Math.sin(a) * r; o.z = Math.cos(a) * r;
    const tip = 0.42 * Math.sin(Math.min(1, clear / tl) * Math.PI * 0.62), rock = land > 0 ? Math.exp(-land / 0.07) : 1;
    o.tilt = land > 0 ? 0.39 * rock * Math.cos(land * 40) : tip;
    o.axisX = Math.cos(a); o.axisZ = -Math.sin(a);
  }
}
