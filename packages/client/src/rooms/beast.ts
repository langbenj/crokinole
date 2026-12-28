/** Poses the rigged animals (tools/blender/rooms-b/rig.mjs): every joint rests with no rotation, front = +z, feet at y = 0. */
import * as THREE from 'three';
import type { AmbientCube, Kit } from './kit.ts';

export type Turn = [x: number, y?: number, z?: number];

export class Beast {
  readonly root = new THREE.Group();
  readonly bones: Record<string, THREE.Bone> = {};
  private readonly rest: Record<string, THREE.Vector3> = {};
  private readonly tmp = new THREE.Vector3();
  constructor(readonly model: THREE.Object3D, private readonly feet: string[]) {
    this.root.add(model); model.updateMatrixWorld(true);
    model.traverse((o) => {
      o.frustumCulled = false;
      if ((o as THREE.Bone).isBone) { this.bones[o.name] = o as THREE.Bone; this.rest[o.name] = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); }
    });
  }
  /** Turns are radians: x + = nose down / limb back, y + = to its left, z + = tip to its right. Unnamed joints go to rest. */
  pose(p: Record<string, Turn>, o: { drop?: number; grounded?: boolean } = {}): void {
    for (const [n, b] of Object.entries(this.bones)) { const r = p[n]; b.rotation.set(r?.[0] ?? 0, r?.[1] ?? 0, r?.[2] ?? 0, 'YXZ'); }
    const root = this.bones['root']!, rest = this.rest['root']!;
    root.position.copy(rest);
    if (o.grounded !== false) { // stand on whichever foot is lowest
      this.model.updateMatrixWorld(true);
      const inv = this.model.matrixWorld.clone().invert(); let low = Infinity;
      for (const f of this.feet) { this.tmp.setFromMatrixPosition(this.bones[f]!.matrixWorld).applyMatrix4(inv); low = Math.min(low, this.tmp.y - this.rest[f]!.y); }
      root.position.y -= low;
    }
    root.position.y -= o.drop ?? 0;
  }
  /** Hangs a thing from a joint; `at` = where it goes in the resting animal, metres. */
  hold(joint: string, thing: THREE.Object3D, at: [number, number, number]): void {
    thing.position.set(...at).sub(this.rest[joint]!); this.bones[joint]!.add(thing);
  }
  place(x: number, y: number, z: number, yaw: number): void { this.root.position.set(x, y, z); this.root.rotation.y = yaw; }
}

export async function loadBeast(kit: Kit, path: string, feet: string[], cube: AmbientCube, spec = 0.35): Promise<Beast> {
  const g = await kit.glb(`${path}${kit.high ? '' : '-low'}.glb`);
  kit.ambient(g.scene, cube, spec);
  const b = new Beast(g.scene, feet); b.root.name = `beast-${path.replace(/^.*\//, '')}`; return b; // by this name a film can take its place (public/films/*.json: hides)
}

/** Four-legged walk. ph = steps taken (1 = one full cycle), k = how much of it (0 = standing). */
export function trot(ph: number, k: number, swing = 0.5): Record<string, Turn> {
  const leg = (o: number) => { const a = (ph + o) * Math.PI * 2; return [Math.sin(a) * swing * k, Math.max(0, Math.cos(a)) * swing * 1.3 * k] as const; };
  const [fl, flb] = leg(0), [fr, frb] = leg(0.5), [hl, hlb] = leg(0.55), [hr, hrb] = leg(0.05);
  const s = Math.sin(ph * Math.PI * 2), c = Math.sin(ph * Math.PI * 4);
  return {
    armL: [fl], foreL: [flb], pawL: [-fl * 0.5 - flb * 0.4], armR: [fr], foreR: [frb], pawR: [-fr * 0.5 - frb * 0.4],
    legL: [hl], shinL: [hlb], footL: [-hl * 0.5 - hlb * 0.6], legR: [hr], shinR: [hrb], footR: [-hr * 0.5 - hrb * 0.6],
    root: [0.03 * c * k, 0.09 * s * k, 0.05 * s * k], spine: [0, -0.10 * s * k, 0], chest: [0.02 * c * k, -0.05 * s * k, -0.04 * s * k],
    tail1: [0, 0.16 * s * k, 0], tail2: [0, 0.2 * s * k, 0], tail3: [0, 0.2 * s * k, 0],
  };
}

/** Adds the turns of b to a. */
export function add(a: Record<string, Turn>, b: Record<string, Turn>): Record<string, Turn> {
  const o = { ...a };
  for (const [n, t] of Object.entries(b)) { const q = o[n]; o[n] = q ? [q[0] + t[0], (q[1] ?? 0) + (t[1] ?? 0), (q[2] ?? 0) + (t[2] ?? 0)] : t; }
  return o;
}

/** Takes a named piece out of a props file and gives it a clean pivot at its own origin. */
export function part(kit: Kit, file: THREE.Object3D, name: string, cube?: AmbientCube): THREE.Group {
  const n = file.getObjectByName(name); if (!n) throw new Error(`props: no ${name}`);
  const g = new THREE.Group(); g.name = name; g.add(kit.copy(n));
  if (cube) kit.ambient(g, cube, 0.5);
  return g;
}

/** Soft dark patch under something that has no live shadow. */
export function contact(kit: Kit, w: number, d: number, strength = 0.55): THREE.Mesh {
  const n = 64, px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(x / (n - 1) - 0.5, y / (n - 1) - 0.5) * 2; px[(y * n + x) * 4 + 3] = 255 * Math.max(0, 1 - r) ** 1.6; }
  const t = kit.keep(new THREE.DataTexture(px, n, n)); t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  const m = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2)), kit.keep(new THREE.MeshBasicMaterial({ map: t, color: 0x000000, transparent: true, opacity: strength, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })));
  m.position.y = 0.004; m.renderOrder = 1; return m;
}
