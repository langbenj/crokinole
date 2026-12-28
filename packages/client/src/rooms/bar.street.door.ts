/**
 * The bar's front door, in the right-hand corner by the window. The painted wall gets a real hole there, behind it a small lobby,
 * in front a real door that opens outward: pull from the street, push from the bar. Guests come in wet, sit at the window, leave.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RoomCtx } from './index.ts';
import type { BarShared } from './bar.shared.ts';
import { FLOOR, type AmbientCube } from './kit.ts';
import { contact } from './beast.ts';
import { Person, wander } from './life.ts';
import type { ActorPose } from './people.ts';
import { smooth } from './gags.ts';
import type { Umbrella } from './bar.street.things.ts';
import { seeded, type Outsider } from './bar.street.world.ts';

/** Hinge at the far side, handle toward the middle of the room. */
export const DOOR = { x: 3.215, z0: -3.86, z1: -3.02, h: 2.03, handle: { x: 3.215, y: FLOOR + 1.02, z: -3.095 }, mat: { x: 2.72, z: -3.28 }, out: { x: 4.9, z: -3.4 } };
const W = DOOR.z1 - DOOR.z0;

/** A board cut from the door's picture: u, v = its lower-left corner in the picture, metres. */
function board(w: number, h: number, d: number, x: number, y: number, z: number, u: number, v: number, turn = false): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(d, h, w).translate(x, y, z), p = g.getAttribute('position'), uv = g.getAttribute('uv'), n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) { const a = p.getZ(i) - (z - w / 2), b = p.getY(i) - (y - h / 2), c = Math.abs(n.getX(i)) < 0.5 ? 0.01 : 0; uv.setXY(i, Math.min(1, (u + (turn ? b : a) + c) / 0.84), Math.min(1, (v + (turn ? a : b)) / 2.03)); }
  return g;
}

export class Door {
  readonly leaf = new THREE.Group(); private readonly bell = new THREE.Group(); private readonly group = new THREE.Group();
  /** 0 shut .. 1.35 wide open; a little below 0 when somebody leans on it the wrong way. */
  angle = 0; private to = 0; private ring = 0; private readonly holes: { m: THREE.ShaderMaterial; was: string }[] = [];
  constructor(ctx: RoomCtx, shared: BarShared, tex: THREE.Texture) {
    const { root, kit } = ctx, cut = `if (vW.x > 3.12 && vW.y > ${(FLOOR + 0.006).toFixed(3)} && vW.z > ${DOOR.z0.toFixed(3)} && vW.z < ${(DOOR.z1 + 0.09).toFixed(3)} && vW.y < ${(FLOOR + DOOR.h).toFixed(3)} && (vW.z < ${DOOR.z1.toFixed(3)} || vW.x < 3.246)) discard;`;
    for (const n of ['near-shell', 'near-small']) { const m = (root.getObjectByName(n) as THREE.Mesh | undefined)?.material as THREE.ShaderMaterial | undefined; if (!m) continue; this.holes.push({ m, was: m.fragmentShader }); m.fragmentShader = m.fragmentShader.replace('void main(){', `void main(){ ${cut}`); m.needsUpdate = true; }
    const wood = kit.keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, color: 0xffffff })); wood.color.setRGB(1.5, 1.12, 0.86);
    const H = FLOOR, b = board, parts = [ // the leaf, hinge at its own origin, running along +z
      b(0.13, 2.02, 0.042, 0, 1.015, 0.065, 0, 0), b(0.13, 2.02, 0.042, 0, 1.015, W - 0.065, 0.71, 0), b(W - 0.26, 0.22, 0.040, 0, 0.115, W / 2, 0.13, 0), b(W - 0.26, 0.12, 0.040, 0, 0.92, W / 2, 0.13, 0.86), b(W - 0.26, 0.16, 0.040, 0, 1.945, W / 2, 0.13, 1.87), b(W - 0.26, 0.64, 0.018, 0, 0.54, W / 2, 0.13, 0.22),
      b(W - 0.30, 0.5, 0.034, 0, 0.54, W / 2, 0.19, 0.28), b(0.018, 0.89, 0.034, 0, 1.425, 0.139, 0.02, 0.9), b(0.018, 0.89, 0.034, 0, 1.425, W - 0.139, 0.02, 0.9)];
    const trim = [b(0.09, 2.12, 0.09, 3.215, H + 1.06, DOOR.z1 + 0.045, 0.02, 0.2), b(0.09, 2.12, 0.09, 3.215, H + 1.06, DOOR.z0 - 0.045, 0.02, 0.2), b(W + 0.18, 0.09, 0.09, 3.215, H + 2.075, (DOOR.z0 + DOOR.z1) / 2, 0.02, 0.2, true), b(W + 0.24, 0.03, 0.11, 3.205, H + 2.13, (DOOR.z0 + DOOR.z1) / 2, 0.02, 0.2, true),
      b(0.04, 2.03, 0.10, 3.27, H + 1.015, DOOR.z1 + 0.018, 0.02, 0.2), b(0.04, 2.03, 0.10, 3.27, H + 1.015, DOOR.z0 - 0.018, 0.02, 0.2), b(W, 0.02, 0.12, 3.27, H + 0.01, (DOOR.z0 + DOOR.z1) / 2, 0.02, 0.2, true)];
    // the lobby: panelling, plaster, a wet floor, a lamp out of sight
    const Lx = 2.6, x = 3.27 + Lx / 2, zb = -4.18, zf = -2.7, lampAt = new THREE.Vector3(3.95, H + 1.95, zb + 0.12), q = new THREE.Vector3();
    const lobby = (c: number, g: THREE.BufferGeometry) => { const v = g.getAttribute('position'), n = v.count, col = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const d = q.fromBufferAttribute(v, i).distanceTo(lampAt); col.clone().multiplyScalar(0.22 + 1.5 / (1 + 3.2 * d * d)).toArray(a, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const plane = (w: number, h: number, rx: number, ry: number, px: number, py: number, pz: number) => new THREE.PlaneGeometry(w, h, 14, 10).rotateX(rx).rotateY(ry).translate(px, py, pz);
    const walls = [lobby(0x9a7448, plane(Lx, 1.45, 0, 0, x, H + 1.78, zb)), lobby(0x4a2917, plane(Lx, 1.05, 0, 0, x, H + 0.525, zb + 0.004)), lobby(0x6b3f22, new THREE.BoxGeometry(Lx, 0.05, 0.05, 14).translate(x, H + 1.07, zb + 0.02)), lobby(0x3a2416, plane(Lx, zf - zb, -Math.PI / 2, 0, x, H + 0.002, (zb + zf) / 2)), lobby(0x6b4f33, plane(Lx, zf - zb, Math.PI / 2, 0, x, H + 2.5, (zb + zf) / 2)), lobby(0x9a7448, plane(Lx, 2.5, 0, Math.PI, x, H + 1.25, zf)), lobby(0x7a5a38, plane(zf - zb, 2.5, 0, -Math.PI / 2, 3.27 + Lx, H + 1.25, (zb + zf) / 2)),
      ...[3.55, 3.75, 3.95, 4.15].map((k) => lobby(0x4a2917, new THREE.BoxGeometry(0.03, 0.9, 0.012).translate(k, H + 0.55, zb + 0.01))), lobby(0x20140c, new THREE.BoxGeometry(0.42, 0.56, 0.02).translate(3.62, H + 1.62, zb + 0.012)), lobby(0xb9a888, new THREE.BoxGeometry(0.35, 0.49, 0.02).translate(3.62, H + 1.62, zb + 0.016)), lobby(0x3c5a5a, new THREE.BoxGeometry(0.25, 0.28, 0.02).translate(3.62, H + 1.67, zb + 0.018))];
    const cube = shared.light(2.6, -3.2, 1.0), lob: AmbientCube = [[0.55, 0.36, 0.18], [0.35, 0.21, 0.10], [0.75, 0.50, 0.26], [0.15, 0.08, 0.04], [0.55, 0.35, 0.17], [0.4, 0.25, 0.12]];
    const frame = new THREE.Mesh(kit.keep(mergeGeometries(trim)!), wood), inside = new THREE.Mesh(kit.keep(mergeGeometries(walls.map((g) => (g.index ? g.toNonIndexed() : g)))!), kit.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })));
    const sconce = new THREE.Mesh(kit.keep(new THREE.SphereGeometry(0.06, 16, 12).scale(1, 1.25, 1).translate(lampAt.x, lampAt.y, lampAt.z)), kit.keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, 0.9) })));
    const door = new THREE.Mesh(kit.keep(mergeGeometries(parts)!), wood), brass = kit.keep(new THREE.MeshStandardMaterial({ color: 0xe0a848, metalness: 0.25, roughness: 0.25 }));
    const pull = (s: number) => [new THREE.CylinderGeometry(0.011, 0.011, 0.30, 12).translate(s * 0.062, 1.02, W - 0.075), ...[-0.12, 0.12].map((q) => new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8).rotateZ(Math.PI / 2).translate(s * 0.04, 1.02 + q, W - 0.075))];
    const metal = new THREE.Mesh(kit.keep(mergeGeometries([...pull(1), ...pull(-1), new THREE.BoxGeometry(0.046, 0.14, W - 0.05).translate(0, 0.10, W / 2)])!), brass);
    const pane = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(W - 0.26, 0.89).rotateY(-Math.PI / 2).translate(0, 1.425, W / 2)), kit.keep(new THREE.MeshStandardMaterial({ color: 0x8fa0a8, transparent: true, opacity: 0.10, roughness: 0.08, side: THREE.DoubleSide, depthWrite: false })));
    this.leaf.add(door, metal, pane); this.leaf.position.set(DOOR.x + 0.022, FLOOR, DOOR.z0);
    // the bell on its spring above the door
    this.bell.add(new THREE.Mesh(kit.keep(mergeGeometries([new THREE.SphereGeometry(0.026, 14, 10, 0, 6.3, 0, 1.75).translate(0, -0.085, 0), new THREE.CylinderGeometry(0.003, 0.003, 0.08, 6).translate(0, -0.03, 0)].map((g) => g.toNonIndexed()))!), brass)); this.bell.position.set(3.15, FLOOR + 2.10, DOOR.z1 - 0.12);
    this.group.add(frame, this.leaf, this.bell); const set = (o: THREE.Object3D, c: AmbientCube, s: number) => kit.ambient(o, c, s); set(this.group, cube, 0.6); set(inside, lob, 0.3); this.group.add(inside, sconce); this.group.name = 'door'; root.add(this.group);
  }
  open(on: boolean): void { this.to = on ? 1.35 : 0; if (on) this.ring = 1; }
  shake(k: number): void { this.ring = Math.max(this.ring, k); }
  /** Straight to an angle, for gags. */
  set(a: number): void { this.angle = this.to = a; this.leaf.rotation.y = a; }
  update(dt: number, t: number): void {
    const d = this.to - this.angle; this.angle += d * (1 - Math.exp(-dt * (this.to ? 4.2 : 2.6))); if (Math.abs(d) < 0.004) this.angle = this.to; this.leaf.rotation.y = this.angle;
    this.ring = Math.max(0, this.ring - dt * 0.55); this.bell.rotation.set(0.5 * this.ring ** 1.5 * Math.sin(t * 21), 0, 0.35 * this.ring ** 1.5 * Math.sin(t * 17));
  }
  dispose(): void { this.group.removeFromParent(); for (const { m, was } of this.holes) { m.fragmentShader = was; m.needsUpdate = true; } }
}

/** Do people come in off the street? Not any more: the room belongs to those who are in it. */
const GUESTS = false as boolean;
/** The stool under the right end of the window. He sits with the window at his side, an elbow on the shelf, the room before him. */
export const STOOL = { x: 2.62, z: -3.66, yaw: -1.15, h: 0.74, rung: 0.27 };
const ROUND: [number, number][] = [[2.36, -3.30]];
/** Off if ever furniture stands between the door and the window (strip x 2.2..3.2, z -3.75..-3.05). */
export const WAY_IN = { free: true };
/** The way in is free: no furniture there, and nobody standing in it. mine = people who may be there. */
export function wayIn(root: THREE.Object3D, mine: (o: THREE.Object3D) => boolean): boolean {
  return WAY_IN.free && !root.children.some((o) => o.name.startsWith('actor-') && o.visible && !mine(o) && o.position.x > 2.15 && o.position.x < 3.3 && o.position.z > -3.85 && o.position.z < -2.95);
}

/** Somebody from the street who is in the bar right now. */
export class Guest {
  person: Person | null = null; who: Outsider | null = null; private u: Umbrella | null = null; private phase = ''; private off: (() => void)[] = []; private shadow: THREE.Mesh; private cool = 12; private readonly rnd = seeded(777); private shaking = 0;
  constructor(private readonly ctx: RoomCtx, private readonly shared: BarShared, private readonly door: Door, private readonly spray: (from: THREE.Vector3, k: number) => void, private readonly back: (o: Outsider, u: Umbrella | null) => void) {
    this.shadow = contact(ctx.kit, 0.75, 0.62, 0.5); this.off.push(shared.bus.on('cue', ({ kind }) => { if (this.phase === 'sits' || this.phase === 'in') this.person?.react(kind); }));
  }
  get here(): boolean { return !!this.person; }
  /** May he come in? Takes the door and the stool. */
  admit(o: Outsider, u: Umbrella | null): boolean {
    if (!GUESTS) return false;
    if (this.person || this.cool > 0 || !wayIn(this.ctx.root, (q) => q === o.actor.root) || !this.shared.busy.claim('guest', [o.name, 'door', 'stool-window'])) return false;
    const { root } = this.ctx; this.who = o; this.u = u; o.show(true); root.add(o.actor.root); o.cube(this.shared.light(2.5, -3.3, 1.65)); o.actor.root.position.y = FLOOR; o.actor.root.add(this.shadow);
    if (u) { root.add(u.root); u.root.visible = true; u.shape(0, 0, 1); }
    const p = (this.person = new Person(o.actor, { x: DOOR.out.x, z: DOOR.out.z, yaw: -Math.PI / 2 }, 3 + Math.floor(this.rnd() * 50))), b = this.shared.busy; this.phase = 'comes';
    const stood = p.stood(STOOL), stay = 28 + this.rnd() * 45;
    p.walk({ to: { x: 3.95, z: -3.04, yaw: -2.0 }, speed: 1.15 }).next(() => { this.door.open(true); this.shared.bus.emit('door', { who: o.name, way: 'in' }); }).wait(0.75)
      .walk({ via: [[3.45, -3.42]], to: { ...DOOR.mat, yaw: -1.5 }, speed: 0.95 }).next(() => { this.phase = 'in'; this.door.open(false); })
      .perform(2.1, (q, t) => ({ ...DOOR.mat, yaw: -1.5, pose: this.shiver(p, q, t) }))
      .next(() => { b.release('guest'); b.claim('guest', [o.name, 'stool-window']); })
      .walk({ via: ROUND, to: { x: stood.x, z: stood.z, yaw: STOOL.yaw }, speed: 0.8 }).sit(STOOL).next(() => { this.phase = 'sits'; }).wait(stay, (q, t) => this.sits(p, q, t));
    p.idle = (me) => this.leave(me); return true;
  }
  /** He has seen enough: out again, as soon as the door is free. */
  private leave(p: Person): void {
    if (this.phase !== 'sits') return; const b = this.shared.busy;
    if (!b.claim('guest-out', ['door'])) { p.wait(3, (q, t) => this.sits(p, q, t)); return; }
    p.rise().next(() => { this.phase = 'goes'; }).walk({ via: ROUND, to: { x: 2.83, z: -3.30, yaw: Math.PI / 2 }, speed: 0.85 }).next(() => { this.door.open(true); this.shared.bus.emit('door', { who: this.who!.name, way: 'out' }); })
      .perform(0.5, (q) => ({ x: 2.83, z: -3.30, yaw: Math.PI / 2, pose: { ...p.stands(q), leftHand: p.own(3.18, FLOOR + 1.05, -3.12, { x: 2.83, z: -3.3, yaw: Math.PI / 2 }), leftPoint: [0, 1, 0.4], leftPalm: [0, 0, 1], leftGrip: 0.1 } }))
      .walk({ via: [[3.5, -3.42]], to: { ...DOOR.out, yaw: Math.PI / 2 }, speed: 1.05 }).next(() => this.gone());
  }
  private gone(): void {
    const o = this.who!, u = this.u; this.door.open(false); this.shared.busy.release('guest'); this.shared.busy.release('guest-out'); this.shadow.removeFromParent(); this.person = null; this.who = null; this.phase = ''; this.cool = 14 + this.rnd() * 25; o.show(false); this.back(o, u);
  }
  /** Shakes off the rain: shoulders first, then the whole man, then the umbrella. */
  private shiver(p: Person, q: number, t: number): ActorPose {
    const k = smooth(q / 0.25) * (1 - smooth((q - 1.0) / 0.35)), j = Math.sin(q * 34) * k, m = smooth((q - 1.05) / 0.25) * (1 - smooth((q - 1.8) / 0.3)), s = p.stands(t); this.shaking = Math.max(k, m);
    return { ...s, twist: 0.30 * j, turn: 0.08 * j, tip: 0.02 * j, bend: 0.18 * k + 0.12 * m, shrug: 0.5 * k, look: [-0.25 * j, 0.25 * k + 0.35 * m, 0.1 * j], leftHand: [0.30 + 0.03 * j, p.hip * 1.02, 0.16 + 0.05 * k], rightHand: [-0.30, p.hip * (0.98 + 0.07 * m * Math.sin(q * 23)), 0.12 + 0.18 * m] };
  }
  private sits(p: Person, q: number, t: number): ActorPose {
    const s = p.sits(t), out = smooth(wander(t, 5, 0.06) * 3), l = p.own(2.42, FLOOR + 1.10, -3.86, STOOL); // now the street, now the room; an elbow on the window shelf
    return { ...s, rightHand: l, rightPoint: [0.3, -0.1, 1], rightPalm: [0, -1, 0], rightElbow: [-1, -0.4, -0.3], look: [-1.0 * out + (s.look?.[0] ?? 0) * (1 - out) + 0.15, 0.1 - 0.05 * out, 0.05] };
  }
  private readonly v = new THREE.Vector3();
  update(dt: number, t: number): void {
    this.cool -= dt; const p = this.person, o = this.who; if (!p || !o) return; this.shaking = 0; p.update(dt, t); if (!this.person) return;
    if (this.shaking > 0.5) this.spray(o.actor.world('spine01', this.v).clone(), this.shaking);
    if (this.phase === 'goes' && o.actor.root.position.x > 3.2) this.door.open(o.actor.root.position.x < 4.25);
    if (this.u) { const r = this.u.root; if (this.phase === 'sits') { r.position.set(3.10, FLOOR + 0.80, -3.90); r.rotation.set(0.14, 0, Math.PI - 0.10); } else { o.actor.world('finger3-1_R', r.position); r.rotation.set(Math.PI - 0.35, o.actor.root.rotation.y, 0, 'YXZ'); } }
  }
  dispose(): void { for (const f of this.off) f(); }
}
