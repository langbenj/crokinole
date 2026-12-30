/**
 * Where light comes through skin: ears, the wings of the nose, fingers. How thick the flesh is under each point is measured once, when somebody is
 * loaded (some 20 to 60 ms), and goes with the point as `_thin`: 1 = like the rim of an ear, 0 = nothing comes through. The shader reads no picture for it.
 */
import * as THREE from 'three';

/** Flesh this much thicker lets a third of the light through, metres: gristle of an ear, a finger. No ray looks further than FAR. */
export const EAR = 0.0055, FINGER = 0.0095, FAR = 0.021;
const CELL = 0.008;
/** From thickness to the share that comes through, metres in. Nothing at FAR, so that a ray that finds no other side changes nothing by a jump. */
export const through = (d: number, depth: number): number => (d >= FAR ? 0 : Math.exp(-Math.max(0, d - 0.002) / depth) * Math.min(1, (FAR - d) / 0.006));

/** p, n: three numbers to a point, metres. where: how much a point counts (0 = it is not even measured). Points that share a place share the answer. */
export function thinness(p: ArrayLike<number>, n: ArrayLike<number>, index: ArrayLike<number>, where: (x: number, y: number, z: number) => number, depth: number): Float32Array {
  const count = p.length / 3, out = new Float32Array(count), key = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512), grid = new Map<number, number[]>(), c = (v: number) => Math.floor(v / CELL);
  const same = new Map<string, number>(), first = new Int32Array(count), want = new Float32Array(count);
  for (let i = 0; i < count; i++) { const k = `${Math.round(p[i * 3]! * 2e4)},${Math.round(p[i * 3 + 1]! * 2e4)},${Math.round(p[i * 3 + 2]! * 2e4)}`, f = same.get(k); if (f === undefined) same.set(k, i); first[i] = f ?? i; want[i] = where(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!); }
  // only what lies near a wanted point goes into the grid
  const near = new Set<number>(), w = (v: number) => Math.floor(v / FAR); for (let i = 0; i < count; i++) if (want[i]! > 0) { const x = w(p[i * 3]!), y = w(p[i * 3 + 1]!), z = w(p[i * 3 + 2]!); if (!near.has(-1 - key(x, y, z))) { near.add(-1 - key(x, y, z)); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) near.add(key(x + a, y + b, z + d)); } }
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]! * 3, b = index[t + 1]! * 3, d = index[t + 2]! * 3; if (!near.has(key(w(p[a]!), w(p[a + 1]!), w(p[a + 2]!)))) continue;
    const lx = c(Math.min(p[a]!, p[b]!, p[d]!)), hx = c(Math.max(p[a]!, p[b]!, p[d]!)), ly = c(Math.min(p[a + 1]!, p[b + 1]!, p[d + 1]!)), hy = c(Math.max(p[a + 1]!, p[b + 1]!, p[d + 1]!)), lz = c(Math.min(p[a + 2]!, p[b + 2]!, p[d + 2]!)), hz = c(Math.max(p[a + 2]!, p[b + 2]!, p[d + 2]!));
    for (let x = lx; x <= hx; x++) for (let y = ly; y <= hy; y++) for (let z = lz; z <= hz; z++) { const k = key(x, y, z), l = grid.get(k); if (l) l.push(t); else grid.set(k, [t]); }
  }
  /** From just under the skin inward to the nearest skin that looks the other way. */
  const cast = (i: number): number => {
    const dx = -n[i * 3]!, dy = -n[i * 3 + 1]!, dz = -n[i * 3 + 2]!, ox = p[i * 3]!, oy = p[i * 3 + 1]!, oz = p[i * 3 + 2]!; let best = FAR, last = NaN;
    for (let s = 0; s <= best + CELL * 0.5; s += CELL * 0.5) {
      const k = key(c(ox + dx * s), c(oy + dy * s), c(oz + dz * s)); if (k === last) continue; last = k;
      for (const t of grid.get(k) ?? []) {
        const a = index[t]! * 3, b = index[t + 1]! * 3, d = index[t + 2]! * 3, ax = p[a]!, ay = p[a + 1]!, az = p[a + 2]!, ux = p[b]! - ax, uy = p[b + 1]! - ay, uz = p[b + 2]! - az, vx = p[d]! - ax, vy = p[d + 1]! - ay, vz = p[d + 2]! - az;
        const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz; if (det > -1e-12) continue; // only from within: the skin there looks along the ray
        const qx = ox - ax, qy = oy - ay, qz = oz - az, u = (qx * px + qy * py + qz * pz) / det; if (u < -0.001 || u > 1.001) continue;
        const rx = qy * uz - qz * uy, ry = qz * ux - qx * uz, rz = qx * uy - qy * ux, w = (dx * rx + dy * ry + dz * rz) / det; if (w < -0.001 || u + w > 1.001) continue;
        const at = (vx * rx + vy * ry + vz * rz) / det; if (at > 0.0004 && at < best) best = at;
      }
    }
    return best;
  };
  for (let i = 0; i < count; i++) if (first[i] === i && want[i]! > 0) out[i] = through(cast(i), depth) * want[i]!;
  // a point takes on half of what its neighbours have, three times: no spots, and no edge where the measuring ends
  const sum = new Float32Array(count), many = new Float32Array(count);
  for (let round = 0; round < 3; round++) {
    sum.fill(0); many.fill(0); for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) { const a = first[index[t + k]!]!, b = first[index[t + ((k + 1) % 3)]!]!; sum[a] = sum[a]! + out[b]!; many[a] = many[a]! + 1; sum[b] = sum[b]! + out[a]!; many[b] = many[b]! + 1; }
    for (let i = 0; i < count; i++) if (first[i] === i && many[i]) out[i] = out[i]! * 0.5 + (sum[i]! / many[i]!) * 0.5;
  }
  for (let i = 0; i < count; i++) out[i] = out[first[i]!]!; return out;
}

/** Ears and the wings of the nose, as they lie from the middle between the eyes, metres (x to the side, y up, z to the back of the head). Lids and lips are thin too, but behind them is the head. */
export function earsAndNose(x: number, y: number, z: number): number {
  const a = Math.abs(x); if (z > 0.055 && a > 0.05) return y > -0.085 && y < 0.035 ? 1 : 0;
  return a > 0.007 && a < 0.026 && z < 0.002 && y > -0.054 && y < -0.022 ? 0.7 : 0;
}

/** Measures a mesh in the shape it was built in and gives it `_thin`. */
export function thinSkin(mesh: THREE.Mesh, depth: number, where: (x: number, y: number, z: number) => number = () => 1): void {
  const g = mesh.geometry, P = g.getAttribute('position'), N = g.getAttribute('normal'), p = new Float32Array(P.count * 3), n = new Float32Array(P.count * 3), v = new THREE.Vector3(); mesh.updateWorldMatrix(true, false); const turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld).toArray(p, i * 3); v.fromBufferAttribute(N, i).applyMatrix3(turn).normalize().toArray(n, i * 3); }
  const t = thinness(p, n, g.index ? (g.index.array as ArrayLike<number>) : Array.from({ length: P.count }, (_, i) => i), where, depth), b = new Uint8Array(P.count); for (let i = 0; i < b.length; i++) b[i] = Math.round(Math.min(1, t[i]!) * 255);
  g.setAttribute('_thin', new THREE.BufferAttribute(b, 1, true));
}
