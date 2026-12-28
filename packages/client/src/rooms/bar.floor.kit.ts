/** Things the bar's floor needs: people lit where they stand, chairs, tables, pints that empty, shadows, a string of sausages. */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import type { BarShared } from './bar.shared.ts';
import { FLOOR, type AmbientCube } from './kit.ts';
import { Actor, ghost, gone } from './people.ts';
import { Beast, contact } from './beast.ts';
import { Person, type Place } from './life.ts';

const M = new THREE.Matrix4(), N = new THREE.Matrix4(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), Q = new THREE.Quaternion(), P = new THREE.Vector3(), LAMP = new THREE.Vector3();

/** Many copies of a small model, one draw call for each of its materials. */
export class Many {
  readonly meshes: { mesh: THREE.InstancedMesh; own: THREE.Matrix4 }[] = [];
  readonly group = new THREE.Group();
  constructor(src: THREE.Object3D, readonly n: number) {
    src.updateMatrixWorld(true); const inv = src.matrixWorld.clone().invert();
    src.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const mesh = new THREE.InstancedMesh(m.geometry, m.material, n); mesh.name = m.name; mesh.frustumCulled = false; mesh.renderOrder = m.renderOrder;
      for (let i = 0; i < n; i++) mesh.setMatrixAt(i, HIDE); this.meshes.push({ mesh, own: inv.clone().multiply(m.matrixWorld) }); this.group.add(mesh);
    });
  }
  set(i: number, m: THREE.Matrix4 | null): void { for (const k of this.meshes) { k.mesh.setMatrixAt(i, m ? N.multiplyMatrices(m, k.own) : HIDE); k.mesh.instanceMatrix.needsUpdate = true; } }
  dispose(): void { for (const k of this.meshes) k.mesh.dispose(); }
}

/** A pint. Move it like any object; level 0..1 is how full it is. */
export class Glass extends THREE.Object3D { level = 0.9; on = true; at(x: number, y: number, z: number): this { this.position.set(x, y, z); this.rotation.set(0, 0, 0); return this; } }
export class Pints extends Many {
  readonly glasses: Glass[] = [];
  take(level = 0.9): Glass { const g = new Glass(); g.level = level; this.glasses.push(g); if (this.glasses.length > this.n) throw new Error('out of pints'); return g; }
  flush(): void {
    this.glasses.forEach((g, i) => {
      if (!g.on) { this.set(i, null); return; }
      g.updateMatrix(); const l = Math.max(0, Math.min(1, g.level));
      for (const k of this.meshes) {
        const n = k.mesh.name; k.mesh.instanceMatrix.needsUpdate = true;
        if (/glass/.test(n)) k.mesh.setMatrixAt(i, N.multiplyMatrices(g.matrix, k.own));
        else if (l < 0.03) k.mesh.setMatrixAt(i, HIDE);
        else if (/foam/.test(n)) k.mesh.setMatrixAt(i, N.multiplyMatrices(g.matrix, M.makeTranslation(0, -0.108 * (1 - l), 0)).multiply(k.own));
        else k.mesh.setMatrixAt(i, N.multiplyMatrices(g.matrix, M.makeScale(1 - 0.10 * (1 - l), l, 1 - 0.10 * (1 - l)).setPosition(0, 0.012 * (1 - l), 0)).multiply(k.own));
      }
    });
  }
}

export interface Member { who: Person; cube: THREE.Vector3[]; gain: number; next: number }
export function floorKit(ctx: RoomCtx, shared: Pick<BarShared, 'light'>) {
  const { kit, root } = ctx, low = kit.high ? '' : '-low', cast: Member[] = [];
  /**
   * People also get a little of the lamp over the board on the sides that face it, more the nearer they stand,
   * so their faces read from the chairs.
   */
  const set = (values: THREE.Vector3[], c: AmbientCube, k = 1, x = 0, z = 0, gain = 0) => {
    const d = Math.hypot(x, z) || 1, near = 0.8 + 2.2 * Math.max(0, Math.min(1, (3.0 - d) / 1.4)) ** 1.5;
    values.forEach((v, i) => { P.set(...c[i]!); const face = i === (x < 0 ? 0 : 1) ? Math.abs(x) / d : i === (z < 0 ? 4 : 5) ? Math.abs(z) / d : 0; if (gain && face) P.add(LAMP.set(0.125, 0.082, 0.046).multiplyScalar(gain * near * face)); v.lerp(P, k); });
  };
  const spots = new Many(contact(kit, 1, 1, 0.62), 14); root.add(spots.group); for (const s of spots.meshes) s.mesh.renderOrder = 1; let nSpot = 0;
  const self = {
    kit, root, cast, spots,
    /** Somebody new, lit for wherever he goes. */
    async person(name: string, at: Place, seed: number, gain = 1.35): Promise<Person> {
      if (gone(ctx.env, name)) { const a = await ghost(kit, name); a.root.position.set(at.x, FLOOR, at.z); root.add(a.root); return new Person(a, at, seed); }
      const g = await kit.glb(`models/rooms/common/people/${name}${low}.glb`), cube = kit.ambient(g.scene, shared.light(at.x, at.z, gain), 0.5), a = new Actor(name, g.scene);
      a.root.position.set(at.x, FLOOR, at.z); a.root.rotation.y = at.yaw; a.root.visible = false; root.add(a.root); const who = new Person(a, at, seed); cast.push({ who, cube, gain, next: seed * 0.01 }); return who;
    },
    async beast(path: string, feet: string[], x: number, z: number, gain = 1.3, names: Record<string, string> = {}): Promise<Beast & { relight(x: number, z: number): void }> {
      const g = await kit.glb(`${path}${low}.glb`); g.scene.traverse((o) => { if (names[o.name]) o.name = names[o.name]!; }); const cube = kit.ambient(g.scene, shared.light(x, z, gain), 0.35), b = new Beast(g.scene, feet); b.root.name = `beast-${path.replace(/^.*\//, '')}`; b.root.visible = false; root.add(b.root);
      return Object.assign(b, { relight(X: number, Z: number) { set(cube, shared.light(X, Z, gain), 0.1); } });
    },
    /** A soft shadow under something; returns the function that moves it. */
    shadow(): (x: number, z: number, w: number, d: number, yaw?: number, y?: number) => void { const i = nSpot++; return (x, z, w, d, yaw = 0, y = 0.006) => spots.set(i, w ? M.compose(P.set(x, FLOOR + y, z), Q.setFromAxisAngle(UP, yaw), new THREE.Vector3(w, 1, d)) : null); },
    many(src: THREE.Object3D, n: number, x: number, z: number, gain = 1.2): Many { const m = new Many(src, n); kit.ambient(m.group, shared.light(x, z, gain), 0.6); root.add(m.group); return m; },
    /** Takes photographed furniture out of the scenery: every piece of it that lies wholly inside the box (x0, x1, z0, z1, top above the floor). */
    clear(x0: number, x1: number, z0: number, z1: number, top: number): void {
      root.traverse((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh || !/^near-(small|big)$/.test(m.name)) return;
        const g = m.geometry, pos = g.getAttribute('position'), ix = g.index; if (!ix) return; m.updateMatrix();
        const inside = new Uint8Array(pos.count); for (let i = 0; i < pos.count; i++) { P.fromBufferAttribute(pos, i).applyMatrix4(m.matrix); inside[i] = P.x > x0 && P.x < x1 && P.z > z0 && P.z < z1 && P.y > FLOOR - 0.02 && P.y < FLOOR + top ? 1 : 0; }
        const keep: number[] = []; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); if (!(inside[a] && inside[b] && inside[c])) keep.push(a, b, c); }
        if (keep.length < ix.count) g.setIndex(keep);
      });
    },
    /** The bar's own chair and round table, more of them. With a name they can be told apart, their shadows too. */
    furniture(chairs: Place[], tables: { x: number; z: number; r: number }[], from?: THREE.Object3D, name = ''): Many[] {
      const src = from ?? root.getObjectByName('chair-near')!, one = new THREE.Group(); src.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const c = new THREE.Mesh(m.geometry, m.material); m.updateWorldMatrix(true, false); c.applyMatrix4(src.matrixWorld.clone().invert().multiply(m.matrixWorld)); one.add(c); } });
      const dark = new Many(contact(kit, 1, 1, 0.62), chairs.length + tables.length), under = (i: number, x: number, z: number, w: number) => dark.set(i, M.compose(P.set(x, FLOOR + 0.006, z), Q.identity(), new THREE.Vector3(w, 1, w))); for (const m of dark.meshes) m.mesh.renderOrder = 1; root.add(dark.group);
      const x = chairs[0]?.x ?? 0, z = chairs[0]?.z ?? 0, C = self.many(one, chairs.length, x, z, 1.15);
      chairs.forEach((c, i) => { C.set(i, M.compose(P.set(c.x, 0, c.z), Q.setFromAxisAngle(UP, c.yaw + Math.PI), ONE)); under(i, c.x, c.z, 0.85); });
      let oak: THREE.MeshStandardMaterial | null = null; root.getObjectByName('table-set')?.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && !Array.isArray(m) && /oak/.test(m.name)) oak = m; });
      const lathe = (pts: [number, number][], n: number) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
      const top = lathe([[0, 0], [0.94, 0], [1, 0.010], [1, 0.026], [0.965, 0.034], [0, 0.034]], 56), uv = top.getAttribute('uv') as THREE.BufferAttribute, tp = top.getAttribute('position'); for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + tp.getX(i) * 0.17, 0.5 + tp.getZ(i) * 0.17);
      const foot = lathe([[0, 0], [0.21, 0], [0.215, 0.018], [0.06, 0.05], [0.035, 0.09], [0.030, 0.64], [0.075, 0.69], [0.09, 0.706], [0, 0.706]], 28); kit.keep(top); kit.keep(foot);
      const T = self.many(new THREE.Mesh(top, oak ?? kit.own(new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.45 }))), tables.length, x, z, 1.0), F = self.many(new THREE.Mesh(foot, kit.own(new THREE.MeshStandardMaterial({ color: 0x3a3734, roughness: 0.5, metalness: 0.6 }))), tables.length, x, z, 1.0);
      tables.forEach((t, i) => { T.set(i, M.compose(P.set(t.x, FLOOR + 0.706, t.z), Q.setFromAxisAngle(UP, i * 1.3), new THREE.Vector3(t.r, 1, t.r))); F.set(i, M.compose(P.set(t.x, FLOOR, t.z), Q.identity(), ONE)); under(chairs.length + i, t.x, t.z, t.r * 2.9); });
      if (name) { C.group.name = `${name}-chairs`; T.group.name = F.group.name = `${name}-table`; dark.group.name = `${name}-shadows`; }
      return [C, T, F];
    },
    relight(t: number): void { for (const c of cast) if (t > c.next) { c.next = t + 0.12; const p = c.who.actor.root.position; set(c.cube, shared.light(p.x, p.z, c.gain), 0.25, p.x, p.z, c.gain); } },
  };
  return self;
}
export type FloorKit = ReturnType<typeof floorKit>;

/** A smooth way through points, by distance. */
export function rail(pts: [number, number][]): { length: number; at(s: number): { x: number; z: number; yaw: number } } {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); c.arcLengthDivisions = 400; const length = c.getLength(), p = new THREE.Vector3(), d = new THREE.Vector3();
  return { length, at(s) { const u = Math.max(0, Math.min(1, s / length)); c.getPointAt(u, p); c.getTangentAt(u, d); const over = s - Math.max(0, Math.min(length, s)); return { x: p.x + d.x * over, z: p.z + d.z * over, yaw: Math.atan2(d.x, d.z) }; } };
}
