/** Where a right hand goes to flick a disc on the shooting line, shared by the opponent and the player's own hand. Seat-0 frame. */
import * as THREE from 'three';
import { BOARD, DISC, type AimPreview } from '@crok/shared';
import { SHAPES, mix, type Arm, type HandShape } from './arm.ts';
import { clamp, smooth } from './motion.ts';

export const FLICK = { strike: 0.06, hold: 0.2, back: 0.6 } as const;
const UP = new THREE.Vector3(0, 1, 0);
export interface FlickPose { wrist: THREE.Vector3; q: THREE.Quaternion; shape: HandShape; fwd: THREE.Vector3; back: THREE.Vector3; /** how much of the wound grip is left, 1 loaded .. 0 released */ load: number; /** 1 when the elbow should swing round to the far side, for a shot across the forearm */ over: number; /** where the wrist goes if the hand ends up turned another way: the nail stays behind the disc */ at: (q: THREE.Quaternion) => THREE.Vector3 }

export function discAt(place: number, out = new THREE.Vector3()): THREE.Vector3 { return out.set(Math.sin(place) * BOARD.outerLineR, DISC.h / 2, Math.cos(place) * BOARD.outerLineR); }
export function shotDir(place: number, aim: number, out = new THREE.Vector3()): THREE.Vector3 { return out.set(Math.sin(aim - place), 0, -Math.cos(aim - place)); }

/** Holding a disc by its edge, as one picks up a checker: thumb on the near side, index and middle finger on the far side. D is the middle of the disc, anywhere in reach. */
const PINCH: HandShape = { index: [40, 34, 20, 0], middle: [28, 52, 30, 0], ring: [23, 64, 36, 2], pinky: [18, 66, 36, 5], thumb: SHAPES.loaded.thumb };
/** The three fingers come together, pointing down, as one takes salt. */
const SALT: HandShape = { index: [50, 38, 18, 0], middle: [52, 40, 18, 0], ring: [50, 56, 30, 1], pinky: [44, 62, 34, 3], thumb: SHAPES.loaded.thumb };
/** salt: null for a disc, or how far the fingers are open round a pinch of powder, 0..1. */
export function carryPose(arm: Arm, D: THREE.Vector3, shoulder: THREE.Vector3, salt: number | null = null): FlickPose {
  const m = arm.side === 'r' ? 1 : -1, a = Math.atan2((D.x - shoulder.x) * m, -(D.z - shoulder.z)) - 0.18, pitch = salt === null ? 0.07 : 0.42, roll = salt === null ? 0.2 : 0.12, HOLD = salt === null ? PINCH : SALT, gap = salt === null ? 2 * DISC.r + 0.0155 : 0.014 + 0.02 * salt; // the hand goes on in the line of the forearm; the fingers do the reaching
  const flat = new THREE.Vector3(Math.sin(a) * m, 0, -Math.cos(a)), right = new THREE.Vector3().crossVectors(flat, UP).multiplyScalar(m);
  const fwd = flat.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(UP, -Math.sin(pitch)), up = new THREE.Vector3().crossVectors(right, fwd).multiplyScalar(m), back = up.multiplyScalar(Math.cos(roll)).addScaledVector(right, Math.sin(roll)).normalize();
  const q = arm.orient(fwd, back), across = flat.clone().multiplyScalar(0.86).addScaledVector(right, 0.5).normalize(), id = new THREE.Quaternion();
  const local = across.clone().applyQuaternion(q.clone().invert()), tip = arm.reach(HOLD, 'index', id), shape: HandShape = { ...HOLD, thumb: arm.thumbTo(tip.clone().addScaledVector(local, -gap), HOLD.thumb) };
  const at = (h: THREE.Quaternion) => D.clone().sub(arm.reach(shape, 'index', h).add(arm.reach(shape, 'thumb', h)).multiplyScalar(0.5)).addScaledVector(UP, salt === null ? -0.0005 - 0.0025 * clamp((D.y - 0.006) / 0.012) : 0.004); // pads on the edge of the disc, no lower than the board allows
  return { wrist: at(q), q, shape, fwd, back, load: 0, over: 0, at };
}
/** From one hold to another: c = 0 the flick, 1 the grip. In between the hand opens and lifts clear of the disc. */
export function between(arm: Arm, flick: FlickPose, grip: FlickPose, c: number): FlickPose {
  if (c <= 0.001) return flick; if (c >= 0.999) return grip;
  const q = flick.q.clone().slerp(grip.q, c), arch = Math.sin(Math.PI * c), shape = mix(mix(flick.shape, grip.shape, c), SHAPES.released, arch * 0.55), at = (h: THREE.Quaternion) => flick.at(h).lerp(grip.at(h), c).addScaledVector(UP, 0.03 * arch);
  return { wrist: at(q), q, shape, fwd: flick.fwd.clone().lerp(grip.fwd, c).normalize(), back: flick.back.clone().lerp(grip.back, c).normalize(), load: flick.load * (1 - c), over: flick.over * (1 - c), at };
}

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
  // always thumb side up with the hand behind the disc. What the wrist cannot give comes from the arm: the elbow swings out behind the shot (`over`), for shots to his right (`wide`) the hand comes from further round and stands off a little, so that it never lies between his eye and the disc
  const wide = smooth((line - 0.1) / 0.5), roll = 0.82, h = line - 0.2 + 0.25 * wide; let dev = h - arm0; dev = Math.atan2(Math.sin(dev), Math.cos(dev)); const over = smooth((dev - 0.3) / 0.7);
  const hy = arm0 + dev, pitch = 0.08 + 0.1 * drag * (1 - (t < 0 ? 0 : clamp(t / FLICK.strike)));
  const flat = new THREE.Vector3(Math.sin(hy) * m, 0, -Math.cos(hy)), right = new THREE.Vector3().crossVectors(flat, UP).multiplyScalar(m);
  const fwd = flat.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(UP, -Math.sin(pitch));
  const up = new THREE.Vector3().crossVectors(right, fwd).multiplyScalar(m), back = up.clone().multiplyScalar(Math.cos(roll)).addScaledVector(right, Math.sin(roll)); // thumb side up
  const q = arm.orient(fwd, back), L = SHAPES.loaded, wound: HandShape = { ...L, index: [L.index[0] + 2 * drag, L.index[1] + 14 * drag, L.index[2] + 10 * drag, 0], middle: [L.middle[0] - 4 * drag, L.middle[1], L.middle[2], 0] };
  wound.thumb = arm.thumbTo(arm.nailHold(wound), L.thumb);
  const k = t < 0 ? 0 : Math.pow(clamp(t / FLICK.strike), 1.7), settle = smooth((t - FLICK.hold) / (FLICK.back - FLICK.hold));
  const out = mix(wound, SHAPES.released, k); out.thumb = mix(wound, SHAPES.released, t < 0 ? 0 : clamp(t / (FLICK.strike * 0.5))).thumb; // the thumb lets go first
  const shape = settle > 0 ? mix(out, SHAPES.relaxed, settle * 0.8) : out;
  // nail behind the disc with room for the thumb tip between them; pulling back opens the gap
  const C = D.clone().addScaledVector(dir, -(DISC.r + 0.019 + 0.015 * wide + 0.058 * drag * (1 - Math.pow(t < 0 ? 0 : clamp(t / (FLICK.strike * 0.75)), 1.5)))).setY(0.0115);
  const at = (h: THREE.Quaternion) => {
    const wrist = C.clone().sub(arm.reach(wound, 'index', h)); wrist.y += arm.clearance(wound, h, wrist, ['index', 'thumb']);
    if (k > 0) { wrist.addScaledVector(dir, 0.016 * k * (1 - settle)).addScaledVector(UP, 0.004 * k + 0.03 * settle); wrist.y += arm.clearance(shape, h, wrist); }
    return wrist;
  }, wrist = at(q);
  return { wrist, q, shape, fwd, back, load: 1 - k, over, at };
}
