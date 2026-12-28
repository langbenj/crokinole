/** Bend of a wrist and turn of a forearm, from the posed bones, for either man. Degrees; + is palm-ward, toward the little finger, palm down. */
import * as THREE from 'three';
import type { Arm } from '../../src/people/arm.ts';
import type { Rig } from '../../src/people/rig.ts';
import type { Side } from '../../src/people/bonemap.ts';
const DEG = 180 / Math.PI, v = () => new THREE.Vector3();
export interface Wrist { flex: number; ulnar: number; pron: number; elbow: number; /** forearm above (+) or below level */ rise: number; /** wrist height */ y: number }
export function wristOf(rig: Rig, arm: Arm, s: Side): Wrist {
  const at = (n: string) => rig.at(`${n}_${s}`).clone(), hq = rig.delta(`hand_${s}`), f = arm.fwd.clone().applyQuaternion(hq), b = arm.back.clone().applyQuaternion(hq), r = arm.radial.clone().applyQuaternion(hq);
  const E = at('lowerarm'), W = at('hand'), U = at('upperarm'), l = v().subVectors(W, E).normalize(), u = v().subVectors(E, U).normalize(), h = v().crossVectors(u, l).normalize(), up = v().crossVectors(l, h).normalize(), rp = r.clone().addScaledVector(l, -r.dot(l)).normalize(); if (up.dot(u) > 0) up.negate();
  return { flex: Math.atan2(l.dot(b), l.dot(f)) * DEG, ulnar: Math.asin(Math.min(1, Math.max(-1, l.dot(r)))) * DEG, pron: Math.atan2(rp.dot(h) * (s === 'r' ? -1 : 1), rp.dot(up)) * DEG, elbow: Math.acos(Math.min(1, u.dot(l))) * DEG, rise: Math.asin(l.y) * DEG, y: W.y };
}
