/** Where a right hand goes to flick a disc on the shooting line, shared by the opponent and the player's own hand. Seat-0 frame. */
import * as THREE from 'three';
import { BOARD, DISC, type AimPreview } from '@crok/shared';
import { SHAPES, mix, type Arm, type HandShape } from './arm.ts';
import { clamp, lerp, smooth } from './motion.ts';

export const FLICK = { strike: 0.06, hold: 0.2, back: 0.6 } as const;
const UP = new THREE.Vector3(0, 1, 0);
export interface FlickPose { wrist: THREE.Vector3; q: THREE.Quaternion; shape: HandShape; fwd: THREE.Vector3; back: THREE.Vector3; /** how much of the wound grip is left, 1 loaded .. 0 released */ load: number; /** 1 when the wrist is rolled over for a shot to his right */ over: number; /** where the wrist goes if the hand ends up turned another way: the nail stays behind the disc */ at: (q: THREE.Quaternion) => THREE.Vector3 }

export function discAt(place: number, out = new THREE.Vector3()): THREE.Vector3 { return out.set(Math.sin(place) * BOARD.outerLineR, DISC.h / 2, Math.cos(place) * BOARD.outerLineR); }
export function shotDir(place: number, aim: number, out = new THREE.Vector3()): THREE.Vector3 { return out.set(Math.sin(aim - place), 0, -Math.cos(aim - place)); }

/**
 * Loaded, striking or following through. `t` is seconds since the flick began, or negative before it.
 * Index finger and thumb close a ring with the nail just behind the disc. The hand comes in along the forearm, tilted thumb
 * side up, so knuckles and palm stay outside and behind: from his seat the player sees the disc and the whole line ahead.
 * A finger that opens from this grip starts its sweep along the shot, a little outward of the hand.
 */
export function flickPose(arm: Arm, a: AimPreview, t: number, shoulder: THREE.Vector3): FlickPose {
  const m = arm.side === 'r' ? 1 : -1, drag = clamp(a.drag), D = discAt(a.place), dir = shotDir(a.place, a.aim); // the left hand is the right one in a mirror
  // the wrist can only cock so far from the line of the forearm; past that the finger strikes a little across
  const arm0 = Math.atan2((D.x - shoulder.x) * m, -(D.z - shoulder.z)), line = Math.atan2(dir.x * m, -dir.z);
  // shots to his left are taken thumb side up, shots to his right with the wrist rolled over, thumb side down: either way the knuckles lie on the far side of the disc from the line
  const over = smooth((line - 0.02) / 0.42), roll = 0.82 - 1.40 * over, h = line - 0.36 * roll; let dev = h - arm0; dev = Math.atan2(Math.sin(dev), Math.cos(dev));
  const hy = arm0 + clamp(dev, -0.55, lerp(0.72, 0.34, over)), pitch = 0.10 - 0.03 * drag;
  const flat = new THREE.Vector3(Math.sin(hy) * m, 0, -Math.cos(hy)), right = new THREE.Vector3().crossVectors(flat, UP).multiplyScalar(m);
  const fwd = flat.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(UP, -Math.sin(pitch));
  const up = new THREE.Vector3().crossVectors(right, fwd).multiplyScalar(m), back = up.clone().multiplyScalar(Math.cos(roll)).addScaledVector(right, Math.sin(roll)); // thumb side up
  const q = arm.orient(fwd, back), L = SHAPES.loaded, wound: HandShape = { ...L, index: [L.index[0] + 2 * drag, L.index[1] + 14 * drag, L.index[2] + 10 * drag, 0], middle: [L.middle[0] - 4 * drag, L.middle[1], L.middle[2], 0] };
  wound.thumb = arm.thumbTo(arm.nailHold(wound), L.thumb);
  const k = t < 0 ? 0 : Math.pow(clamp(t / FLICK.strike), 1.7), settle = smooth((t - FLICK.hold) / (FLICK.back - FLICK.hold));
  const out = mix(wound, SHAPES.released, k); out.thumb = mix(wound, SHAPES.released, t < 0 ? 0 : clamp(t / (FLICK.strike * 0.5))).thumb; // the thumb lets go first
  const shape = settle > 0 ? mix(out, SHAPES.relaxed, settle * 0.8) : out;
  // nail behind the disc with room for the thumb tip between them; pulling back opens the gap
  const C = D.clone().addScaledVector(dir, -(DISC.r + 0.019 + 0.012 * drag)).setY(0.0115 + 0.009 * over);
  const at = (h: THREE.Quaternion) => {
    const wrist = C.clone().sub(arm.reach(wound, 'index', h)); wrist.y += arm.clearance(wound, h, wrist, ['index', 'thumb']);
    if (k > 0) { wrist.addScaledVector(dir, 0.016 * k * (1 - settle)).addScaledVector(UP, 0.004 * k + 0.03 * settle); wrist.y += arm.clearance(shape, h, wrist); }
    return wrist;
  }, wrist = at(q);
  return { wrist, q, shape, fwd, back, load: 1 - k, over, at };
}
