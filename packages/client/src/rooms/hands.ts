/** Hands that hold things: small helpers over ActorPose, in board space. */
import * as THREE from 'three';
import { blend, type Actor, type ActorPose } from './people.ts';

export type V3 = [number, number, number];
export interface Grip { point?: V3; palm?: V3; grip?: number; depth?: number; along?: number; elbow?: V3 }
/** A hand closed round something at a board-space point. Place the actor's root first. */
export function grab(a: Actor, side: 'left' | 'right', at: V3 | THREE.Vector3, o: Grip = {}): ActorPose {
  const q: V3 = Array.isArray(at) ? at : [at.x, at.y, at.z], k = side === 'left' ? 1 : -1, point = o.point ?? [-0.28 * k, 0.05, 1], palm = o.palm ?? [-k, 0, 0.1];
  const h = a.wristFor(a.local(...q), point, palm, o.depth ?? 0.04, o.along ?? 0.08), g = o.grip ?? 0.52, e = o.elbow ?? [0.8 * k, -1, -0.3];
  return side === 'left' ? { leftHand: h, leftPoint: point, leftPalm: palm, leftGrip: g, leftElbow: e } : { rightHand: h, rightPoint: point, rightPalm: palm, rightGrip: g, rightElbow: e };
}
/** Puts part of a pose over another, softly: k = 0 not at all, 1 fully. */
export function over(base: ActorPose, part: ActorPose, k = 1): ActorPose {
  if (k <= 0) return base; if (k >= 1) return { ...base, ...part };
  const from: ActorPose = {}; for (const key of Object.keys(part) as (keyof ActorPose)[]) if (base[key] !== undefined) (from as Record<string, unknown>)[key] = base[key];
  return { ...base, ...blend(from, part, k) };
}
export const lerp3 = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
