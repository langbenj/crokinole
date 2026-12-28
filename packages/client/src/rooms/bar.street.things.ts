/** What moves in the street besides people: umbrellas, cars, a bus, a bicycle, a rowing boat. All made here, no downloads. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Kit } from './kit.ts';

type V3 = [number, number, number];
const rgb = (c: number) => new THREE.Color(c);
/** Every part carries its colour, so a whole vehicle is one mesh. */
export function paint(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const q = g.index ? g.toNonIndexed() : g; const n = q.getAttribute('position').count, c = rgb(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q;
}
export function rod(a: V3, b: V3, r: number, seg = 8): THREE.BufferGeometry {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), g = new THREE.CylinderGeometry(r, r, d.length(), seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); g.translate(p.x + d.x / 2, p.y + d.y / 2, p.z + d.z / 2); return g;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** Skin over a row of closed rings (all with the same number of points). */
function loft(rings: V3[][], caps = true): THREE.BufferGeometry {
  const n = rings[0]!.length, pos: number[] = rings.flat(2), idx: number[] = [];
  for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < n; k++) { const a = r * n + k, b = r * n + ((k + 1) % n); idx.push(a, b, b + n, a, b + n, a + n); }
  if (caps) for (const [r, flip] of [[0, true], [rings.length - 1, false]] as const) { const c = pos.length / 3, m = [0, 0, 0]; for (const p of rings[r]!) p.forEach((v, i) => (m[i]! += v / n)); pos.push(...m); for (let k = 0; k < n; k++) { const a = r * n + k, b = r * n + ((k + 1) % n); if (flip) idx.push(c, b, a); else idx.push(c, a, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Rounded box section in y/z at x: y0..y1 high, w wide, soft corners. */
const section = (x: number, y0: number, y1: number, w: number, e = 4, n = 28): V3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / e); return [x, (y0 + y1) / 2 + ((y1 - y0) / 2) * q(s), (w / 2) * q(c)] as V3; });

export interface Vehicle { root: THREE.Group; length: number; /** where its lamps are, metres from its middle, nose toward +x */ head: V3; tail: V3; wheels: THREE.Object3D[] }

export function car(kit: Kit, color: number, kind: 'saloon' | 'van' = 'saloon', parked = false): Vehicle {
  const root = new THREE.Group(), v = kind === 'van', parts: THREE.BufferGeometry[] = [], seg = kit.high ? 28 : 16;
  const body: [number, number, number, number][] = v ? [[-2.2, 0.5, 1.0, 1.5], [-2.15, 0.32, 1.12, 1.74], [-1.6, 0.26, 1.14, 1.8], [1.0, 0.26, 1.12, 1.8], [1.7, 0.28, 1.0, 1.76], [2.1, 0.32, 0.86, 1.62], [2.2, 0.42, 0.72, 1.4]] : [[-2.2, 0.48, 0.86, 1.3], [-2.12, 0.34, 0.98, 1.62], [-1.5, 0.24, 1.0, 1.76], [0, 0.22, 0.96, 1.78], [1.1, 0.24, 0.92, 1.76], [1.8, 0.28, 0.82, 1.66], [2.12, 0.34, 0.72, 1.46], [2.2, 0.42, 0.62, 1.2]];
  parts.push(paint(loft(body.map((b) => section(...b, 4, seg))), color));
  const top: [number, number, number, number][] = v ? [[-2.14, 1.0, 1.1, 1.55], [-2.05, 1.0, 1.86, 1.56], [0.5, 1.0, 1.9, 1.54], [0.95, 0.96, 1.72, 1.48], [1.55, 0.92, 1.0, 1.4]] : [[-1.72, 0.9, 0.98, 1.4], [-1.05, 0.9, 1.36, 1.24], [-0.2, 0.9, 1.43, 1.2], [0.35, 0.88, 1.36, 1.2], [1.12, 0.86, 0.95, 1.36]];
  // the cabin in body colour; glass lies a finger's width proud of it, broken by the pillars
  parts.push(paint(loft(top.map((b) => section(...b, 5, seg))), color));
  const at = (x: number) => { let i = 1; while (i < top.length - 1 && top[i]![0] < x) i++; const p = top[i - 1]!, q = top[i]!, k = (x - p[0]) / (q[0] - p[0]); return p.map((v0, j) => v0 + (q[j]! - v0) * k) as [number, number, number, number]; };
  for (const [x0, x1] of v ? [[0.0, 0.62], [0.7, 1.5]] : [[-1.66, -1.02], [-0.96, -0.44], [-0.37, 0.4], [0.46, 1.06]]) { const N = 5; parts.push(paint(loft(Array.from({ length: N + 1 }, (_, i) => { const q = at(x0! + ((x1! - x0!) * i) / N), h = q[2] - 0.9; return section(q[0], 0.93, Math.max(0.94, q[2] - 0.05 * Math.min(1, h * 4)) , q[3] + 0.02, 5, seg); }), true), 0x07090b)); }
  for (const x of v ? [0.66, -0.7] : [-0.4, 0.62, -1.15]) for (const z of [-1, 1]) parts.push(paint(box(0.012, 0.5, 0.012, x, 0.62, z * (v ? 0.9 : 0.885)), 0x050506)); // door gaps
  for (const z of [-1, 1]) parts.push(paint(box(0.13, 0.1, 0.16, v ? 1.05 : 0.72, 0.98, z * 0.9), color)); // mirrors
  const wheels: THREE.Object3D[] = [], one = mergeGeometries([paint(new THREE.CylinderGeometry(0.33, 0.33, 0.2, 26).rotateX(Math.PI / 2), 0x08080a), ...Array.from({ length: 5 }, (_, i) => paint(box(0.06, 0.46, 0.215, 0, 0, 0).rotateZ((i * Math.PI) / 5), 0x8a8d92))])!, tyre = kit.keep(mergeGeometries([0.8, -0.8].map((z) => one.clone().translate(0, 0, z)))!); // both wheels of an axle
  const mat = kit.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.25, envMapIntensity: 1.6 }));
  parts.push(...[[1.32], [-1.32]].map(([x]) => paint(rod([x!, 0.33, -0.7], [x!, 0.33, 0.7], 0.12), 0x050505)));
  if (parked) parts.push(...[1.32, -1.32].map((x) => tyre.clone().translate(x, 0.33, 0)));
  root.add(new THREE.Mesh(kit.keep(mergeGeometries(parts)!), mat)); if (parked) return { root, length: 4.4, head: [2.2, 0.64, 0], tail: [-2.2, 0.85, 0], wheels };
  for (const x of [1.32, -1.32]) { const w = new THREE.Mesh(tyre, mat); w.position.set(x, 0.33, 0); root.add(w); wheels.push(w); }
  const w = v ? 0.66 : 0.6, lamp = mergeGeometries([paint(new THREE.SphereGeometry(0.1, 12, 8).scale(0.5, 0.8, 1.5).translate(2.1, 0.64, w), 0xffffff), paint(new THREE.SphereGeometry(0.1, 12, 8).scale(0.5, 0.8, 1.5).translate(2.1, 0.64, -w), 0xffffff), ...[w, -w].map((z) => paint(box(0.06, 0.14, 0.3, -2.13, v ? 0.92 : 0.8, z), 0xff1206))])!;
  const lm = kit.keep(new THREE.MeshBasicMaterial({ vertexColors: true })); lm.color.setScalar(7); root.add(new THREE.Mesh(kit.keep(lamp), lm));
  return { root, length: 4.4, head: [2.2, 0.64, 0], tail: [-2.2, 0.85, 0], wheels };
}

export async function bus(kit: Kit): Promise<Vehicle> {
  const root = new THREE.Group(), L = 10.4, h = 3.05, map = await kit.texture('models/rooms/bar/street-bus.webp', { flipY: true }), red = 0x7a1c14, cream = 0xb9a67c;
  const parts = [paint(loft([[-5.2, 0.7, h - 0.3, 2.2], [-5.12, 0.36, h - 0.06, 2.42], [-4.9, 0.26, h, 2.5], [4.9, 0.26, h, 2.5], [5.14, 0.42, h - 0.1, 2.42], [5.24, 0.7, h - 0.4, 2.2]].map((b) => section(b[0]!, b[1]!, b[2]!, b[3]!, 9, kit.high ? 40 : 24))), red)];
  for (const s of [-1, 1]) { parts.push(paint(box(L - 0.3, 0.12, 0.02, 0, 1.18, s * 1.25), cream)); parts.push(paint(box(L - 0.3, 0.06, 0.02, 0, 2.52, s * 1.25), cream)); for (let i = 0; i <= 8; i++) parts.push(paint(box(0.09, 1.2, 0.03, -4.95 + i * 1.24, 1.85, s * 1.262), red)); }
  const mat = kit.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1, envMapIntensity: 1.2 })); root.add(new THREE.Mesh(kit.keep(mergeGeometries(parts)!), mat));
  const wm = kit.keep(new THREE.MeshBasicMaterial({ map })); wm.color.setRGB(1.35, 1.2, 0.98);
  const panes = [1, -1].map((s) => { const g = new THREE.PlaneGeometry(L - 0.35, 1.18); if (s < 0) g.rotateY(Math.PI); return g.translate(0, 1.85, s * 1.256); }); root.add(new THREE.Mesh(kit.keep(mergeGeometries(panes)!), wm));
  const wheels: THREE.Object3D[] = [], one = mergeGeometries([paint(new THREE.CylinderGeometry(0.48, 0.48, 0.28, 28).rotateX(Math.PI / 2), 0x08080a), paint(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 20).rotateX(Math.PI / 2), 0x85807a), paint(box(0.07, 0.4, 0.31, 0, 0, 0), 0x3a3836)])!, tyre = kit.keep(mergeGeometries([1.13, -1.13].map((z) => one.clone().translate(0, 0, z)))!);
  for (const x of [3.4, -2.9]) { const w = new THREE.Mesh(tyre, mat); w.position.set(x, 0.48, 0); root.add(w); wheels.push(w); }
  const lm = kit.keep(new THREE.MeshBasicMaterial({ vertexColors: true })); lm.color.setScalar(7); root.add(new THREE.Mesh(kit.keep(mergeGeometries([...[-0.85, 0.85].map((z) => paint(new THREE.SphereGeometry(0.13, 12, 8).scale(0.4, 1, 1).translate(5.2, 0.85, z), 0xffffff)), ...[-0.95, 0.95].map((z) => paint(box(0.05, 0.26, 0.14, -5.2, 1.1, z), 0xff1206)), paint(box(0.03, 0.24, 1.3, 5.2, 2.72, 0), 0x9a4a08)])!), lm));
  return { root, length: L, head: [5.2, 0.85, 0], tail: [-5.2, 1.1, 0], wheels };
}

export interface Umbrella { root: THREE.Group; /** inv: 0 open .. 1 blown inside out. torn: 0..1 cloth hanging in rags. shut: 0 open .. 1 furled */ shape(inv: number, torn?: number, shut?: number, flap?: number): void }
/** The hand holds it at the origin; the canopy is above. */
export function umbrella(kit: Kit, color: number, r = 0.56): Umbrella {
  const root = new THREE.Group(), G = 8, A = kit.high ? 6 : 3, R = kit.high ? 8 : 5, N = G * A, H = 0.74, geo = kit.keep(new THREE.BufferGeometry()), pos = new Float32Array((R + 1) * N * 3), idx: number[] = [];
  for (let i = 0; i < R; i++) for (let k = 0; k < N; k++) { const a = i * N + k, b = i * N + ((k + 1) % N); idx.push(a, a + N, b, b, a + N, b + N); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
  const cloth = kit.keep(new THREE.MeshStandardMaterial({ color, roughness: 0.42, side: THREE.DoubleSide, envMapIntensity: 0.6 }));
  // light comes through the cloth a little
  cloth.emissive.set(color).multiplyScalar(0.10); const canopy = new THREE.Mesh(geo, cloth); canopy.frustumCulled = false;
  const steel = kit.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.6 }));
  const shaft = new THREE.Mesh(kit.keep(mergeGeometries([paint(rod([0, -0.02, 0], [0, H + 0.05, 0], 0.008), 0x9a9a98), paint(rod([0, -0.10, 0], [0, 0.05, 0], 0.013), 0x2a170b), paint(new THREE.TorusGeometry(0.035, 0.012, 8, 14, Math.PI).rotateZ(Math.PI).translate(0.035, -0.10, 0), 0x2a170b)])!), steel);
  const ribG = kit.keep(new THREE.BufferGeometry()), rp = new Float32Array(G * R * 6); ribG.setAttribute('position', new THREE.BufferAttribute(rp, 3)); const ribs = new THREE.LineSegments(ribG, kit.keep(new THREE.LineBasicMaterial({ color: 0x55585c }))); ribs.frustumCulled = false; root.add(canopy, shaft, ribs);
  let last = '';
  const shape = (inv: number, torn = 0, shut = 0, flap = 0) => {
    const key = `${inv.toFixed(3)}|${torn.toFixed(2)}|${shut.toFixed(3)}|${flap.toFixed(3)}`; if (key === last) return; last = key;
    for (let i = 0; i <= R; i++) for (let k = 0; k < N; k++) {
      const u = i / R, a = (k / N) * Math.PI * 2, rib = (k % A) / A, between = Math.sin(Math.PI * rib), gore = Math.floor(k / A), rag = torn * (Math.sin(gore * 12.9 + 1) > 0.1 ? 1 : 0.15);
      const open = 1 - shut, rad = r * (Math.sin(u * 1.25) / Math.sin(1.25)) * (1 - 0.045 * between * u) * (0.06 + 0.94 * open);
      let y = H + r * (0.42 * (Math.cos(u * 1.25) - 1) * (1 - 2.1 * inv) * open - 1.05 * u * shut); y -= 0.02 * between * u * open * (1 - inv) - flap * 0.02 * u * Math.sin(a * 3 + gore);
      y -= rag * between * u * u * 0.30; const rr = rad * (1 - rag * between * u * 0.45) * (1 - 0.18 * inv * u); pos.set([Math.cos(a) * rr, y, Math.sin(a) * rr], (i * N + k) * 3);
    }
    for (let g = 0; g < G; g++) for (let i = 0; i < R; i++) for (const e of [0, 1]) { const s = ((i + e) * N + g * A) * 3, d = (g * R + i) * 6 + e * 3; rp[d] = pos[s]!; rp[d + 1] = pos[s + 1]! - 0.004; rp[d + 2] = pos[s + 2]!; }
    geo.getAttribute('position').needsUpdate = true; ribG.getAttribute('position').needsUpdate = true; geo.computeVertexNormals();
  };
  shape(0); return { root, shape };
}

/** Bicycle along +z, wheels on y = 0. */
export function bicycle(kit: Kit): { root: THREE.Group; wheels: THREE.Object3D[]; crank: THREE.Group; saddle: number; bar: V3 } {
  const root = new THREE.Group(), mat = kit.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.3 })), c = 0x1f4d3a, t = (a: V3, b: V3, r = 0.016) => paint(rod(a, b, r), c), k = 0x0a0a0b;
  root.add(new THREE.Mesh(kit.keep(mergeGeometries([t([0, 0.34, -0.5], [0, 0.30, -0.02], 0.011), t([0, 0.30, -0.02], [0, 0.82, -0.2]), t([0, 0.30, -0.02], [0, 0.78, 0.38], 0.019), t([0, 0.76, -0.18], [0, 0.84, 0.35]), t([0, 0.34, -0.5], [0, 0.76, -0.18], 0.010), t([0, 0.34, 0.56], [0, 1.0, 0.33], 0.014), paint(rod([-0.28, 1.04, 0.30], [0.28, 1.04, 0.30], 0.012), 0x9a9a98), paint(new THREE.SphereGeometry(0.11, 12, 8).scale(0.9, 0.35, 1.3).translate(0, 0.93, -0.22), 0x24140a), paint(rod([0, 0.8, -0.2], [0, 0.92, -0.22], 0.012), 0x9a9a98)])!), mat));
  const lamp = new THREE.Mesh(kit.keep(mergeGeometries([paint(new THREE.SphereGeometry(0.045, 10, 8).translate(0, 0.96, 0.42), 0xfff3d8), paint(new THREE.SphereGeometry(0.03, 8, 6).translate(0, 0.7, -0.36), 0xff1a08)])!), kit.keep(new THREE.MeshBasicMaterial({ vertexColors: true }))); (lamp.material as THREE.MeshBasicMaterial).color.setScalar(5); root.add(lamp);
  const g = kit.keep(mergeGeometries([paint(new THREE.TorusGeometry(0.32, 0.018, 8, 36).rotateY(Math.PI / 2), k), ...Array.from({ length: 9 }, (_, i) => paint(rod([0, -0.31, 0], [0, 0.31, 0], 0.0016, 4).rotateX((i * Math.PI) / 9), 0x9a9a98))])!);
  const wheels = [-0.5, 0.56].map((z) => { const w = new THREE.Mesh(g, mat); w.position.set(0, 0.34, z); root.add(w); return w; });
  const crank = new THREE.Group(); crank.position.set(0, 0.30, -0.02); crank.add(new THREE.Mesh(kit.keep(mergeGeometries([paint(rod([0.07, 0, 0], [0.07, 0.17, 0], 0.01), 0x9a9a98), paint(rod([-0.07, 0, 0], [-0.07, -0.17, 0], 0.01), 0x9a9a98), paint(box(0.1, 0.02, 0.08, 0.13, 0.17, 0), k), paint(box(0.1, 0.02, 0.08, -0.13, -0.17, 0), k)])!), mat)); root.add(crank);
  return { root, wheels, crank, saddle: 0.96, bar: [0.26, 1.05, 0.29] };
}

/** Clinker rowing boat along +z, waterline at y = 0. */
export function rowingBoat(kit: Kit): { root: THREE.Group; oars: THREE.Group[] } {
  const root = new THREE.Group(), st = 13, ring = (u: number, inner: number): V3[] => { const w = 0.62 * Math.sin(Math.PI * (0.10 + 0.78 * u)) ** 0.75 - inner, z = -1.6 + 3.3 * u, sheer = 0.34 + 0.22 * (u - 0.45) ** 2 * 4, keel = -0.16 + 0.42 * Math.max(0, u - 0.78) ** 1.3 * 4 + inner; return Array.from({ length: 15 }, (_, i) => { const q = (i / 14) * 2 - 1, a = Math.abs(q); return [Math.sign(q) * w * a ** 0.55, keel + (sheer - keel) * a ** 2.4 + 0.008 * Math.sin(a * 22), z] as V3; }); };
  const skin = (inner: number) => { const pos: number[] = [], idx: number[] = []; for (let i = 0; i < st; i++) pos.push(...ring(i / (st - 1), inner).flat()); for (let r = 0; r < st - 1; r++) for (let k = 0; k < 14; k++) { const a = r * 15 + k; idx.push(a, a + 1, a + 16, a, a + 16, a + 15); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  const wood = 0x6b3f1c, white = 0xe8e0cc, mat = kit.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }));
  const parts = [paint(skin(0), white), paint(skin(0.02), wood), ...[-0.75, 0.05, 0.95].map((z) => paint(box(1.05 - 0.2 * Math.abs(z), 0.03, 0.24, 0, 0.2, z), wood)), paint(rod([0, 0.4, 1.62], [0, 1.0, 1.62], 0.014), wood)];
  root.add(new THREE.Mesh(kit.keep(mergeGeometries(parts)!), mat));
  const lamp = new THREE.Mesh(kit.keep(new THREE.SphereGeometry(0.06, 12, 10)), kit.keep(new THREE.MeshBasicMaterial({ color: 0xffa040 }))); (lamp.material as THREE.MeshBasicMaterial).color.multiplyScalar(6); lamp.position.set(0, 1.03, 1.62); root.add(lamp);
  const og = kit.keep(mergeGeometries([paint(rod([-0.42, 0, 0], [1.35, 0, 0], 0.019), 0x9a7340), paint(box(0.5, 0.012, 0.13, 1.55, 0, 0), 0x9a7340)])!), oars = [1, -1].map((s) => { const o = new THREE.Group(), m = new THREE.Mesh(og, mat); if (s < 0) m.rotation.y = Math.PI; o.add(m); o.position.set(s * 0.58, 0.42, -0.1); root.add(o); return o; });
  return { root, oars };
}
