/**
 * Background people: a small pose rig over the CC0 MakeHuman figures in models/rooms/common/people.
 *
 * Every joint rests with an identity rotation, feet at y = 0, facing +z. Poses are set from scratch each frame:
 *   const bob = await loadActor(kit, 'bartender', cube);
 *   bob.root.position.set(x, FLOOR, z); bob.root.rotation.y = yaw;
 *   bob.pose({ hips: [0, 0.93, 0], lean: 0.1, look: [0.2, -0.1], rightHand: [0.2, 1.1, 0.4], ... });
 * Hands and feet are placed in the actor's own metres (x = their left, y up, z forward).
 */
import * as THREE from 'three';
import type { AmbientCube, Kit } from './kit.ts';

type V3 = [number, number, number];
export interface ActorPose {
  /** Pelvis centre. Default: standing height. */
  hips?: V3;
  /** Whole-body turn, forward lean and sideways tip at the pelvis, radians. */
  turn?: number; lean?: number; tip?: number;
  /** Extra bend spread along the spine: forward, sideways (+ = to their left), twist (+ = to their left). */
  bend?: number; sway?: number; twist?: number;
  /** Head: yaw (+ = to their left), pitch (+ = down), roll (+ = toward left shoulder). */
  look?: [number, number, number?];
  /** Eyes only: yaw, pitch. */
  eyes?: [number, number];
  jaw?: number;
  /** Shoulder shrug 0..1. */
  shrug?: number;
  leftHand?: V3; rightHand?: V3;
  /** Which way the elbow points, default down and out. */
  leftElbow?: V3; rightElbow?: V3;
  /** Direction the fingers point and the palm faces. Default: along the forearm, palm down. */
  leftPoint?: V3; rightPoint?: V3; leftPalm?: V3; rightPalm?: V3;
  /** 0 = flat hand, 1 = fist. thumb likewise. */
  leftGrip?: number; rightGrip?: number;
  leftFoot?: V3; rightFoot?: V3;
  /** Knee directions, default forward. */
  leftKnee?: V3; rightKnee?: V3;
}

const v = (a: V3) => new THREE.Vector3(...a);
const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

export class Actor {
  readonly root = new THREE.Group();
  readonly bones: Record<string, THREE.Bone> = {};
  private rest: Record<string, THREE.Vector3> = {}; // joint positions in the rest pose, actor space
  readonly height: number;
  /** Nobody sees him: no need to work out his pose. */
  absent = false;
  private readonly hipRest: THREE.Vector3;
  private readonly phase: number; private beat = 0; private lastLook = 0;
  /** Rotation of a bone in actor space, filled while posing. */
  private rot = new Map<string, THREE.Quaternion>();

  constructor(readonly name: string, scene: THREE.Object3D) {
    this.root.name = `actor-${name}`; this.phase = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) / 100;
    this.root.add(scene); this.root.userData['actor'] = this;
    scene.updateMatrixWorld(true);
    const inv = this.root.matrixWorld.clone().invert();
    scene.traverse((o) => {
      if ((o as THREE.Bone).isBone) { this.bones[o.name] = o as THREE.Bone; this.rest[o.name] = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv); }
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = false; o.receiveShadow = false;
        // a roomy fixed sphere round the whole figure: whoever sits behind the viewer costs nothing
        if ((o as THREE.SkinnedMesh).isSkinnedMesh) { (o as THREE.SkinnedMesh).boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0).applyMatrix4(o.matrixWorld.clone().invert()), 1.6 / Math.max(1e-6, o.matrixWorld.getMaxScaleOnAxis())); o.frustumCulled = true; } else o.frustumCulled = false;
      }
    });
    this.hipRest = this.rest['root']!.clone();
    this.height = this.rest['head']!.y;
  }

  private at(n: string): THREE.Vector3 { return this.rest[n]!; }
  /** Sets a bone's rotation given in actor space. */
  private aim(n: string, q: THREE.Quaternion, parent: string): void {
    const b = this.bones[n]; if (!b) return;
    b.quaternion.copy(this.rot.get(parent)!).invert().multiply(q);
    this.rot.set(n, q);
  }
  /** Position of a joint in actor space after everything above it is posed. */
  private place(n: string): THREE.Vector3 {
    const chain: THREE.Bone[] = []; let b: THREE.Object3D | null = this.bones[n]!;
    while (b && (b as THREE.Bone).isBone) { chain.push(b as THREE.Bone); b = b.parent; }
    const p = new THREE.Vector3();
    for (const c of chain) p.applyQuaternion(c.quaternion).add(c.position);
    return p;
  }

  pose(p: ActorPose): void {
    if (this.absent) return;
    const T = performance.now() / 1000, me = this.phase, still = 1 - Math.min(1, Math.abs(p.jaw ?? 0) * 3); // what no pose has to ask for: breath, balance, a head that is never quite still, eyes that go first
    const breath = Math.sin(T * (1.55 + 0.25 * Math.sin(me * 3)) + me), nod = 0.010 * Math.sin(T * 0.83 + me * 2) + 0.006 * Math.sin(T * 2.17 + me), roll = 0.012 * Math.sin(T * 0.61 + me * 5) + 0.005 * Math.sin(T * 1.9 + me * 3), drift = 0.014 * Math.sin(T * 0.47 + me * 7) + 0.007 * Math.sin(T * 1.31 + me);
    this.beat = T;
    const q = (x: number, y: number, z: number, o: THREE.EulerOrder = 'YXZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, o));
    this.rot.clear();
    const root = this.bones['root']!;
    root.position.copy(p.hips ? v(p.hips) : this.hipRest);
    const base = q(p.lean ?? 0, p.turn ?? 0, -(p.tip ?? 0));
    root.quaternion.copy(base); this.rot.set('root', base.clone());
    // spine: five joints share the bend
    let cur = base.clone(), prev = 'root';
    for (const s of ['spine05', 'spine04', 'spine03', 'spine02', 'spine01']) {
      cur = cur.clone().multiply(q(((p.bend ?? 0) + (s === 'spine02' || s === 'spine01' ? 0.030 : -0.010) * breath) / 5, (p.twist ?? 0) / 5, -(p.sway ?? 0) / 5)); this.aim(s, cur, prev); prev = s;
    }
    const chest = cur.clone();
    const [ly0, lp0, lr0 = 0] = p.look ?? [0, 0, 0], ly = ly0 + drift * still, lp = lp0 + nod * still, lr = lr0 + roll;
    const jump = Math.floor(T * 0.9 + me), dart = (k: number) => { const s = Math.sin((jump * 12.9898 + me * 78.233) * k) * 43758.5453; return (s - Math.floor(s) - 0.5) * 2; }; // the eyes hop from point to point, and lead the head
    const eyes = p.eyes ?? [Math.max(-0.45, Math.min(0.45, 0.16 * dart(1) + (ly0 - this.lastLook) * 1.6)), 0.06 * dart(1.7)]; this.lastLook += (ly0 - this.lastLook) * 0.12;
    for (const [s, k] of [['neck01', 0.2], ['neck02', 0.2], ['neck03', 0.2], ['head', 0.4]] as const) {
      cur = cur.clone().multiply(q(lp * k, ly * k, -lr * k)); this.aim(s, cur, prev); prev = s;
    }
    this.bones['jaw']?.quaternion.copy(q(p.jaw ?? 0, 0, 0));
    for (const e of ['eye_L', 'eye_R']) this.bones[e]?.quaternion.copy(q(eyes[1], eyes[0], 0));
    for (const side of ['L', 'R'] as const) this.arm(side, chest, p);
    for (const side of ['L', 'R'] as const) this.leg(side, p);
  }

  /** Two-bone reach. Returns bone directions for the upper and lower part. */
  private reach(from: THREE.Vector3, to: THREE.Vector3, a: number, b: number, hint: THREE.Vector3): [THREE.Vector3, THREE.Vector3] {
    const d = to.clone().sub(from); let l = d.length(); const max = (a + b) * 0.998;
    if (l > max) { d.multiplyScalar(max / l); l = max; }
    const n = d.clone().normalize();
    const side = hint.clone().addScaledVector(n, -hint.dot(n)).normalize();
    const c = Math.min(1, Math.max(-1, (a * a + l * l - b * b) / (2 * a * l)));
    const u = n.clone().multiplyScalar(c * a).addScaledVector(side, Math.sqrt(1 - c * c) * a);
    return [u.clone().normalize(), d.sub(u).normalize()];
  }
  /** Rotation that takes a rest direction (with a rest side vector) to a new direction and side. */
  private frame(d0: THREE.Vector3, s0: THREE.Vector3, d1: THREE.Vector3, s1: THREE.Vector3): THREE.Quaternion {
    const m = (d: THREE.Vector3, s: THREE.Vector3) => { const x = d.clone().normalize(), z = x.clone().cross(s).normalize(), y = z.clone().cross(x); return new THREE.Matrix4().makeBasis(x, y, z); };
    return new THREE.Quaternion().setFromRotationMatrix(m(d1, s1).multiply(m(d0, s0).transpose()));
  }

  private arm(side: 'L' | 'R', chest: THREE.Quaternion, p: ActorPose): void {
    const k = side === 'L' ? 1 : -1, L = side === 'L';
    const n = (s: string) => `${s}_${side}`;
    const sh = (p.shrug ?? 0) * 0.35 + 0.012 * Math.sin(this.beat * 1.6 + this.phase);
    const cl = chest.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, k * sh));
    this.aim(n('clavicle'), cl, 'spine01'); this.aim(n('shoulder01'), cl.clone(), n('clavicle'));
    const S = this.at(n('upperarm01')), E = this.at(n('lowerarm01')), H = this.at(n('wrist')), K = this.at(n('finger3-1'));
    const from = this.place(n('upperarm01'));
    const hand = L ? p.leftHand : p.rightHand;
    const to = hand ? v(hand) : from.clone().add(new THREE.Vector3(k * 0.09, -(S.distanceTo(E) + E.distanceTo(H)) * 0.985, 0.05).applyQuaternion(chest));
    const hint = v((L ? p.leftElbow : p.rightElbow) ?? [k * 0.55, -1, -0.45]);
    const [u, f] = this.reach(from, to, S.distanceTo(E), E.distanceTo(H), hint);
    // the elbow's hinge axis stays square to both bones
    const up0 = E.clone().sub(S), fo0 = H.clone().sub(E), hinge0 = new THREE.Vector3(0, 0, 1), hinge = hint.clone().addScaledVector(u, -hint.dot(u)).normalize();
    // rest pose: arm out to the side and down, elbow points back (-z)
    const uq = this.frame(up0, hinge0.clone().negate(), u, hinge);
    this.aim(n('upperarm01'), uq, n('shoulder01')); this.aim(n('upperarm02'), uq.clone(), n('upperarm01'));
    const fq = this.frame(fo0, hinge0.clone().negate(), f, hinge);
    this.aim(n('lowerarm01'), fq, n('upperarm02'));
    // hand: fingers along `point`, palm facing `palm`
    const point = L ? p.leftPoint : p.rightPoint, palm = L ? p.leftPalm : p.rightPalm;
    const hd0 = K.clone().sub(H).normalize(), t0 = this.at(n('finger2-1')).clone().sub(this.at(n('finger5-1'))).normalize();
    const palm0 = hd0.clone().cross(t0).multiplyScalar(k).normalize(); // away from the back of the hand
    let hq = fq.clone();
    if (point || palm) {
      const d1 = point ? v(point).normalize() : hd0.clone().applyQuaternion(fq);
      const s1 = palm ? v(palm) : palm0.clone().applyQuaternion(fq);
      hq = this.frame(hd0, palm0, d1, s1);
    }
    // share the twist with the lower forearm so the wrist does not wring
    const half = fq.clone().slerp(hq, 0.5); const tw = half.clone().multiply(fq.clone().invert());
    const axis = f.clone(); const t = new THREE.Vector3(tw.x, tw.y, tw.z).dot(axis); const twist = new THREE.Quaternion(axis.x * t, axis.y * t, axis.z * t, tw.w).normalize();
    this.aim(n('lowerarm02'), twist.multiply(fq), n('lowerarm01'));
    this.aim(n('wrist'), hq, n('lowerarm02'));
    const g = (L ? p.leftGrip : p.rightGrip) ?? 0.25;
    for (let i = 2; i <= 5; i++) {
      const a = this.at(n(`finger${i}-1`)), b = this.at(n(`finger${i}-2`)), dir = b.clone().sub(a).normalize(), ax = palm0.clone().cross(dir).normalize().negate();
      const bend = new THREE.Quaternion().setFromAxisAngle(ax, g * (1.25 + 0.06 * i) + (g < 0.5 ? 0.055 * Math.sin(this.beat * (0.7 + 0.13 * i) + this.phase + i * 1.9 + k) : 0));
      for (let j = 1; j <= 3; j++) this.bones[n(`finger${i}-${j}`)]?.quaternion.copy(bend);
    }
    const ta = this.at(n('finger1-1')), tb = this.at(n('finger1-2')), td = tb.clone().sub(ta).normalize(), tax = td.clone().cross(t0.clone().negate().addScaledVector(palm0, 0.8)).normalize();
    for (let j = 1; j <= 3; j++) this.bones[n(`finger1-${j}`)]?.quaternion.setFromAxisAngle(tax, g * (j === 1 ? 0.35 : 0.5));
  }

  private leg(side: 'L' | 'R', p: ActorPose): void {
    const k = side === 'L' ? 1 : -1, L = side === 'L', n = (s: string) => `${s}_${side}`;
    const S = this.at(n('upperleg01')), E = this.at(n('lowerleg01')), H = this.at(n('foot'));
    const from = this.place(n('upperleg01'));
    const foot = L ? p.leftFoot : p.rightFoot;
    const to = foot ? v(foot) : new THREE.Vector3(k * 0.12, H.y, 0);
    if (foot) to.y += H.y; // given as the sole's height
    const hint = v((L ? p.leftKnee : p.rightKnee) ?? [k * 0.12, 0, 1]);
    const [u, f] = this.reach(from, to, S.distanceTo(E), E.distanceTo(H), hint);
    const fwd = hint.clone().addScaledVector(u, -hint.dot(u)).normalize();
    const uq = this.frame(E.clone().sub(S), Z, u, fwd); this.aim(n('upperleg01'), uq, 'root'); this.aim(n('upperleg02'), uq.clone(), n('upperleg01'));
    const fq = this.frame(H.clone().sub(E), Z, f, fwd.lengthSq() ? hint.clone().addScaledVector(f, -hint.dot(f)).normalize() : Z); this.aim(n('lowerleg01'), fq, n('upperleg02')); this.aim(n('lowerleg02'), fq.clone(), n('lowerleg01'));
    const flat = new THREE.Vector3(hint.x, 0, hint.z).normalize();
    const yaw = new THREE.Quaternion().setFromUnitVectors(Z, flat);
    this.aim(n('foot'), yaw.multiply(new THREE.Quaternion().setFromAxisAngle(Y, k * 0.08)), n('lowerleg02'));
  }

  /** World position of a joint after posing, for putting things in hands. */
  world(n: string, out = new THREE.Vector3()): THREE.Vector3 { this.root.updateMatrixWorld(true); return out.setFromMatrixPosition(this.bones[n]!.matrixWorld); }
  /** Board-space point as this actor's own metres, for hands. Root must not be scaled. */
  local(x: number, y: number, z: number): V3 { this.root.updateMatrixWorld(true); const p = this.root.worldToLocal(new THREE.Vector3(x, y, z)); return [p.x, p.y, p.z]; }
  /**
   * Where the wrist must go so that the palm closes round `at` (actor space): the way to give a hand something to hold.
   * depth = distance from the palm to the middle of the thing, along = from the wrist toward the fingers.
   */
  wristFor(at: V3, point: V3, palm: V3, depth = 0.035, along = 0.085): V3 {
    const p = v(point).normalize(), n = v(palm); n.addScaledVector(p, -n.dot(p)).normalize();
    return [at[0] - p.x * along - n.x * depth, at[1] - p.y * along - n.y * depth, at[2] - p.z * along - n.z * depth];
  }
  /** The mouth in board space, after posing. */
  mouth(out = new THREE.Vector3()): THREE.Vector3 { this.root.updateMatrixWorld(true); return out.set(0, 0.015, 0.105).applyMatrix4(this.bones['head']!.matrixWorld); }
  /** Hangs a prop from a joint. Offset in the joint's rest frame (actor axes). */
  hold(n: string, prop: THREE.Object3D, offset: V3 = [0, 0, 0]): void { prop.position.set(...offset); this.bones[n]!.add(prop); }
}

/**
 * People who have gone home. The rooms were too full to look at anything; the few who stay get the attention. Their parts in the code are played by
 * a figure nobody can see, so whatever leans on them still stands.
 */
export const GONE: Record<string, { people: string[]; jokes: string[] }> = {
  bar: { people: ['customer', 'darter', 'nana', 'bartender', 'rolf', 'paula', 'ines'], jokes: ['dart-ceiling', 'crooked-picture', 'pint-slide'] },
  hall: { people: ['rolf', 'paula', 'bert', 'tom', 'lena', 'ines', 'otis', 'rosa', 'dev', 'jan', 'theo', 'olga', 'walt', 'gus', 'referee', 'hall-caretaker', 'hall-organiser', 'hall-girl'], jokes: ['nap', 'urn', 'referee-cheek', 'cookies'] },
  cafe: { people: ['waiter', 'theo', 'nadia', 'emil', 'hugo', 'chessman', 'mira', 'kofi', 'sol', 'greta'], jokes: ['chess-dog', 'missing-bishop', 'waiter-stack', 'rulebook', 'lost-die', 'window-mirror', 'more-foam', 'everybody-stops'] },
  kitchen: { people: ['grandma', 'pip', 'opa'], jokes: ['grandma-pie', 'fridge-drawing', 'pot-lid'] }, cottage: { people: ['wader', 'lake-angler', 'lake-boy', 'lake-swimmer', 'rolf', 'otis', 'paula', 'bert'], jokes: ['raccoon-window', 'goose-block', 'flare-up'] },
};
export const gone = (env: string, file: string) => !!GONE[env]?.people.includes(file.split('/').pop()!.replace(/-low$/, ''));
export async function ghost(kit: Kit, name: string): Promise<Actor> {
  const g = await kit.glb('models/rooms/common/people/bartender-low.glb'), out: THREE.Object3D[] = []; g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o); }); for (const o of out) o.removeFromParent();
  const a = new Actor(name, g.scene); a.absent = true; return a;
}

/** Linear blend of two poses (numbers and vectors); missing values fall back to the other pose. */
export function blend(a: ActorPose, b: ActorPose, k: number): ActorPose {
  if (k <= 0) return a; if (k >= 1) return b;
  const out: Record<string, unknown> = { ...a };
  for (const [key, bv] of Object.entries(b)) {
    const av = (a as Record<string, unknown>)[key];
    if (av === undefined) out[key] = bv;
    else if (typeof bv === 'number') out[key] = (av as number) + (bv - (av as number)) * k;
    else out[key] = (bv as number[]).map((x, i) => ((av as number[])[i] ?? 0) + (x - ((av as number[])[i] ?? 0)) * k);
  }
  return out as ActorPose;
}

/** name = file in models/rooms/common/people. cube = light where they stand (tools/blender/rooms-a, `probes`). */
export async function loadActor(kit: Kit, name: string, cube?: AmbientCube, env = ''): Promise<Actor> {
  if (gone(env, name)) return ghost(kit, name);
  const g = await kit.glb(`models/rooms/common/people/${name}${kit.high ? '' : '-low'}.glb`);
  if (cube) kit.ambient(g.scene, cube, 0.5);
  return new Actor(name, g.scene);
}
