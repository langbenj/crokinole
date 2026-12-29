/** Where a right hand goes to flick a disc on the shooting line, shared by the opponent and the player's own hand. Seat-0 frame. */
import * as THREE from 'three';
import { BOARD, DISC, powerToSpeed, type AimPreview } from '@crok/shared';
import { SHAPES, mix, type Arm, type HandShape } from './arm.ts';
import { clamp, smooth } from './motion.ts';

/** Seconds from letting go: strike = the nail meets the disc (the opponent's, whose disc waits that long in scene.ts), then the open hand rests, then it is back. */
export const FLICK = { strike: 0.045, hold: 0.22, back: 0.62 } as const;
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
 * He sits with the rail between his palm and the disc. Left as it was, the hand rode over the rail and the nail hung a hand's breadth in the air. So the hand
 * points down over it until the nail is at the height of the disc, turns more level, and fans the three free fingers up out of the way of the board.
 * gain: radians of dip per metre still missing; most: radians; fan: at this dip the fingers are all the way up; level: how much of the roll goes.
 */
export const DIP = { gain: 8, most: 0.3, fan: 0.3, level: 0.8 } as const;
const others = (L: HandShape, taut: number, fan: number): Pick<HandShape, 'middle' | 'ring' | 'pinky'> => ({ middle: [Math.max(-13, L.middle[0] - 4 * taut - 9 * fan), L.middle[1] - 12 * taut * (1 - fan) - 12 * fan, L.middle[2] - 4 * taut, 0], ring: [Math.max(-14, L.ring[0] - 8 * taut - 8 * fan), L.ring[1] - 10 * taut * (1 - fan) - 14 * fan, L.ring[2] - 4 * taut, 2 + 2 * taut], pinky: [Math.max(-17, L.pinky[0] - 5 * taut - 5 * fan), L.pinky[1] - 10 * taut * (1 - fan) - 14 * fan, L.pinky[2] - 4 * taut, 7 + 3 * taut] });

/** How far the finger has opened when the nail reaches the disc. */
const CONTACT = 0.3;
/**
 * Loaded, striking or following through. `t` is seconds since the flick began, or negative before it.
 * Index finger and thumb close a ring with the nail just behind the disc. The hand comes in along the forearm, tilted thumb
 * side up, so knuckles and palm stay outside and behind: from his seat the player sees the disc and the whole line ahead.
 * A finger that opens from this grip starts its sweep along the shot, a little outward of the hand.
 * More power winds the finger tighter, stretches the other three and draws the hand further back. Let go, the nail gathers speed along the line of the
 * shot and is on the edge of the disc after exactly `strike` seconds. From there on it is slower than the disc it has sent off, so it never runs through it:
 * a hard shot throws the finger wide open, a soft one only lets it follow.
 */
export function flickPose(arm: Arm, a: AimPreview, t: number, shoulder: THREE.Vector3, strike: number = FLICK.strike, /** how far full power draws the hand back, and how much further it points down than it likes to: he has the rail between palm and disc */ draw = 0.058, dip = 0): FlickPose {
  const m = arm.side === 'r' ? 1 : -1, run = clamp(t / strike), after = Math.max(0, t - strike), drag = clamp(a.drag), D = discAt(a.place), dir = shotDir(a.place, a.aim); // the left hand is the right one in a mirror
  // the wrist can only cock so far from the line of the forearm; past that the finger strikes a little across
  const arm0 = Math.atan2((D.x - shoulder.x) * m, -(D.z - shoulder.z)), line = Math.atan2(dir.x * m, -dir.z);
  // always thumb side up with the hand behind the disc. What the wrist cannot give comes from the arm: the elbow swings out behind the shot (`over`), for shots to his right (`wide`) the hand comes from further round and stands off a little, so that it never lies between his eye and the disc
  const wide = smooth((line - 0.1) / 0.5), fan = clamp(dip / DIP.fan), roll = 0.82 - DIP.level * fan, h = line - 0.2 + 0.25 * wide; let dev = h - arm0; dev = Math.atan2(Math.sin(dev), Math.cos(dev)); const over = smooth((dev - 0.3) / 0.7);
  const hy = arm0 + dev, pitch = 0.08 + 0.1 * drag * (1 - run) + dip;
  const flat = new THREE.Vector3(Math.sin(hy) * m, 0, -Math.cos(hy)), right = new THREE.Vector3().crossVectors(flat, UP).multiplyScalar(m);
  const fwd = flat.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(UP, -Math.sin(pitch));
  const up = new THREE.Vector3().crossVectors(right, fwd).multiplyScalar(m), back = up.clone().multiplyScalar(Math.cos(roll)).addScaledVector(right, Math.sin(roll)); // thumb side up
  const q = arm.orient(fwd, back), L = SHAPES.loaded, taut = drag * (1 - wide) /* for a shot to his right they lie before the disc: no wider than they must */, wound: HandShape = { ...L, index: [L.index[0] + 6 * drag, L.index[1] + 20 * drag, L.index[2] + 14 * drag, 0], ...others(L, taut, fan) };
  wound.thumb = arm.thumbTo(arm.nailHold(wound), L.thumb);
  // how far the finger is open: CONTACT when it meets the disc, `most` at the end
  const most = 0.6 + 0.4 * Math.sqrt(drag), slow = clamp((0.095 * (most - CONTACT) + 0.016) / (0.75 * powerToSpeed(drag)), 0.03, 0.16), go = 1 - Math.exp(-after / slow), settle = smooth((t - FLICK.hold) / (FLICK.back - FLICK.hold));
  const opened = (k: number, thumb: number): HandShape => ({ ...mix(wound, SHAPES.released, k), thumb: mix(wound, SHAPES.released, thumb).thumb });
  const met = opened(CONTACT * run * run, clamp(run * 2)) /* the thumb lets go first */, out = after ? opened(CONTACT + (most - CONTACT) * go, 1) : met, shape = settle > 0 ? mix(out, SHAPES.relaxed, settle * 0.8) : out;
  // nail behind the disc with room for the thumb tip between them; pulling back opens the gap, and the flick closes it
  const back0 = DISC.r + 0.019 + 0.015 * wide + draw * drag, C = D.clone().addScaledVector(dir, -back0 + (back0 - DISC.r - 0.0055) * Math.pow(run, 2.2)).setY(0.0115);
  const at = (h: THREE.Quaternion) => {
    const tip = arm.reach(met, 'index', h), wrist = C.clone().sub(tip.setY(arm.reach(wound, 'index', h).y)); wrist.y += arm.clearance(wound, h, wrist, ['index', 'thumb']);
    if (run > 0) { wrist.addScaledVector(dir, 0.018 * go * most * (1 - settle)).addScaledVector(UP, 0.004 * go + 0.03 * settle); wrist.y += arm.clearance(shape, h, wrist); }
    return wrist;
  }, wrist = at(q);
  return { wrist, q, shape, fwd, back, load: 1 - run, over, at };
}
