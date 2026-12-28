/** Poses the hall and cafe share: sitting at a table, walking, standing about. Built on people.ts. */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import type { AmbientCube } from './kit.ts';
import { FLOOR } from './kit.ts';
import { loadActor, type Actor, type ActorPose } from './people.ts';

const HIP = new WeakMap<Actor, number>();
export type V3 = [number, number, number];
export const breathe = (t: number, hz = 0.24, o = 0) => Math.sin((t * hz + o) * Math.PI * 2);
export const lin = (x: number) => Math.max(0, Math.min(1, x));
export const shake = (t: number, f: number, d: number) => (t < 0 ? 0 : Math.sin(t * f) * Math.exp(-t * d));
const sm = (x: number) => { const t = lin(x); return t * t * (3 - 2 * t); };
/** 1 inside [a, b] with soft edges e. */
export const gate = (t: number, a: number, b: number, e = 0.25) => sm((t - a) / e) * (1 - sm((t - b) / e));
/** Slow wandering value in -1..1, different for each seed. */
export const drift = (t: number, seed: number, hz = 0.1) => Math.sin(t * hz * 6.28 + seed) * 0.6 + Math.sin(t * hz * 2.7 * 6.28 + seed * 2.3) * 0.4;

export async function person(ctx: RoomCtx, room: string, name: string, cube: AmbientCube, x: number, z: number, yaw: number, low = false): Promise<Actor> {
  const a = await loadActor(ctx.kit, `../../${room}/${name}${low && ctx.kit.high ? '-low' : ''}`, cube, ctx.env);
  HIP.set(a, a.bones['root']!.position.y - 0.012);
  a.root.position.set(x, FLOOR, z); a.root.rotation.y = yaw; ctx.root.add(a.root); return a;
}
/** Standing pelvis height of this person. */
export const hip = (a: Actor): number => HIP.get(a) ?? 0.93;

/** A room point in the actor's own metres. */
export function own(a: Actor, x: number, y: number, z: number): V3 {
  const c = Math.cos(a.root.rotation.y), s = Math.sin(a.root.rotation.y), p = a.root.position, dx = x - p.x, dz = z - p.z;
  return [dx * c - dz * s, y - p.y, dx * s + dz * c];
}

/** Seated on a .45 m chair, forearms on a .74 m table whose edge is `edge` metres in front of the seat centre. */
export function sit(t: number, seed: number, edge = 0.28, o: ActorPose = {}): ActorPose {
  const b = breathe(t, 0.22 + 0.02 * (seed % 3), seed), d = drift(t, seed, 0.05);
  return {
    hips: [0, 0.55, -0.03], lean: 0.10 + 0.03 * d, bend: 0.30 + 0.012 * b, sway: 0.03 * drift(t, seed + 2, 0.04), shrug: 0.03 + 0.02 * b,
    look: [0.12 * drift(t, seed + 5, 0.07), 0.24 + 0.05 * d, 0.03 * d],
    leftHand: [0.13, 0.795, edge + 0.12], rightHand: [-0.16, 0.795, edge + 0.14 + 0.01 * d], leftPoint: [-0.8, 0, 0.7], rightPoint: [0.7, 0, 0.8], leftPalm: [0, -1, 0], rightPalm: [0, -1, 0], leftGrip: 0.35, rightGrip: 0.4,
    leftElbow: [0.8, -0.5, -0.2], rightElbow: [-0.8, -0.5, -0.2],
    leftFoot: [0.13, 0, 0.36], rightFoot: [-0.14, 0, 0.30 + 0.0 * d], leftKnee: [0.15, 1, 1], rightKnee: [-0.15, 1, 1], ...o,
  };
}

export function stand(t: number, seed: number, o: ActorPose = {}, h = 0.93): ActorPose {
  const b = breathe(t, 0.2 + 0.015 * (seed % 4), seed), d = drift(t, seed, 0.045);
  return {
    hips: [0.025 * d, h - 0.006 * Math.abs(d), 0], tip: 0.02 * d, sway: -0.03 * d, bend: 0.05 + 0.008 * b, shrug: 0.02 * b, look: [0.18 * drift(t, seed + 1, 0.06), 0.06, 0.03 * d],
    leftFoot: [0.12, 0, 0.03], rightFoot: [-0.12, 0, -0.03], leftKnee: [0.2, 0, 1], rightKnee: [-0.2, 0, 1], ...o,
  };
}

/** Walk cycle. ph = cycles done (two steps each), k = 0 standing .. 1 walking. */
export function walk(ph: number, k: number, h = 0.93, o: ActorPose = {}): ActorPose {
  const a = ph * Math.PI * 2, s = Math.sin(a), step = 0.30 * k;
  const foot = (q: number): [number, number] => { const c = Math.cos(q), up = Math.max(0, -Math.sin(q)); return [c * step, up * up * 0.11 * k]; };
  const [lz, ly] = foot(a), [rz, ry] = foot(a + Math.PI);
  return {
    hips: [0.02 * s * k, h - 0.025 * k + 0.014 * Math.cos(a * 2) * k, 0], turn: 0.07 * Math.cos(a) * k, twist: -0.14 * Math.cos(a) * k, lean: 0.045 * k, bend: 0.03, look: [0, 0.05, 0],
    leftFoot: [0.09, ly, lz], rightFoot: [-0.09, ry, rz], leftKnee: [0.05, 0, 1], rightKnee: [-0.05, 0, 1],
    leftHand: [0.27, 0.86 + 0.04 * k * Math.abs(Math.cos(a)), 0.04 - 0.22 * k * Math.cos(a)], rightHand: [-0.27, 0.86 + 0.04 * k * Math.abs(Math.cos(a)), 0.04 + 0.22 * k * Math.cos(a)], leftGrip: 0.35, rightGrip: 0.35, ...o,
  };
}

/** Position, heading and walking phase along a list of [time, x, z] marks, eased in and out of each stop. */
export function route(t: number, marks: [number, number, number][], stride = 1.25): { x: number; z: number; yaw: number; ph: number; k: number } {
  let dist = 0, yaw = 0, k = 0; const m0 = marks[0]!; let x = m0[1], z = m0[2];
  for (let i = 1; i < marks.length; i++) {
    const a = marks[i - 1]!, b = marks[i]!, dx = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dz); if (L > 0.02) yaw = t > a[0] || i === 1 || !dist ? Math.atan2(dx, dz) : yaw;
    if (t >= b[0]) { dist += L; x = b[1]; z = b[2]; k = 0; continue; }
    const u = lin((t - a[0]) / (b[0] - a[0])), e = sm(u) * 0.5 + u * 0.5; x = a[1] + dx * e; z = a[2] + dz * e; dist += L * e; k = L > 0.02 ? sm(Math.min(u, 1 - u) * (b[0] - a[0]) * 4) : 0; break;
  }
  return { x, z, yaw, ph: dist / stride, k };
}
export const UP = new THREE.Vector3(0, 1, 0);
