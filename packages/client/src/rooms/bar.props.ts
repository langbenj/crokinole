/** Things on and behind the counter that move: glasses that fill, bottle, shaker, cocktail glass, cloth, taps, bell. All made in code. */
import * as THREE from 'three';
import type { AmbientCube, Kit } from './kit.ts';
import { clamp01, smooth } from './gags.ts';

type RGBA = [number, number, number, number];
const hex = (c: number, a = 1): RGBA => { const k = new THREE.Color(c); return [k.r, k.g, k.b, a]; };

/** Collects lathes, tubes and boxes into one vertex-coloured mesh, so a whole prop is one draw call. */
export class Parts {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private i: number[] = [];
  add(g: THREE.BufferGeometry, col: RGBA, m?: THREE.Matrix4): this {
    const a = g.index ? g : g, pos = a.getAttribute('position'), nor = a.getAttribute('normal'), at = this.p.length / 3, v = new THREE.Vector3(), nm = new THREE.Matrix3(); if (m) nm.getNormalMatrix(m);
    for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(nor, k); if (m) v.applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(...col); }
    if (a.index) for (let k = 0; k < a.index.count; k++) this.i.push(at + a.index.getX(k)); else for (let k = 0; k < pos.count; k++) this.i.push(at + k);
    g.dispose(); return this;
  }
  lathe(pts: [number, number][], col: RGBA, m?: THREE.Matrix4, seg = 28): this { return this.add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), col, m); }
  box(w: number, h: number, d: number, col: RGBA, x = 0, y = 0, z = 0): this { return this.add(new THREE.BoxGeometry(w, h, d), col, new THREE.Matrix4().makeTranslation(x, y, z)); }
  tube(pts: [number, number, number][], r: number, col: RGBA, seg = 20): this { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), seg, r, 10), col); }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4)); g.setIndex(this.i); return g;
  }
}

/** Outer profile of the pint glass: radius at height, as in the painted ones. Inner wall is 2 mm in. */
const PINT_H = 0.147, RAD: [number, number][] = [[0, 0.029], [0.004, 0.0305], [0.10, 0.036], [0.115, 0.0405], [PINT_H, 0.0395]];
const radius = (y: number) => { for (let i = 1; i < RAD.length; i++) if (y <= RAD[i]![0]) { const a = RAD[i - 1]!, b = RAD[i]!; return a[1] + (b[1] - a[1]) * ((y - a[0]) / (b[0] - a[0])); } return RAD[RAD.length - 1]![1]; };
const SEG = 26, RINGS = 6;

/** One draw call: beer, head and glass. set(beer, head) in metres of height; the head may stand far above the rim. */
export class Pint {
  readonly mesh: THREE.Mesh;
  beer = -1; head = -1; bend = 0;
  private geo: THREE.BufferGeometry;
  private first: number;
  constructor(kit: Kit, mat: THREE.Material) {
    const P = new Parts();
    // liquid first (it is drawn before the glass in front of it): side rings, then a domed top
    const n = (RINGS * 2 + 4) * (SEG + 1), liquid = new THREE.BufferGeometry();
    liquid.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); liquid.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const idx: number[] = [], quad = (r: number) => { for (let k = 0; k < SEG; k++) { const a = r * (SEG + 1) + k, b = a + SEG + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } };
    for (let r = 0; r < RINGS - 1; r++) quad(r);
    for (let r = RINGS; r < RINGS * 2 + 3; r++) quad(r);
    liquid.setIndex(idx); P.add(liquid, [1, 1, 1, 1]);
    const glass: RGBA = [0.92, 0.97, 0.95, 0.16], inner: [number, number][] = [[0, 0.012], [0.0285, 0.012], [0.034, 0.10], [0.0385, 0.118], [0.0385, PINT_H]];
    P.lathe([...RAD.map(([y, r]) => [r, y] as [number, number])], glass, undefined, SEG).lathe([[0.0385, PINT_H - 0.001], [0.0395, PINT_H + 0.0008], [0.0402, PINT_H - 0.001]], [1, 1, 1, 0.5], undefined, SEG).lathe([[0, 0.0005], [0.029, 0.0005]], glass, undefined, SEG).lathe(inner.reverse(), [0.9, 0.95, 0.93, 0.07], undefined, SEG);
    this.geo = kit.keep(P.geometry()); this.first = 0; this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.name = 'pint'; this.set(0.105, 0.018);
  }
  /** wob = sideways slump of a tall head, metres at the top. */
  set(beer: number, head: number, wob = 0): void {
    beer = Math.max(0, beer); head = Math.max(0, head);
    if (Math.abs(beer - this.beer) < 1e-5 && Math.abs(head - this.head) < 1e-5 && wob === this.bend) return;
    this.beer = beer; this.head = head; this.bend = wob;
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute, nor = this.geo.getAttribute('normal') as THREE.BufferAttribute, col = this.geo.getAttribute('color') as THREE.BufferAttribute;
    const base = 0.0125, top = base + beer, over = Math.max(0, top + head - PINT_H); let ring = 0;
    const put = (y: number, r: number, ny: number, c: RGBA, dx = 0) => {
      for (let k = 0; k <= SEG; k++) { const a = (k / SEG) * Math.PI * 2, i = this.first + ring * (SEG + 1) + k, s = Math.sin(a), d = Math.cos(a), f = Math.sqrt(1 - ny * ny); pos.setXYZ(i, r * s + dx, y, r * d); nor.setXYZ(i, s * f, ny, d * f); col.setXYZW(i, ...c); }
      ring++;
    };
    const on = beer > 0.0006 || head > 0.0006, amber: RGBA = [1.2, 0.46, 0.03, 1], dark: RGBA = [0.8, 0.23, 0.01, 1], foam: RGBA = [1.05, 0.88, 0.62, 1], inR = (y: number) => Math.max(0.001, radius(Math.min(y, PINT_H)) - 0.0022);
    for (let r = 0; r < RINGS; r++) { const u = r / (RINGS - 1), y = base + beer * u, m = amber.map((x, i) => x + (dark[i]! - x) * (1 - u) * 0.8) as RGBA; put(on ? y : base, on ? inR(y) : 0, 0, m); }
    // the head: up the wall, then a soft pillar with a round top
    for (let r = 0; r < RINGS; r++) { const u = r / (RINGS - 1), y = top + head * u, up = clamp01((y - PINT_H) / 0.03); put(on ? y : base, on ? (y <= PINT_H ? inR(y) : (0.0385 + 0.0045 * Math.sin(up * Math.PI)) * (1 - 0.18 * clamp01((y - PINT_H) / 0.25)) + 0.0012 * Math.sin(y * 210)) : 0, 0, foam, wob * u * u); }
    const cap = Math.min(0.02, 0.002 + over * 0.6), e = inR(top + head) * (1 - 0.18 * clamp01(over / 0.25)); for (const [q, ny] of [[0.8, 0.6], [0.5, 0.85], [0.2, 0.97], [0, 1]] as const) put(on ? top + head + cap * Math.sqrt(1 - q * q) : base, on ? e * q : 0, ny, foam, wob);
    pos.needsUpdate = nor.needsUpdate = col.needsUpdate = true; this.geo.boundingSphere ??= new THREE.Sphere(new THREE.Vector3(0, 0.2, 0), 0.4);
  }
  /** 0..1 of a normal full pint with its head. */
  level(k: number): void { this.set(0.108 * k, k > 0.02 ? 0.006 + 0.014 * k : 0); }
}

/** A square of cloth whose shape is a function of (u, v) in 0..1. */
export class Cloth {
  readonly mesh: THREE.Mesh;
  private n = 14;
  constructor(kit: Kit, mat: THREE.Material) {
    const g = kit.keep(new THREE.PlaneGeometry(1, 1, this.n, this.n)), c = new Float32Array((this.n + 1) ** 2 * 4);
    const w = hex(0xd8d2c0), r = hex(0x9c2f22); for (let j = 0; j <= this.n; j++) for (let i = 0; i <= this.n; i++) c.set(j === 1 || j === this.n - 1 || i === 1 || i === this.n - 1 ? r : w, (j * (this.n + 1) + i) * 4);
    g.setAttribute('color', new THREE.BufferAttribute(c, 4)); this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.name = 'cloth';
  }
  shape(f: (u: number, v: number, out: THREE.Vector3) => void): void {
    const p = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, o = new THREE.Vector3();
    for (let j = 0; j <= this.n; j++) for (let i = 0; i <= this.n; i++) { f(i / this.n, j / this.n, o); p.setXYZ(j * (this.n + 1) + i, o.x, o.y, o.z); }
    p.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}
/** Crumpled in a fist: a pad about 14 cm wide. */
export const clothPad = (u: number, v: number, o: THREE.Vector3) => { const a = (u - 0.5) * 2, b = (v - 0.5) * 2, r = Math.max(Math.abs(a), Math.abs(b)); o.set(a * 0.075 + 0.012 * Math.sin(v * 17), 0.012 + 0.022 * (1 - r) + 0.007 * Math.sin(u * 23 + v * 11), b * 0.06 + 0.012 * Math.sin(u * 15)); };
/** Folded along and hung over something `r` thick: k = how far it is pulled to the front. */
export const clothHung = (w: number, l: number, r: number, front = 0.5) => (u: number, v: number, o: THREE.Vector3) => {
  const s = (v - 1 + front) * l, arc = Math.PI * r, x = (u - 0.5) * w * (1 + 0.12 * Math.sin(v * 5)), fold = 0.012 * Math.sin(u * 14 + v * 2) * clamp01(Math.abs(s) * 8);
  if (Math.abs(s) < arc / 2) { const a = s / r; o.set(x, r * Math.cos(a), r * Math.sin(a) + fold); } else { const d = Math.abs(s) - arc / 2, g = Math.sign(s); o.set(x + 0.01 * Math.sin(d * 30 + u * 9), -d, g * (r + 0.006) + fold); }
};
/** Dropped on a head of radius r: a cap with hanging corners. */
export const clothOnHead = (r: number) => (u: number, v: number, o: THREE.Vector3) => {
  const a = (u - 0.5) * 2, b = (v - 0.5) * 2, d = Math.hypot(a, b) * 0.33, q = Math.atan2(b, a), arc = r * 1.45;
  if (d < arc) { const t = d / r; o.set(Math.cos(q) * r * Math.sin(t), r * 1.12 * Math.cos(t), Math.sin(q) * r * Math.sin(t)); } else { const e = d - arc, f = 1.0 + 0.10 * Math.sin(q * 7) * clamp01(e * 14); o.set(Math.cos(q) * r * f, r * 1.12 * Math.cos(1.45) - e, Math.sin(q) * r * f); }
};
export const clothMix = (a: (u: number, v: number, o: THREE.Vector3) => void, b: (u: number, v: number, o: THREE.Vector3) => void, k: number) => { const s = smooth(k), q = new THREE.Vector3(); return (u: number, v: number, o: THREE.Vector3) => { a(u, v, o); if (s > 0) { b(u, v, q); o.lerp(q, s); } }; };

export interface BarProps { pints: Pint[]; shaker: THREE.Mesh; coupe: THREE.Mesh; umbrellas: THREE.InstancedMesh; bottle: THREE.Mesh; tumbler: THREE.Mesh; empty: THREE.Mesh; cloths: Cloth[]; fonts: THREE.Mesh; handles: [THREE.Mesh, THREE.Mesh]; stream: THREE.Mesh; drops: THREE.InstancedMesh; bell: THREE.Mesh; rope: THREE.Mesh; phone: THREE.Mesh; nuts: THREE.InstancedMesh; bowl: THREE.Mesh }

/** Where the two new tap columns stand: the barman's and the one Mel practises on. Glass goes under `x`, y = spout height. */
export const FONTS = [{ x: -2.58, z: -2.70, turn: 1.05 }, { x: -0.725, z: -2.72, turn: -1.05 }] as const;
const OUT = 0.095;
/** Spout tip: x, z and height above the counter. */
export const SPOUTS = FONTS.map((f) => ({ x: f.x + OUT * Math.sin(f.turn), z: f.z - OUT * Math.cos(f.turn), h: 0.205 }));
export const BELL = { x: -2.86, h: 2.02, z: -3.16 };

export function makeProps(kit: Kit, root: THREE.Object3D, light: (x: number, z: number, up?: number) => AmbientCube, F: (h: number) => number): BarProps {
  const lit = <T extends THREE.Object3D>(o: T, x = -2.2, z = -2.8, spec = 0.8, up = 1): T => { kit.ambient(o, light(x, z, up), spec); root.add(o); return o; };
  const solid = (rough: number, metal = 0) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
  const mesh = (p: Parts, m: THREE.Material, name: string) => { const o = new THREE.Mesh(kit.keep(p.geometry()), m); o.name = name; return o; };
  const clear = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.08, envMapIntensity: 0.7, side: THREE.DoubleSide });
  const pints = [0, 1, 2, 3].map(() => { const p = new Pint(kit, clear); lit(p.mesh, -2.2, -2.8, 1, 2.6); p.mesh.visible = false; p.mesh.renderOrder = 2; return p; });

  const steel = hex(0xe6e4de), brass = hex(0xd6a55c), black = hex(0x15120f), wood = hex(0x3a1c0d);
  const shaker = lit(mesh(new Parts().lathe([[0, 0], [0.036, 0], [0.038, 0.004], [0.046, 0.125], [0.0465, 0.13], [0.043, 0.135], [0.038, 0.175], [0.022, 0.19], [0.0215, 0.20], [0.0225, 0.202], [0.0225, 0.222], [0.019, 0.228], [0, 0.229]], steel), solid(0.2, 1), 'shaker'), -2.2, -2.8, 1.6);
  const coupe = lit(mesh(new Parts().lathe([[0, 0.112], [0.030, 0.118], [0.0415, 0.134]], hex(0xd4452a)).lathe([[0, 0.134], [0.0415, 0.134]].reverse() as [number, number][], hex(0xe8683c)).lathe([[0, 0.004], [0.032, 0.002], [0.033, 0.0], [0.004, 0.012], [0.0035, 0.095], [0.012, 0.106], [0.034, 0.118], [0.046, 0.140], [0.0475, 0.150]], [0.95, 0.97, 0.96, 0.26]), clear, 'coupe'), -2.2, -2.8, 1, 1.2);
  // paper umbrella: eight ribs, stick
  const um = new Parts(); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, b = ((k + 1) / 8) * Math.PI * 2, g = new THREE.BufferGeometry(); const c = [new THREE.Vector3(0, 0.062, 0), new THREE.Vector3(0.036 * Math.cos(a), 0.044, 0.036 * Math.sin(a)), new THREE.Vector3(0.036 * Math.cos(b), 0.044, 0.036 * Math.sin(b))]; g.setFromPoints([c[0]!, c[2]!, c[1]!]); g.computeVertexNormals(); um.add(g, k % 2 ? hex(0xf2c230) : hex(0xd63a6a)); }
  um.lathe([[0.0011, -0.03], [0.0011, 0.066], [0, 0.068]], hex(0xb98a4e), undefined, 6);
  const umMat = solid(0.8); umMat.side = THREE.DoubleSide;
  const umbrellas = lit(new THREE.InstancedMesh(kit.keep(um.geometry()), umMat, 9), -2.2, -2.8, 0.5, 1.3); umbrellas.frustumCulled = false; umbrellas.count = 0;
  umbrellas.name = 'umbrellas';
  const bottle = lit(mesh(new Parts().lathe([[0, 0], [0.036, 0], [0.0385, 0.008], [0.0385, 0.19], [0.034, 0.215], [0.018, 0.245], [0.0145, 0.26], [0.0145, 0.305], [0, 0.305]], hex(0x4a1c06)).lathe([[0.0392, 0.055], [0.0392, 0.155]], hex(0xd8c696)).lathe([[0.0396, 0.095], [0.0396, 0.115]], hex(0x7a1c12)).lathe([[0.006, 0.30], [0.005, 0.325], [0.0035, 0.35], [0, 0.35]], steel), solid(0.16), 'bottle'), -2.2, -3.2, 1.2, 1.2);
  const glassWall = (q: Parts) => q.lathe([[0, 0.001], [0.031, 0], [0.0355, 0.09], [0.0335, 0.09], [0.0295, 0.012]], [0.94, 0.97, 0.96, 0.24]).lathe([[0.0335, 0.0895], [0.0345, 0.0912], [0.0357, 0.0895]], [1, 1, 1, 0.75]).lathe([[0, 0.001], [0.031, 0.001], [0.0312, 0.006]], [1, 1, 1, 0.4]);
  const tumbler = lit(mesh(glassWall(new Parts().lathe([[0, 0.010], [0.0285, 0.010], [0.0295, 0.034]], hex(0xb5570c)).lathe([[0.0295, 0.034], [0, 0.034]], hex(0xd07a1c))), clear, 'tumbler'), -2.0, -2.8, 1, 1.15);
  // stacking beakers: white enamel, so the tower reads from across the room
  const enamel = solid(0.28), empty = lit(mesh(new Parts().lathe([[0, 0], [0.030, 0], [0.0315, 0.004], [0.0355, 0.086]], [0.92, 0.88, 0.78, 1]).lathe([[0.0355, 0.086], [0.0368, 0.090], [0.0345, 0.090]], hex(0x8a1f18)).lathe([[0.0338, 0.090], [0.030, 0.006], [0, 0.005]], [0.6, 0.56, 0.48, 1]).lathe([[0.0330, 0.030], [0.0343, 0.055]], hex(0xa52a20)), enamel, 'beaker'), -0.9, -2.8, 0.9, 1.9); empty.visible = false;

  const clothMat = solid(0.95); clothMat.side = THREE.DoubleSide;
  const cloths = [0, 1].map(() => { const c = new Cloth(kit, clothMat); lit(c.mesh, -2.4, -3.2, 0.1, 1.05); return c; });

  const f = new Parts(); for (const q of FONTS) {
    const m = new THREE.Matrix4().makeTranslation(q.x, F(1.07), q.z), at = (p: [number, number][], c: RGBA, x = 0, y = 0, z = 0) => f.lathe(p, c, m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)), 30);
    at([[0, 0], [0.052, 0], [0.054, 0.010], [0.030, 0.024], [0.0265, 0.10], [0.0265, 0.235], [0.036, 0.245], [0.036, 0.275], [0.026, 0.292], [0.010, 0.300], [0, 0.300]], brass);
    f.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.255, -0.02), new THREE.Vector3(0, 0.258, -0.07), new THREE.Vector3(0, 0.250, -0.090), new THREE.Vector3(0, 0.205, -OUT)]), 16, 0.0095, 12), steel, m.clone().multiply(new THREE.Matrix4().makeRotationY(-q.turn)));
    f.add(new THREE.CylinderGeometry(0.052, 0.054, 0.008, 28), steel, m.clone().multiply(new THREE.Matrix4().makeTranslation(OUT * Math.sin(q.turn), 0.004, -OUT * Math.cos(q.turn))));
    at([[0, 0], [0.040, 0], [0.040, 0.012], [0, 0.012]], hex(0x7a1c12), 0, 0.262, 0.026);
  }
  const fonts = lit(mesh(f, solid(0.28, 0.55), 'fonts'), -2.2, -2.8, 1.8, 1.25);
  const hg = () => new Parts().lathe([[0, -0.01], [0.007, -0.01], [0.008, 0.03], [0.017, 0.055], [0.020, 0.135], [0.013, 0.16], [0, 0.166]], black).lathe([[0.0205, 0.08], [0.0212, 0.12]], brass);
  const handles = FONTS.map((q) => { const h = lit(mesh(hg(), solid(0.3), 'tap-handle'), q.x, q.z, 1, 1.3); h.position.set(q.x, F(1.07 + 0.285), q.z - 0.012); return h; }) as [THREE.Mesh, THREE.Mesh];
  const stream = lit(mesh(new Parts().lathe([[0.0042, 0], [0.0036, -0.5], [0.003, -1]], [0.95, 0.62, 0.16, 0.85], undefined, 10), clear, 'stream')); stream.visible = false;
  const drops = lit(new THREE.InstancedMesh(kit.keep(new THREE.IcosahedronGeometry(1, 1)), new THREE.MeshStandardMaterial({ color: 0xf3ddb0, roughness: 0.2 }), 70), -0.9, -2.8, 1, 1.4); drops.count = 0; drops.frustumCulled = false;
  const bell = lit(mesh(new Parts().lathe([[0.014, 0.125], [0.034, 0.112], [0.042, 0.06], [0.054, 0.022], [0.075, 0], [0.071, 0], [0.050, 0.022], [0.036, 0.06], [0.0, 0.10]], hex(0xd9a441)).tube([[0, 0.12, 0], [0, 0.155, 0]], 0.009, brass, 4), solid(0.22, 0.9), 'bell'), -2.6, -3.2, 1.6, 1.4); (bell.material as THREE.Material).side = THREE.DoubleSide;
  const rope = lit(mesh(new Parts().tube([[0, 0.09, 0], [0.002, -0.05, 0.001], [-0.002, -0.2, 0], [0, -0.30, 0]], 0.0065, hex(0xb79a62)).lathe([[0, 0.012], [0.017, 0.006], [0.02, -0.006], [0.012, -0.02], [0, -0.022]], brass, new THREE.Matrix4().makeTranslation(0, 0.012, 0)).lathe([[0, 0], [0.012, -0.004], [0.016, -0.03], [0.010, -0.06], [0, -0.064]], hex(0x8a2416), new THREE.Matrix4().makeTranslation(0, -0.29, 0)), solid(0.7), 'bell-rope'), -2.6, -3.2, 0.5, 1.3);
  const hang = new THREE.Mesh(kit.keep(new Parts().tube([[0, 0, 0], [0, 0.6, 0]], 0.005, brass, 2).geometry()), solid(0.3, 0.8)); lit(hang, -2.6, -3.2, 1); hang.position.set(BELL.x, F(BELL.h + 0.15), BELL.z);
  const phone = lit(mesh(new Parts().box(0.068, 0.142, 0.008, black).add(new THREE.PlaneGeometry(0.06, 0.128), hex(0x9fc4e8), new THREE.Matrix4().makeTranslation(0, 0, 0.0045)), solid(0.25), 'phone'), -1, -2, 0.6, 1.2);
  const nuts = lit(new THREE.InstancedMesh(kit.keep(new THREE.SphereGeometry(0.0095, 10, 8).scale(1.35, 0.95, 0.95)), new THREE.MeshStandardMaterial({ color: 0xc98e4e, roughness: 0.6 }), 26), -1.2, -2.4, 0.4, 1.5); nuts.frustumCulled = false;
  const bowl = lit(mesh(new Parts().lathe([[0, 0], [0.030, 0], [0.034, 0.006], [0.062, 0.040], [0.0645, 0.046], [0.060, 0.044], [0.032, 0.012], [0, 0.010]], wood, undefined, 36), solid(0.4), 'bowl'), -1.2, -2.4, 0.8, 1.6);
  for (const o of [shaker, coupe, bottle, tumbler, phone]) o.visible = false;
  return { pints, shaker, coupe, umbrellas, bottle, tumbler, empty, cloths, fonts, handles, stream, drops, bell, rope, phone, nuts, bowl };
}
