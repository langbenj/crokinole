import { HEAD_REST, LEAN } from './constants.ts';
import { clamp, finite } from './dmath.ts';
import type { Pose } from './types.ts';

const effort = (p: Pose): number => Math.sqrt(p.side * p.side + p.forward * p.forward + p.rise * p.rise + p.yaw * p.yaw);

/** One-cheek rule: every axis in range, and all of them together inside the unit ellipsoid. */
export function clampPose(pose: Pose): Pose {
  const q = (pose ?? {}) as Partial<Pose>;
  const p: Pose = {
    side: clamp(finite(q.side), -1, 1) + 0, forward: clamp(finite(q.forward), 0, 1) + 0, rise: clamp(finite(q.rise), 0, 1) + 0, yaw: clamp(finite(q.yaw), -1, 1) + 0,
  };
  const e = effort(p);
  if (e <= 1) return p;
  const k = (1 - 1e-12) / e;
  return { side: p.side * k, forward: p.forward * k, rise: p.rise * k, yaw: p.yaw * k };
}

/** Head position in the player's own frame: +x right, +y up from the playing surface, +z toward the player. yaw in radians, positive = turned to the player's right. */
export function headTransform(pose: Pose): { x: number; y: number; z: number; yaw: number } {
  const p = clampPose(pose);
  return { x: p.side * LEAN.side, y: HEAD_REST.y + p.rise * LEAN.rise, z: HEAD_REST.z - p.forward * LEAN.forward, yaw: p.yaw * LEAN.yaw };
}

export function seatEffort(pose: Pose): number { return Math.min(1, effort(clampPose(pose))); }
