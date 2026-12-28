/**
 * The street outside the bar: a wet road at night, shop fronts, traffic, people hurrying home. A scene of its own, seen only
 * through the panes (bar.street.glass.ts). Same axes and metres as the room; the pavement lies half a metre above the bar's floor.
 */
import * as THREE from 'three';
import { FLOOR, type AmbientCube, type Kit } from './kit.ts';
import { Actor, blend, type ActorPose } from './people.ts';
import type { Busy } from './gags.ts';
import { smooth } from './gags.ts';
import { Walker } from './bar.street.walk.ts';
import { bicycle, bus, car, umbrella, type Umbrella, type Vehicle } from './bar.street.things.ts';

export const PAVE = FLOOR + 0.5, KERB = -6.9, ROAD = PAVE - 0.12, FAR_KERB = -14.9, FACADE = -17.75;
const NEAR_LANE = -9.0, FAR_LANE = -12.7;
const DIR = 'models/rooms/bar/';
/** Light on people on our pavement: the bar's window in front of them, shop windows behind, a lamp above. +x -x +y -y +z -z */
const OUT: AmbientCube = [[0.30, 0.22, 0.155], [0.30, 0.22, 0.155], [0.36, 0.31, 0.25], [0.12, 0.085, 0.055], [0.62, 0.40, 0.22], [0.34, 0.235, 0.13]];
const FARC: AmbientCube = [[0.24, 0.18, 0.12], [0.24, 0.18, 0.12], [0.34, 0.27, 0.19], [0.12, 0.09, 0.06], [0.10, 0.085, 0.08], [0.85, 0.60, 0.33]];

export interface Outsider { name: string; actor: Actor; walker: Walker; light(gain: number, far?: number): void; /** Light of another place, for when he is indoors. */ cube(c: AmbientCube): void; pose(p: ActorPose): void; show(on: boolean): void }
export type Rnd = () => number;
export const seeded = (s: number): Rnd => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const NOISE = `float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }`;
const SHOP = `uniform sampler2D shops; uniform float flash;
vec3 shop(vec2 p, float l){ vec2 u = vec2(p.x / 21.7, p.y / 7.6); vec3 c = texture2D(shops, vec2(u.x, clamp(u.y, .004, .98)), l).rgb; c *= .20 + .55 * smoothstep(.6, 1., max(c.r, c.g)); c *= smoothstep(7.7, 5.6, p.y); return c + flash * (vec3(.16, .19, .27) + c * 1.2); }`;

export class Street {
  readonly scene = new THREE.Scene();
  readonly people = new Map<string, Outsider>();
  readonly flash = { value: 0 }; private readonly time = { value: 0 };
  private readonly lamps = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 99, 1)); private readonly lampC = Array.from({ length: 6 }, () => new THREE.Vector3());
  private readonly rnd = seeded(4711);
  private readonly traffic: { v: Vehicle; near: boolean; x: number; speed: number; on: boolean; big: boolean }[] = [];
  private carWait = 1.5; private busWait = 14; private strike = 25; private bolt: number[] = []; t = 0;
  /** Wind along the street, -1..1; gags may push it. */
  wind = 0; gust = 0; /** No new cars while somebody needs the road. */ closed = false;
  /** Is our half of the road empty? */
  get clear(): boolean { return !this.traffic.some((c) => c.on && c.near && c.x < 9); }
  bike!: ReturnType<typeof bicycle>;

  private constructor(readonly kit: Kit, readonly busy: Busy) { this.scene.name = 'street'; this.scene.background = new THREE.Color(0.006, 0.008, 0.014); }

  static async make(kit: Kit, busy: Busy): Promise<Street> {
    const s = new Street(kit, busy), { scene } = s;
    const shops = await kit.texture(`${DIR}street-facade${kit.high ? '' : '-low'}.webp`, { flipY: true }); shops.wrapS = THREE.MirroredRepeatWrapping;
    // reflections for wet coats and car paint: warm shop light in a band, dark sky, dark road
    const env = kit.plainEnvironment(0x0a0e18, 0x050403), px = (env.image as { data: Float32Array }).data; for (let y = 6; y < 10; y++) for (let x = 0; x < 32; x++) { const k = (0.35 + 0.65 * Math.abs(Math.sin(x * 2.1))) * (y === 7 || y === 8 ? 1 : 0.35); px.set([1.5 * k, 0.95 * k, 0.45 * k, 1], (y * 32 + x) * 4); }
    scene.environment = kit.keep(env);
    const near = new THREE.PointLight(0xffd9a0, 26, 14, 2); near.position.set(-1.6, PAVE + 3.4, -6.4); const far = new THREE.PointLight(0xffd9a0, 30, 16, 2); far.position.set(6.6, PAVE + 3.5, -15.2); scene.add(near, far);
    const wall = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(80, 7.6).translate(5, 3.8, 0)), kit.keep(new THREE.ShaderMaterial({ uniforms: { shops: { value: shops }, flash: s.flash }, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 p; ${SHOP} void main(){ gl_FragColor = vec4(shop(p.xy, 0.), 1.); }` }))); wall.position.set(0, PAVE, FACADE); scene.add(wall);
    const ground = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(80, 13.6).rotateX(-Math.PI / 2)), kit.keep(new THREE.ShaderMaterial({
      uniforms: { shops: { value: shops }, flash: s.flash, t: s.time, lamp: { value: s.lamps }, lampC: { value: s.lampC }, eye: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec3 w; void main(){ vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
      fragmentShader: `varying vec3 w; uniform float t; uniform vec4 lamp[6]; uniform vec3 lampC[6]; ${NOISE} ${SHOP}
vec2 rings(vec2 p){ vec2 o = vec2(0.); for (int k = 0; k < 2; k++) { vec2 g = p * 3.1 + float(k) * 5.7, i = floor(g), f = fract(g) - .5; float r = h1(i + float(k) * 13.), a = fract(t * 1.3 + r); vec2 d = f - (vec2(h1(i + 3.), h1(i + 7.)) - .5) * .5; float l = length(d); o += d / max(l, .01) * sin((l - a * .45) * 60.) * smoothstep(.07, .0, abs(l - a * .45)) * (1. - a); } return o; }
void main(){
  bool road = w.z < ${KERB.toFixed(1)} && w.z > ${FAR_KERB.toFixed(1)}; float pool = smoothstep(.42, .72, n2(w.xz * vec2(.55, 1.1)) * .7 + n2(w.xz * 2.7) * .3);
  vec3 v = normalize(w - cameraPosition); float rough = mix(.11, .028, pool);
  vec2 e = (vec2(n2(w.xz * 31.), n2(w.xz * 31. + 9.)) - .5) * rough * .8 + rings(w.xz) * .02 * pool; vec3 n = normalize(vec3(e.x, 1., e.y)), r = reflect(v, n); r.y = abs(r.y);
  float F = .05 + .95 * pow(1. - max(dot(-v, n), 0.), 5.); F *= mix(.55, 1., pool);
  vec3 alb = road ? vec3(.030, .029, .030) : vec3(.075, .058, .046) * (.8 + .4 * step(.04, fract(w.x * .8)) * step(.04, fract(w.z * 1.1))); if (road) { float m = smoothstep(.09, .05, abs(w.z + 10.95)) ; alb = mix(alb, vec3(.34, .22, .05), m * (.5 + .5 * n2(w.xz * 9.))); }
  vec3 lit = vec3(.55, .36, .20) * (.25 + 1.1 * smoothstep(-8., -4.5, w.z) + 1.3 * smoothstep(-13.5, -17., w.z)) + flash * vec3(2.2, 2.5, 3.2); vec3 c = alb * lit;
  vec3 refl = vec3(0.);
  if (r.z < -.02) { float k = (${FACADE.toFixed(2)} - w.z) / r.z; vec3 hit = w + r * k; float sp = rough * k * 1.6; for (int i = 0; i < 6; i++) { float a = (float(i) - 2.5) / 2.5; refl += shop(vec2(hit.x + a * sp * .12, abs(hit.y - ${PAVE.toFixed(3)} + a * sp)), 1. + 26. * rough); } refl /= 6.; }
  for (int i = 0; i < 6; i++) { float dz = lamp[i].z - w.z; if (dz * r.z <= 0.) continue; vec3 h = w + r * (dz / r.z); float far = length(h - w); float sx = lamp[i].w + rough * far * .35, sy = lamp[i].w + rough * far * 2.4; vec2 d = vec2(h.x - lamp[i].x, h.y - lamp[i].y) / vec2(sx, sy); refl += lampC[i] * exp(-dot(d, d)) * lamp[i].w / sx; vec2 q = (w.xz - lamp[i].xz); c += alb * lampC[i] * .9 / (1. + dot(q, q) * 1.4); }
  gl_FragColor = vec4(c + refl * F, 1.); }`,
    }))); ground.position.set(5, ROAD, -10.95); scene.add(ground);
    const slab = (z0: number, z1: number) => { const m = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(80, z0 - z1).rotateX(-Math.PI / 2)), ground.material as THREE.Material); m.position.set(5, PAVE, (z0 + z1) / 2); scene.add(m); const k = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(80, 0.13)), kit.keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.035, 0.028, 0.02) }))); k.position.set(5, ROAD + 0.06, z1 < -12 ? z0 + 0.001 : z1); scene.add(k); }; slab(-4.25, KERB); slab(FAR_KERB, FACADE);
    // falling rain: three sheets at different depths, brighter near the lamps
    for (const [z, k] of [[-5.5, 0.5], [-8, 0.8], [-13, 1.2]] as const) {
      const m = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(26, 7)), kit.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: s.time, k: { value: k }, flash: s.flash }, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 p; uniform float t, k, flash; ${NOISE}
void main(){ float a = 0.; for (int i = 0; i < 2; i++) { vec2 q = p / k; q.x += q.y * .06 + float(i) * 3.3; float c = floor(q.x * 60.), r = h1(vec2(c, float(i))); float y = q.y * .55 + t * (4.2 + 1.5 * r) / k + r * 9.; float f = fract(y); a += smoothstep(.36, .0, abs(fract(q.x * 60.) - .5)) * smoothstep(.0, .06, f) * smoothstep(.13, .06, f) * step(.55, h1(vec2(c, floor(y)))); }
  vec2 l = p - vec2(6.6 - 5., .5); gl_FragColor = vec4(vec3(1., .86, .66) * a * (.016 + .11 * exp(-dot(l, l) * .3) + flash * .3), 1.); }` }))); m.position.set(5, PAVE + 3, z); m.renderOrder = 5; scene.add(m);
    }
    for (const [c, k] of [[0x20262c, 'saloon'], [0x5a5d5e, 'van'], [0x3d0d0c, 'saloon']] as const) s.vehicle(car(kit, c, k), false);
    s.vehicle(await bus(kit), true);
    // two that stay parked across the road
    for (const [c, x, k] of [[0x2b3a35, 5.4, 'saloon'], [0x1b2230, 12.4, 'van']] as const) { const v = car(kit, c, k, true); v.root.position.set(x, ROAD, FAR_KERB + 1.1); v.root.rotation.y = Math.PI; scene.add(v.root); }
    s.bike = bicycle(kit); s.bike.root.visible = false; scene.add(s.bike.root);
    return s;
  }

  private vehicle(v: Vehicle, big: boolean) { v.root.visible = false; this.scene.add(v.root); this.traffic.push({ v, near: true, x: 99, speed: 6, on: false, big }); }

  async person(name: string, file = name): Promise<Outsider> {
    const g = await this.kit.glb(`${DIR}${file}${this.kit.high ? '' : '-low'}.glb`), v = this.kit.ambient(g.scene, OUT, 0.55), actor = new Actor(name, g.scene); this.scene.add(actor.root); actor.root.visible = false;
    const o: Outsider = { name, actor, walker: new Walker(actor), pose: (p) => actor.pose(p), show: (on) => { actor.root.visible = on; }, cube: (c) => { for (let i = 0; i < 6; i++) v[i]!.set(...c[i]!); },
      light: (gain, far = 0) => { for (let i = 0; i < 6; i++) for (const [j, k] of (['x', 'y', 'z'] as const).entries()) v[i]![k] = ((OUT[i]![j]! * (1 - far) + FARC[i]![j]! * far) * gain) + this.flash.value * [0.5, 0.58, 0.8][j]!; } };
    this.people.set(name, o); return o;
  }

  /** Is a car's beam on this spot? Extra light 0..1.5 */
  beam(x: number, z: number): number { let b = 0; for (const c of this.traffic) if (c.on) { const s = c.near ? 1 : -1, d = (x - (c.x + s * 2.4)) * s, dz = Math.abs(z - (c.near ? NEAR_LANE : FAR_LANE)); if (d > -0.5) b += 1.3 * Math.exp(-((d - 2.5) ** 2) / 14) * Math.exp(-dz * 0.28); } return b; }

  /** Sends the bus through now. Returns seconds until its middle is level with x. */
  callBus(x = 2): number { const b = this.traffic.find((c) => c.big)!; if (!b.on) { for (const c of this.traffic) if (c.on && c.near && !c.big) c.speed = Math.max(c.speed, 9); this.launch(b, true, -20 - (this.traffic.some((c) => c.on && c.near && !c.big && c.x < -4) ? 5 : 0), 6.5); } return (x - b.x) / b.speed; }
  private launch(c: (typeof this.traffic)[number], near: boolean, x: number, speed: number) { c.on = true; c.near = near; c.x = x; c.speed = speed; c.v.root.visible = true; }

  update(dt: number, t: number, calm: boolean): void {
    this.t = t; this.time.value = t; const { rnd } = this;
    this.wind = 0.5 * Math.sin(t * 0.31) + 0.3 * Math.sin(t * 0.83 + 2) + this.gust;
    // traffic
    this.carWait -= dt; this.busWait -= dt;
    if (this.closed) { this.carWait = Math.max(this.carWait, 1.5); this.busWait = Math.max(this.busWait, 6); }
    if (this.carWait <= 0) { const free = this.traffic.filter((c) => !c.on && !c.big), near = rnd() < 0.45, c = free[Math.floor(rnd() * free.length)]; if (c && !this.traffic.some((o) => o.on && o.near === near && Math.abs(o.x - (near ? -15 : 27)) < 13)) this.launch(c, near, near ? -15 : 27, 6 + rnd() * 3); this.carWait = (calm ? 5 : 2.2) + rnd() * 6; }
    if (this.busWait <= 0) { this.callBus(); this.busWait = 50 + rnd() * 45; }
    let li = 0; const put = (x: number, y: number, z: number, w: number, r: number, g: number, b: number) => { if (li < 6) { this.lamps[li]!.set(x, y, z, w); this.lampC[li++]!.set(r, g, b); } };
    put(-1.6, PAVE + 3.4, -6.4, 0.2, 9, 7, 4.4);
    for (const c of this.traffic) if (c.on) {
      const s = c.near ? 1 : -1, z = c.near ? NEAR_LANE : FAR_LANE; c.x += s * c.speed * dt; const r = c.v.root; r.position.set(c.x, ROAD + 0.006 * Math.sin(t * 9 + c.speed), z); r.rotation.y = s > 0 ? 0 : Math.PI; for (const w of c.v.wheels) w.rotation.z = -(c.x * s) / 0.33;
      put(c.x + s * c.v.head[0], ROAD + c.v.head[1], z, 0.3, 7, 6.2, 5); put(c.x + s * c.v.tail[0], ROAD + c.v.tail[1], z, 0.28, 3.4, 0.16, 0.08); if (c.big) put(c.x, ROAD + 1.9, z + 1.2, 2.6, 0.8, 0.7, 0.5);
      if (s > 0 ? c.x > 30 : c.x < -17) { c.on = false; r.visible = false; }
    }
    while (li < 6) { this.lamps[li]!.z = 99; this.lampC[li++]!.set(0, 0, 0); }
    // far-off lightning, now and then: two or three flutters
    this.strike -= dt; if (this.strike <= 0) { this.strike = 45 + rnd() * 70; if (!calm) this.lightning(0.5 + rnd() * 0.5); }
    let f = 0; for (const b of this.bolt) { const a = t - b; if (a > 0) f = Math.max(f, Math.exp(-a * 9)); } this.flash.value = f * this.power;
  }
  private power = 1; lightning(power = 1): void { this.power = power; this.bolt = [this.t, this.t + 0.13, this.t + 0.42]; }
}

// ---------------------------------------------------------------- people on their way home

interface Trip { who: Outsider; way: 1 | -1; z: number; x: number; from: number; to: number; speed: number; bike: boolean; far: number }
/** Sends people along the pavements, never the same procession twice. */
export class Passers {
  private trips: Trip[] = []; private wait = 0.6; private last = '';
  readonly brolly = new Map<string, Umbrella>(); private readonly rnd = seeded(90210);
  /** Somebody has walked off to the right along our pavement, where the door is. True if he went in. */
  onExit: ((who: Outsider) => boolean) | null = null;
  constructor(private readonly st: Street, private readonly names: string[]) {}
  /** He comes out of the door and goes on his way. */
  comeOut(who: Outsider): void { if (!this.st.busy.claim(`walk:${who.name}`, [who.name])) return; this.trips.push({ who, way: -1, z: -5.5, from: 6.6, to: -2.6, x: 0, speed: 1.35, bike: false, far: 0 }); }
  give(name: string, u: Umbrella): void { this.brolly.set(name, u); this.st.scene.add(u.root); u.root.visible = false; }
  private start(): void {
    const { rnd, st } = this, quiet = st.t % 53 > 38 /* leave some people for the jokes */, free = this.names.filter((n) => n !== this.last && !(quiet && n !== 'street-bram') && !this.trips.some((t) => t.who.name === n) && st.people.has(n) && st.busy.free([n])); if (!free.length) return;
    const n = free[Math.floor(rnd() * free.length)]!, who = st.people.get(n)!; if (!st.busy.claim(`walk:${n}`, [n])) return; this.last = n;
    const stage = ['street-ada', 'street-kid', 'street-bram', 'street-lena', 'street-push'].some((q) => st.busy.by(q)?.startsWith('gag:')), bike = !stage && n === 'street-ken' && rnd() < 0.45, far = stage || (!bike && rnd() < 0.35) ? 1 : 0, /* a joke has our pavement to itself */ way = rnd() < 0.5 ? 1 : -1, z = bike ? KERB - 0.8 : far ? -15.7 - rnd() : -5.3 - rnd() * 0.5;
    const lo = far ? -6 : -2.6, hi = far ? 17 : bike ? 9 : 6.6; this.trips.push({ who, way, z, from: way > 0 ? lo : hi, to: way > 0 ? hi : lo, x: 0, speed: bike ? 3.6 : 1.25 + rnd() * 0.5, bike, far });
  }
  /** Everybody it moves is off the street. */
  update(dt: number, t: number, calm: boolean): void {
    this.wait -= dt; if (this.wait <= 0) { if (this.trips.length < (calm ? 2 : 3)) this.start(); this.wait = (calm ? 3.5 : 1.4) + this.rnd() * 5; }
    for (const q of [...this.trips]) {
      q.x += q.speed * dt; const { who, st } = this.unpack(q), x = q.from + q.way * q.x, yaw = q.way * Math.PI / 2, a = who.actor, w = who.walker, u = this.brolly.get(who.name); who.show(true);
      if (q.way > 0 ? x > q.to : x < q.to) { who.show(false); if (u) u.root.visible = false; if (q.bike) st.bike.root.visible = false; st.busy.release(`walk:${who.name}`); this.trips.splice(this.trips.indexOf(q), 1); if (q.way > 0 && !q.far && !q.bike) this.onExit?.(who); continue; }
      who.light(1 + 0.9 * st.beam(x, q.z), q.far);
      if (q.bike) { ride(st, who, x, q.z, yaw, q.x); continue; }
      w.place(x, PAVE, q.z, yaw); let p = w.pose(q.x, { hunch: u ? 0.25 : 0.8, stride: 0.92 + 0.12 * q.speed });
      if (u) { p = w.carry(p, 'right'); who.pose(p); hang(u, who, 0.10 * q.way * st.wind - 0.10, q.x, t); }
      else { p.leftHand = [0.17, w.hip * 1.02, 0.10]; p.rightHand = [-0.17, w.hip * 1.02, 0.10]; p.look = [(who.name.length % 2 ? -1 : 1) * q.way * -0.8 * smooth(Math.sin(t * 0.7 + q.speed * 9) * 3 - 1.6), p.look![1], 0]; who.pose(p); } // hands in the pockets; a glance into the bar
      a.root.position.y += 0;
    }
  }
  private unpack(q: Trip) { return { who: q.who, st: this.st }; }
}
const V = new THREE.Vector3();
/** Puts the umbrella into the right hand. tilt = forward lean, radians, in the walker's own direction. */
export function hang(u: Umbrella, who: Outsider, tilt: number, s = 0, t = 0): void {
  who.actor.world('finger3-1_R', V); u.root.visible = true; u.root.position.copy(V); u.root.position.y += 0.03; u.root.rotation.set(tilt + 0.02 * Math.sin(s * 5), who.actor.root.rotation.y, 0.02 * Math.sin(t * 1.7), 'YXZ'); u.shape(0, 0, 0, 0.35 + 0.35 * Math.sin(t * 7));
}
/** On the bicycle, going s metres. */
export function ride(st: Street, who: Outsider, x: number, z: number, yaw: number, s: number, extra: ActorPose = {}, bump = 0): void {
  const b = st.bike, a = s * 1.25, w = who.walker, foot = (side: number): [number, number, number] => { const q = a + (side > 0 ? 0 : Math.PI); return [side * 0.13, 0.30 + 0.17 * Math.cos(q) + 0.05, -0.02 + 0.17 * Math.sin(q) - 0.06]; };
  b.root.visible = true; b.root.position.set(x, ROAD + bump, z); b.root.rotation.set(0, yaw, 0.03 * Math.sin(a), 'YXZ'); b.crank.rotation.x = a; for (const q of b.wheels) q.rotation.x = s / 0.34;
  w.place(x, ROAD + bump, z, yaw); who.show(true);
  who.pose(blend({ hips: [0.015 * Math.sin(a), b.saddle + 0.09, -0.2], lean: 0.42, bend: 0.30, look: [0, -0.34, 0], leftHand: [b.bar[0], b.bar[1] + 0.05, b.bar[2] - 0.04], rightHand: [-b.bar[0], b.bar[1] + 0.05, b.bar[2] - 0.04], leftPoint: [0, -0.25, 1], rightPoint: [0, -0.25, 1], leftPalm: [0, -1, 0], rightPalm: [0, -1, 0], leftGrip: 0.8, rightGrip: 0.8, leftFoot: foot(1), rightFoot: foot(-1), leftKnee: [0.1, 0.4, 1], rightKnee: [-0.1, 0.4, 1] }, extra, Object.keys(extra).length ? 1 : 0));
}
