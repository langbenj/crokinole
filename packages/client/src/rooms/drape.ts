/** A small cloth, worked out once when the room loads and then played back, so a gag stays a pure function of time. */
import * as THREE from 'three';

export interface DrapeOptions {
  width: number; height: number; nx: number; ny: number;
  /** Top left corner and the direction the top edge runs. The cloth hangs down from it. */
  origin: THREE.Vector3; along: THREE.Vector3;
  /** Grid points held in place, with the time each lets go. */
  pins: { i: number; j: number; until: number }[];
  /** Solid boxes [min, max] and the floor height. */
  boxes: [THREE.Vector3, THREE.Vector3][]; floor: number;
  seconds: number; fps?: number;
}

export function drape(o: DrapeOptions): { geometry: THREE.BufferGeometry; pose(t: number): void } {
  const { nx, ny } = o, n = (nx + 1) * (ny + 1), fps = o.fps ?? 30, frames = Math.ceil(o.seconds * fps) + 1, sub = 6;
  const g = new THREE.PlaneGeometry(1, 1, nx, ny), P = new Float32Array(n * 3), Q = new Float32Array(n * 3), store = new Float32Array(frames * n * 3);
  const at = (i: number, j: number) => (j * (nx + 1) + i), dx = o.width / nx, dy = o.height / ny;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { // a hair of slack lets the top edge sag between its ties
    const k = at(i, j) * 3, u = i / nx, sag = 0.05 * Math.sin(u * Math.PI) + 0.02 * Math.sin(u * Math.PI * 3);
    P[k] = o.origin.x + o.along.x * dx * i * 0.985; P[k + 1] = o.origin.y - dy * j - sag; P[k + 2] = o.origin.z + o.along.z * dx * i * 0.985 + 0.02 * Math.sin(i * 0.9 + j);
  }
  Q.set(P);
  const C: [number, number, number, number][] = [];
  const link = (a: number, b: number, l: number, s: number) => C.push([a * 3, b * 3, l, s]);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    if (i < nx) link(at(i, j), at(i + 1, j), dx, 1); if (j < ny) link(at(i, j), at(i, j + 1), dy, 1);
    if (i < nx && j < ny) { const d = Math.hypot(dx, dy); link(at(i, j), at(i + 1, j + 1), d, 0.35); link(at(i + 1, j), at(i, j + 1), d, 0.35); }
    if (i < nx - 1) link(at(i, j), at(i + 2, j), 2 * dx, 0.12); if (j < ny - 1) link(at(i, j), at(i, j + 2), 2 * dy, 0.12);
  }
  const pin = o.pins.map((p) => ({ k: at(p.i, p.j) * 3, until: p.until, x: P[at(p.i, p.j) * 3]!, y: P[at(p.i, p.j) * 3 + 1]!, z: P[at(p.i, p.j) * 3 + 2]! }));
  const dt = 1 / fps / sub, gdt = 9.81 * dt * dt, r = 0.012, grip = 0.3;
  const step = (time: number, damp: number) => {
    for (let k = 0; k < n * 3; k += 3) for (let c = 0; c < 3; c++) { const x = P[k + c]!, v = (x - Q[k + c]!) * damp; Q[k + c] = x; P[k + c] = x + v - (c === 1 ? gdt : 0); }
    for (let it = 0; it < 9; it++) {
      for (const [a, b, l, s] of C) {
        const x = P[b]! - P[a]!, y = P[b + 1]! - P[a + 1]!, z = P[b + 2]! - P[a + 2]!, d = Math.hypot(x, y, z) || 1e-6, f = ((d - l) / d) * 0.5 * s;
        P[a]! += x * f; P[a + 1]! += y * f; P[a + 2]! += z * f; P[b]! -= x * f; P[b + 1]! -= y * f; P[b + 2]! -= z * f;
      }
      for (const p of pin) if (time < p.until) { P[p.k] = p.x; P[p.k + 1] = p.y; P[p.k + 2] = p.z; }
    }
    for (let k = 0; k < n * 3; k += 3) {
      let hit = false;
      if (P[k + 1]! < o.floor + r) { P[k + 1] = o.floor + r; hit = true; }
      for (const [lo, hi] of o.boxes) {
        const x = P[k]!, y = P[k + 1]!, z = P[k + 2]!;
        if (x > lo.x - r && x < hi.x + r && y > lo.y - r && y < hi.y + r && z > lo.z - r && z < hi.z + r) {
          const d = [hi.y + r - y, x - lo.x + r, hi.x + r - x, z - lo.z + r, hi.z + r - z], m = d.indexOf(Math.min(...d)); hit = true;
          if (m === 0) P[k + 1] = hi.y + r; else if (m === 1) P[k] = lo.x - r; else if (m === 2) P[k] = hi.x + r; else if (m === 3) P[k + 2] = lo.z - r; else P[k + 2] = hi.z + r;
        }
      }
      if (hit) { P[k] = Q[k]! + (P[k]! - Q[k]!) * grip; P[k + 2] = Q[k + 2]! + (P[k + 2]! - Q[k + 2]!) * grip; Q[k] = P[k]!; Q[k + 2] = P[k + 2]!; Q[k + 1] = P[k + 1]!; } // cloth on cloth hardly slides
    }
  };
  for (let i = 0; i < 90 * sub; i++) step(-1, 0.985);
  for (let f = 0; f < frames; f++) { store.set(P, f * n * 3); for (let s = 0; s < sub; s++) step((f + s / sub) / fps, 0.9985); }
  const pos = g.getAttribute('position') as THREE.BufferAttribute; let last = -1;
  const pose = (t: number) => {
    const f = Math.max(0, Math.min(frames - 1, t * fps)), a = Math.floor(f), b = Math.min(frames - 1, a + 1), k = f - a; if (f === last) return; last = f;
    const arr = pos.array as Float32Array; for (let i = 0; i < n * 3; i++) arr[i] = store[a * n * 3 + i]! * (1 - k) + store[b * n * 3 + i]! * k;
    pos.needsUpdate = true; g.computeVertexNormals();
  };
  pose(0); g.boundingSphere = new THREE.Sphere(o.origin.clone(), 12);
  return { geometry: g, pose };
}
