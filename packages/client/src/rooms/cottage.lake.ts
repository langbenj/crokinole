/** Things on and by the lake: light on the water, a jetty, a canoe's worth of props, a heron, rings, fire and smoke. All made here. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLOOR, type AmbientCube, type Kit } from './kit.ts';
import { paint, rod } from './bar.street.things.ts';

type V3 = [number, number, number];
export const WATER = FLOOR - 0.45, JETTY = WATER + 0.36;
/** The jetty runs along x from its free end to somewhere behind the pines. */
export const DOCK = { end: 4.0, z0: -10.75, z1: -9.35 };

const NOISE = `float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }`;

/** Ripples and sun glitter over the painted lake. Reads as moving water; the picture under it stays. */
export function water(kit: Kit, sun: THREE.Vector3): { mesh: THREE.Mesh; tick(t: number, light: number): void } {
  const u = { t: { value: 0 }, sun: { value: sun.clone().normalize() }, light: { value: 1 } };
  const mesh = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(90, 24).rotateX(-Math.PI / 2)), kit.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec3 w; void main(){ vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: `varying vec3 w; uniform float t, light; uniform vec3 sun; ${NOISE}
float wave(vec2 p){ return n2(p * vec2(1.1, 2.6) + vec2(t * .22, t * .5)) + .5 * n2(p * vec2(2.7, 6.1) - vec2(t * .35, -t * .8)) + .25 * n2(p * vec2(6., 15.) + vec2(t * .9, t * 1.6)); }
void main(){
  float d = length(w - cameraPosition), e = .05; vec2 p = w.xz; float a = wave(p); vec2 g = vec2(wave(p + vec2(e, 0.)) - a, wave(p + vec2(0., e)) - a) / e * .055 / (1. + d * .02);
  vec3 v = normalize(w - cameraPosition), n = normalize(vec3(-g.x, 1., -g.y)), r = reflect(v, n); float k = max(0., dot(r, normalize(vec3(sun.x, sun.y * .8, sun.z))));
  float glit = pow(k, 220.) * 5. + pow(k, 30.) * .35, side = smoothstep(.30, .95, (a - .55)) ; // bright where a face looks at the sun, a little dark where it looks at the bank
  float edge = smoothstep(5.6, 8.5, -w.z) * smoothstep(28.5, 20., -w.z), dark = (1. - side) * .16;
  vec3 c = vec3(1., .80, .52) * glit * 1.6 * light + vec3(.95, .80, .62) * side * .10 * light; float al = clamp(glit * .8 + side * .16 + dark, 0., .85) * edge;
  gl_FragColor = vec4(mix(c, vec3(.20, .19, .13), dark / max(.001, dark + glit + side * .16)), al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }))); mesh.position.set(0, WATER, -17.5); mesh.renderOrder = -7; mesh.name = 'lake-light';
  return { mesh, tick(t, light) { u.t.value = t; u.light.value = light; } };
}
/** Hides what is under water: writes depth only. */
export function surface(kit: Kit): THREE.Mesh { const m = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(80, 24).rotateX(-Math.PI / 2)), kit.keep(new THREE.MeshBasicMaterial({ colorWrite: false }))); m.position.set(0, WATER, -17.5); m.renderOrder = -8; return m; }

export function jetty(kit: Kit, cube: AmbientCube): THREE.Group {
  const g = new THREE.Group(), parts: THREE.BufferGeometry[] = [], under: THREE.BufferGeometry[] = [], len = 9.6, mid = (DOCK.z0 + DOCK.z1) / 2, wide = DOCK.z1 - DOCK.z0; let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let x = DOCK.end + 0.07; x < DOCK.end + len; x += 0.15) { const c = new THREE.Color(0x8d7355).multiplyScalar(0.72 + 0.45 * r()); parts.push(paint(new THREE.BoxGeometry(0.138, 0.034, wide + 0.05 * r()).rotateY(0.012 * (r() - 0.5)).translate(x, -0.017, mid), c.getHex())); }
  for (const z of [DOCK.z0 + 0.12, DOCK.z1 - 0.12]) under.push(paint(new THREE.BoxGeometry(len, 0.12, 0.06).translate(DOCK.end + len / 2, -0.10, z), 0x4b3a29));
  for (let x = DOCK.end + 0.1; x < DOCK.end + len; x += 2.3) for (const z of x < DOCK.end + 1 ? [DOCK.z0 - 0.03, DOCK.z1 + 0.03] : [DOCK.z0 - 0.03]) under.push(paint(rod([x, -1.6, z], [x, 0.30 + 0.10 * r(), z], 0.062, 12), 0x5a4733), paint(new THREE.CylinderGeometry(0.066, 0.066, 0.02, 12).translate(x, 0.32, z), 0xb9a98c));
  const mat = kit.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })); g.add(new THREE.Mesh(kit.keep(mergeGeometries([...parts, ...under])!), mat)); kit.ambient(g, cube, 0.3);
  // its dark double in the water
  const ghost = new THREE.Mesh(kit.keep(mergeGeometries(under)!), kit.keep(new THREE.MeshBasicMaterial({ color: 0x2a2116, transparent: true, opacity: 0.5, depthWrite: false }))), slab = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(len, wide + 0.5).rotateX(-Math.PI / 2)), ghost.material as THREE.Material); ghost.scale.y = -1; ghost.position.y = -2 * (JETTY - WATER); slab.position.set(DOCK.end + len / 2, -(JETTY - WATER) + 0.004, mid + 0.35); ghost.renderOrder = slab.renderOrder = -9; g.add(ghost, slab);
  g.position.y = JETTY; g.traverse((o) => { o.castShadow = o.receiveShadow = false; }); return g;
}

/** Rings that spread where something touches the water. */
export class Rings {
  readonly group: THREE.InstancedMesh; private readonly all: { t0: number; r: number; k: number; life: number; x: number; z: number }[]; private i = 0; private now = 0; private readonly m = new THREE.Matrix4(); private readonly c = new THREE.Color();
  constructor(kit: Kit, n = 24) {
    this.group = new THREE.InstancedMesh(kit.keep(new THREE.RingGeometry(0.82, 1, 44).rotateX(-Math.PI / 2)), kit.keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), n); this.group.frustumCulled = false; this.group.renderOrder = -6;
    this.all = Array.from({ length: n }, (_, i) => { this.group.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.group.setColorAt(i, this.c.setRGB(0, 0, 0)); return { t0: -99, r: 1, k: 0.4, life: 2, x: 0, z: 0 }; });
  }
  drop(x: number, z: number, r = 0.8, k = 0.45, life = 2.2, delay = 0): void { Object.assign(this.all[this.i++ % this.all.length]!, { t0: this.now + delay, r, k, life, x, z }); }
  splash(x: number, z: number, r = 1.8): void { for (let i = 0; i < 4; i++) this.drop(x, z, r * (0.7 + 0.25 * i), 0.7, 2.6, i * 0.28); }
  tick(t: number): void {
    this.now = t; this.all.forEach((q, i) => { const u = (t - q.t0) / q.life, on = u > 0 && u < 1, s = on ? 0.08 + q.r * Math.sqrt(u) : 0; this.group.setMatrixAt(i, this.m.makeScale(s, 1, s).setPosition(q.x, WATER + 0.012, q.z)); const b = on ? q.k * 0.55 * (1 - u) ** 1.5 : 0; this.group.setColorAt(i, this.c.setRGB(b, b * 0.88, b * 0.7)); });
    this.group.instanceMatrix.needsUpdate = true; this.group.instanceColor!.needsUpdate = true;
  }
}

/** Grey heron on long legs. neck: 0 folded into the shoulders .. 1 stretched up; strike: 0..1 thrown forward and down; gulp: a lump going down, 0..1. */
export class Heron {
  readonly root = new THREE.Group(); private readonly neck: THREE.Mesh; private readonly head = new THREE.Group(); private readonly leg: THREE.Group[] = []; private readonly body = new THREE.Group(); private readonly pos: Float32Array; private readonly S = 14; private readonly K = 10;
  constructor(kit: Kit, cube: AmbientCube) {
    const mat = kit.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })), blob = (r: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, c: number, tilt = 0) => paint(new THREE.SphereGeometry(r, 20, 14).scale(sx, sy, sz).rotateX(tilt).translate(x, y, z), c);
    const feather = (x: number, y: number, z: number, l: number, c: number, tilt: number, w = 0.055) => paint(new THREE.ConeGeometry(w, l, 7).scale(1, 1, 0.28).rotateX(Math.PI / 2 + tilt).rotateY(Math.PI).translate(x, y, z), c);
    const parts = [blob(0.13, 0.78, 0.95, 1.75, 0, 0, -0.03, 0x565e65, 0.35), blob(0.10, 0.85, 1.0, 1.1, 0, 0.055, 0.13, 0x676d70, 0.5)];
    for (const s of [-1, 1]) { parts.push(blob(0.115, 0.30, 0.85, 1.75, s * 0.088, 0.0, -0.07, 0x475058, 0.42)); for (let i = 0; i < 5; i++) parts.push(feather(s * (0.075 - 0.008 * i), -0.03 - 0.018 * i, -0.20 - 0.025 * i, 0.26, i % 2 ? 0x2d343b : 0x394149, 0.42)); }
    for (let i = 0; i < 6; i++) parts.push(feather((i - 2.5) * 0.02, -0.03 - 0.01 * (i % 3), 0.20, 0.15, 0x8d8c88, -1.35, 0.02));
    this.body.add(new THREE.Mesh(kit.keep(mergeGeometries(parts)!), mat)); this.body.position.y = 0.62;
    for (const s of [-1, 1]) { const l = new THREE.Group(); l.add(new THREE.Mesh(kit.keep(mergeGeometries([paint(rod([0, 0, 0], [0, -0.10, 0.015], 0.017), 0x727576), paint(rod([0, -0.10, 0.015], [0, -0.32, -0.03], 0.0085), 0x554b30), paint(new THREE.SphereGeometry(0.013, 8, 6).translate(0, -0.32, -0.03), 0x554b30), paint(rod([0, -0.32, -0.03], [0, -0.60, 0], 0.0075), 0x554b30), ...[-0.5, 0, 0.5].map((a) => paint(rod([0, -0.60, 0], [0.09 * Math.sin(a), -0.608, 0.09 * Math.cos(a)], 0.005, 6), 0x554b30))])!), mat)); l.position.set(s * 0.045, 0.61, -0.02); this.leg.push(l); this.root.add(l); }
    const g = kit.keep(new THREE.BufferGeometry()), n = (this.S + 1) * this.K, idx: number[] = [], col = new Float32Array(n * 3), grey = new THREE.Color(0x727678), white = new THREE.Color(0x908f8a), dark = new THREE.Color(0x23282e); this.pos = new Float32Array(n * 3);
    for (let i = 0; i < this.S; i++) for (let k = 0; k < this.K; k++) { const a = i * this.K + k, b = i * this.K + ((k + 1) % this.K); idx.push(a, b, b + this.K, a, b + this.K, a + this.K); }
    for (let i = 0; i <= this.S; i++) for (let k = 0; k < this.K; k++) { const f = Math.cos((k / this.K) * Math.PI * 2); (f > 0.8 ? (i % 3 ? dark : white) : f > 0.2 ? white : grey).toArray(col, (i * this.K + k) * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); this.neck = new THREE.Mesh(g, mat); this.neck.frustumCulled = false;
    this.head.add(new THREE.Mesh(kit.keep(mergeGeometries([paint(new THREE.SphereGeometry(0.036, 16, 12).scale(0.8, 0.85, 1.5), 0x908f8a), paint(new THREE.ConeGeometry(0.0135, 0.17, 10).rotateX(Math.PI / 2).translate(0, -0.006, 0.125), 0x775520), ...[-1, 1].flatMap((s) => [paint(new THREE.SphereGeometry(0.03, 10, 8).scale(0.25, 0.4, 1.35).translate(s * 0.023, 0.014, -0.012), 0x13171b), paint(rod([s * 0.018, 0.018, -0.045], [s * 0.022, -0.012, -0.17], 0.0035, 5), 0x13171b), paint(new THREE.SphereGeometry(0.0065, 8, 6).translate(s * 0.0265, 0.004, 0.028), 0x8f6e1a)])])!), mat));
    this.body.add(this.neck, this.head); this.root.add(this.body); kit.ambient(this.root, cube, 0.3); this.pose(0.3, 0);
  }
  pose(up: number, strike = 0, o: { yaw?: number; gulp?: number; bow?: number; step?: number; tilt?: number } = {}): void {
    const yaw = o.yaw ?? 0, st = o.step ?? 0, P0 = new THREE.Vector3(0, 0.07, 0.20), len = 0.52, fold = 1 - up, tip = new THREE.Vector3(Math.sin(yaw) * 0.10 * (1 - strike), 0.17 + 0.40 * up, 0.24 + 0.05 * up).lerp(new THREE.Vector3(Math.sin(yaw) * 0.3, -0.16, 0.66), strike);
    const c = new THREE.CubicBezierCurve3(P0, new THREE.Vector3(0, 0.02 + 0.10 * up, 0.20 + 0.36 * fold * (1 - strike) + 0.25 * strike), new THREE.Vector3(tip.x * 0.4, tip.y - 0.02 - 0.12 * up, tip.z - 0.30 * fold * (1 - strike) - 0.06 * up - 0.2 * strike), tip); void len;
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(1, 0, 0), p = new THREE.Vector3();
    for (let i = 0; i <= this.S; i++) { const u = i / this.S; c.getPoint(u, p); c.getTangent(u, T); N.crossVectors(T, B).normalize().negate(); const g = o.gulp ?? -1, r = 0.032 * (1 - u) ** 1.5 + 0.0185 + (g >= 0 ? 0.016 * Math.exp(-(((u - 1 + g) / 0.10) ** 2)) : 0); for (let k = 0; k < this.K; k++) { const a = (k / this.K) * Math.PI * 2, x = Math.sin(a) * r, y = Math.cos(a) * r; this.pos.set([p.x + x, p.y - N.y * -y, p.z - N.z * -y], (i * this.K + k) * 3); } }
    this.neck.geometry.getAttribute('position').needsUpdate = true; this.neck.geometry.computeVertexNormals(); this.head.position.copy(tip); this.head.rotation.set(0.06 + 0.9 * strike + (o.bow ?? 0), yaw, o.tilt ?? 0, 'YXZ'); this.body.rotation.x = 0.35 * strike; this.leg[0]!.rotation.x = 0.35 * st; this.leg[1]!.rotation.x = -0.35 * st;
  }
  /** Beak tip in the room. */
  beak(out: THREE.Vector3): THREE.Vector3 { this.root.updateMatrixWorld(true); return this.head.localToWorld(out.set(0, -0.006, 0.20)); }
}

/** Soft puffs that rise and lean with the wind, one draw call. */
export class Smoke {
  readonly points: THREE.Points; private readonly u = { t: { value: 0 }, k: { value: 1 }, dark: { value: 0 }, wind: { value: 0 } };
  constructor(kit: Kit, n: number, size: number, height: number) {
    const g = kit.keep(new THREE.BufferGeometry()), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([i / n, (i * 0.618) % 1, (i * 0.377) % 1], i * 3); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.points = new THREE.Points(g, kit.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...this.u, size: { value: size }, H: { value: height } },
      vertexShader: 'uniform float t, size, H, wind; varying float a; varying float s; void main(){ float u = fract(position.x + t * .16); vec3 p = vec3((position.y - .5) * .30 + (sin(t * .7 + position.z * 20. + u * 4.) * .10 + wind) * u, u * H, (position.z - .5) * .22); a = smoothstep(0., .12, u) * (1. - u) * (1. - u); s = position.y; vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = size * (.35 + 1.6 * u) * projectionMatrix[1][1] * 400. / -m.z; }',
      fragmentShader: `uniform float k, dark, t; varying float a, s; ${NOISE} void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; float d = smoothstep(1., .1, r) * (.55 + .75 * n2(q * 5. + s * 40. + t * .3)); gl_FragColor = vec4(mix(vec3(.95, .82, .66), vec3(.10, .09, .08), dark), d * a * .55 * k);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }))); this.points.frustumCulled = false;
  }
  tick(t: number, k: number, dark = 0, wind = 0.25): void { this.u.t.value = t; this.u.k.value = k; this.u.dark.value = dark; this.u.wind.value = wind; }
}

export const merged = (kit: Kit, parts: THREE.BufferGeometry[], o: THREE.MeshStandardMaterialParameters = {}): THREE.Mesh => new THREE.Mesh(kit.keep(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!), kit.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, ...o })));
export { paint, rod };
/** One rubber boot, sole at y = 0, toe toward +z. */
export function boot(kit: Kit): THREE.Mesh {
  const shaft = new THREE.LatheGeometry([[0.046, 0.05], [0.050, 0.12], [0.047, 0.17], [0.056, 0.29], [0.060, 0.31], [0.055, 0.31], [0.048, 0.2]].map(([r, y]) => new THREE.Vector2(r, y)), 18), foot = new THREE.SphereGeometry(0.052, 16, 12).scale(0.95, 0.85, 2.3).translate(0, 0.048, 0.055), sole = new THREE.SphereGeometry(0.054, 16, 8).scale(1, 0.25, 2.35).translate(0, 0.012, 0.055);
  return merged(kit, [paint(shaft, 0x26381f), paint(foot, 0x26381f), paint(sole, 0x3a2a18)], { roughness: 0.3, side: THREE.DoubleSide });
}
export function fish(kit: Kit): THREE.Mesh {
  return merged(kit, [paint(new THREE.SphereGeometry(0.03, 14, 10).scale(0.42, 0.75, 2.2), 0x9fb0a0), paint(new THREE.SphereGeometry(0.028, 12, 8).scale(0.38, 0.5, 2.0).translate(0, 0.010, 0), 0x4f6448), paint(new THREE.ConeGeometry(0.028, 0.045, 3).scale(0.2, 1, 1).rotateX(Math.PI / 2).translate(0, 0, -0.078), 0x6d7f62), paint(new THREE.SphereGeometry(0.005, 6, 5).translate(0.011, 0.006, 0.045), 0x050505), paint(new THREE.SphereGeometry(0.005, 6, 5).translate(-0.011, 0.006, 0.045), 0x050505)], { roughness: 0.25, metalness: 0.2 });
}
