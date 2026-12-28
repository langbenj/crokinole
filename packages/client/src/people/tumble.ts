/** Off the chair and back on: where hips, trunk, feet and hands are at every moment of it. Seat-0 frame, written for a fall to his right (+x); the other side is the mirror image. */
import type * as THREE from 'three';
import { SHAPES } from './arm.ts';
import type { Rest } from './opponent.ts';
import { clamp, FLOOR, smooth, TABLE_TOP } from './motion.ts';

/** Seconds: slips off, hits the floor, first hand on the table, eyes over the edge, starts to haul himself up, back on the seat, done. */
export const FALL = { go: 0.5, hit: 1, slap: 1.62, peek: 2.05, haul: 2.75, sit: 3.7, end: 4.3 } as const;
/** time | hips x, y, z | roll to the side | hinge forward | curl | how much the head minds where he looks */
const BODY: number[][] = [
  [0, 0.02, -0.225, 0.85, 0.36, 0.12, 0.3, 0.6], [0.2, 0.045, -0.222, 0.85, 0.52, 0.16, 0.3, 0.5], [0.36, 0.03, -0.225, 0.85, 0.4, 0.1, 0.25, 0.4], [0.5, 0.07, -0.222, 0.85, 0.6, 0.15, 0.3, 0.2],
  [0.75, 0.27, -0.32, 0.88, 0.95, 0.25, 0.45, 0], [1, 0.46, -0.625, 0.92, 1.2, 0.3, 0.5, 0], [1.11, 0.475, -0.585, 0.92, 1.12, 0.22, 0.3, 0], [1.26, 0.475, -0.625, 0.92, 1.24, 0.2, 0.35, 0], [1.5, 0.475, -0.625, 0.92, 1.2, 0.22, 0.4, 0.1],
  [2.05, 0.43, -0.585, 0.9, 0.16, 0.14, 0.3, 1], [2.4, 0.42, -0.55, 0.92, 0.1, 0.16, 0.25, 1], [2.75, 0.42, -0.555, 0.94, 0.12, 0.2, 0.3, 1], [3.2, 0.36, -0.235, 0.9, 0.1, 0.36, 0.25, 0.9], [3.45, 0.17, -0.185, 0.9, -0.12, 0.34, 0.3, 0.9], [3.7, 0.01, -0.255, 0.86, -0.04, 0.26, 0.35, 1], [4.3, 0, -0.25, 0.87, 0, 0.2, 0.35, 1],
];
/** time | near foot x, y, z | far foot x, y, z (the far leg swings up as he goes over) */
const G = FLOOR + 0.085, FEET: number[][] = [
  [0, 0.19, G, 0.45, -0.17, G, 0.4], [0.5, 0.22, G, 0.45, -0.12, G + 0.1, 0.42], [0.8, 0.3, G + 0.04, 0.42, 0, -0.42, 0.5], [1, 0.36, G + 0.02, 0.42, 0.14, -0.33, 0.46], [1.25, 0.38, G, 0.42, 0.2, -0.5, 0.42], [1.5, 0.38, G, 0.44, 0.24, G + 0.02, 0.44], [2.05, 0.44, G, 0.46, 0.27, G, 0.47], [2.8, 0.44, G, 0.52, 0.24, G, 0.5],
  [3.2, 0.38, G, 0.5, 0.08, G + 0.03, 0.46], [3.5, 0.28, G + 0.05, 0.47, -0.12, G, 0.41], [3.8, 0.19, G, 0.45, -0.17, G, 0.4], [4.3, 0.19, G, 0.45, -0.17, G, 0.4],
];
/** Smooth curve through the rows that never overshoots them. */
function curve(rows: number[][], t: number): number[] {
  let i = 0; while (i < rows.length - 2 && t > rows[i + 1]![0]!) i++; const a = rows[i]!, b = rows[i + 1]!, h = b[0]! - a[0]!, u = clamp((t - a[0]!) / h), w = rows[i - 1], z = rows[i + 2];
  return a.map((p, k) => { if (!k) return t; const q = b[k]!, d = (q - p) / h, side = (r: number[] | undefined, at: number[]) => { if (!r) return 0; const e = (r[k]! - at[k]!) / (r[0]! - at[0]!); return e * d <= 0 ? 0 : (2 * e * d) / (e + d); }, m0 = side(w, a), m1 = side(z, b), u2 = u * u, u3 = u2 * u; return p * (2 * u3 - 3 * u2 + 1) + m0 * h * (u3 - 2 * u2 + u) + q * (3 * u2 - 2 * u3) + m1 * h * (u3 - u2); });
}
type P3 = [number, number, number];
export interface Fallen { x: number; y: number; z: number; roll: number; pitch: number; curl: number; look: number; feet: { l: P3; r: P3 } }
export function bodyAt(t: number, s: number): Fallen {
  const b = curve(BODY, t), f = curve(FEET, t), near: P3 = [f[1]! * s, f[2]!, f[3]!], far: P3 = [f[4]! * s, f[5]!, f[6]!];
  return { x: b[1]! * s, y: b[2]!, z: b[3]!, roll: b[4]! * s, pitch: b[5]!, curl: b[6]!, look: clamp(b[7]!), feet: s > 0 ? { r: near, l: far } : { l: near, r: far } };
}
/** 0 while the seated body rules, 1 while the fall does. */
export const falling = (t: number) => Math.min(smooth(t / 0.16), smooth((FALL.end - t) / 0.5));

const mk = (pos: P3, fwd: P3, back: P3, lay: number, elbow: P3, shape = SHAPES.released, turn = 0.1): Rest => ({ pos, turn, fwd, back, lay, head: 0, shape, elbow });
/** The hand's place, given his shoulder, or null when it may rest again. Outward is + for either hand. */
export function handAt(t: number, s: number, side: 'l' | 'r', S: THREE.Vector3): Rest | null {
  const m = side === 'r' ? 1 : -1, near = m === s, X = S.x * m, off = (x: number, y: number, z: number, fwd: P3, back: P3, elbow: P3, shape = SHAPES.released) => mk([X + x, S.y + y, S.z + z], fwd, back, 0, elbow, shape);
  // round and round with both arms, half a turn apart
  if (t < FALL.go) { const a = t * 15 + (near ? 0 : Math.PI); return off(0.3 + 0.08 * Math.cos(a), 0.1 + 0.17 * Math.sin(a), -0.2, [0.55, 0.45, -0.7], [0.1, 0.6, 0.6], [0.9, -0.4, 0.2], SHAPES.flat); }
  if (t < FALL.hit) return near ? off(0.36, -0.12, -0.16, [0.8, -0.25, -0.45], [0.2, 0.75, -0.55], [0.6, 0.1, 0.6], SHAPES.flat) : off(0.02, 0.4, -0.28, [0.1, 0.9, -0.4], [-0.1, 0.4, 0.9], [0.9, 0.1, 0.1], SHAPES.flat); // one goes down for the floor, the other up for anything at all
  if (t < (near ? 1.5 : 1.3)) return near ? off(0.26, -0.02, -0.24, [0.6, 0, -0.8], [0.4, 0.6, -0.5], [0.5, -0.5, 0.5]) : off(-0.05, -0.06, -0.22, [0.1, -0.2, -0.95], [0.1, 0.95, -0.2], [0.9, 0.2, 0.2]);
  // a hand comes up over the edge and slaps down, then the other; between them he pulls himself up
  const slap = near ? FALL.slap + 0.3 : FALL.slap, x = near ? 0.48 : -0.2;
  if (t < slap) return mk([near ? 0.64 : x, TABLE_TOP + (near ? 0.1 : 0.16), 0.66], [0, 0.35, -0.93], [0, 0.93, 0.35], 0, [0.9, -0.3, 0.5], SHAPES.flat);
  if (t < 3.3) return mk([x, TABLE_TOP + 0.03, 0.52], [0, -0.1, -1], [0, 1, 0], 1, [0.85, -0.35, 0.3], SHAPES.drape, near ? 0.05 : -0.1);
  return null;
}
