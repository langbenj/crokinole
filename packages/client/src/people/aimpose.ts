/** Where a right hand goes to flick a disc on the shooting line, shared by the opponent and the player's own hand. Seat-0 frame. */
import * as THREE from 'three';
import { BOARD, DISC, type AimPreview } from '@crok/shared';
import { SHAPES, mix, type Arm, type HandShape } from './arm.ts';
import { clamp, lerp, smooth } from './motion.ts';

export const FLICK = { strike: 0.06, hold: 0.2, back: 0.6 } as const;
const UP = new THREE.Vector3(0, 1, 0);
export interface FlickPose { wrist: THREE.Vector3; q: THREE.Quaternion; shape: HandShape; fwd: THREE.Vector3; back: THREE.Vector3 }

export function discAt(place: number, out = new THREE.Vector3()): THREE.Vector3 { return out.set(Math.sin(place) * BOARD.outerLineR, DISC.h / 2, Math.cos(place) * BOARD.outerLineR); }
export function shotDir(place: number, aim: number, out = new THREE.Vector3()): THREE.Vector3 { return out.set(Math.sin(aim - place), 0, -Math.cos(aim - place)); }

/**
 * Loaded, striking or following through. `t` is seconds since the flick began, or negative before it.
 * The nail of the curled index finger waits just behind the disc, held by the thumb; the hand hangs back over the rail,
 * a little to the outside, so the disc and the line of the shot stay in view.
 */
export function flickPose(arm: Arm, a: AimPreview, t: number, shoulder: THREE.Vector3): FlickPose {
  const drag = clamp(a.drag), D = discAt(a.place), dir = shotDir(a.place, a.aim);
  // the wrist can only cock so far from the line of the forearm; past that the finger strikes a little across
  const arm0 = Math.atan2(D.x - shoulder.x, -(D.z - shoulder.z)), h = Math.atan2(dir.x, -dir.z); let dev = h - arm0; dev = Math.atan2(Math.sin(dev), Math.cos(dev));
  const hy = arm0 + clamp(dev, -0.62, 0.8), pitch = 0.36 + 0.05 * drag, roll = 0.30;
  const flat = new THREE.Vector3(Math.sin(hy), 0, -Math.cos(hy)), right = new THREE.Vector3().crossVectors(flat, UP);
  const fwd = flat.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(UP, -Math.sin(pitch));
  const up = new THREE.Vector3().crossVectors(right, fwd), back = up.clone().multiplyScalar(Math.cos(roll)).addScaledVector(right, Math.sin(roll)); // thumb side turned up a little
  const q = arm.orient(fwd, back);
  const L = SHAPES.loaded, wound: HandShape = { ...L, index: [L.index[0] + 8 * drag, L.index[1] + 9 * drag, L.index[2] + 8 * drag, 0], middle: [L.middle[0] + 5 * drag, L.middle[1] + 6 * drag, L.middle[2], 0], thumb: L.thumb };
  const k = t < 0 ? 0 : Math.pow(clamp(t / FLICK.strike), 1.7), settle = smooth((t - FLICK.hold) / (FLICK.back - FLICK.hold));
  const thumb = t < 0 ? 0 : clamp(t / (FLICK.strike * 0.45)); // the thumb lets go first
  const out = mix(wound, SHAPES.released, k); out.thumb = mix(wound, SHAPES.released, thumb).thumb;
  let shape = settle > 0 ? mix(out, SHAPES.relaxed, settle * 0.8) : out;
  const wide = DISC.r + 0.0105 + 0.012 * drag, C = D.clone().addScaledVector(dir, -wide).setY(0.0105);
  const wrist = C.sub(arm.reach(wound, 'index', q)).addScaledVector(flat, -0.010 * drag);
  if (k > 0) { // fingertip skims the wood: choose the knuckle angle that keeps the tip just above it
    const want = 0.0105 + 0.012 * smooth((t - FLICK.strike) / 0.12), tip = (m: number) => arm.reach({ ...shape, index: [m, shape.index[1], shape.index[2], 0] }, 'index', q).y + wrist.y;
    let lo = -25, hi = 70; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (tip(m) > want) lo = m; else hi = m; }
    shape = { ...shape, index: [lerp(shape.index[0], (lo + hi) / 2, k * (1 - settle)), shape.index[1], shape.index[2], 0] };
    wrist.addScaledVector(dir, 0.012 * k * (1 - settle)).addScaledVector(UP, 0.006 * k + 0.03 * settle);
  }
  wrist.y += arm.clearance(shape, q, wrist, ['index', 'thumb']);
  return { wrist, q, shape, fwd, back };
}
