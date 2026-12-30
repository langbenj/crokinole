/**
 * Coarser levels of the people: more lists of triangles over the same points, one after the other in one index (made by tools/people-pack, the forearms' by forearm.ts).
 * Which list is drawn follows from how large a mistake of so many millimeters is on the screen: always less than a pixel, so nobody sees it change. The shadow has a list of its own.
 */
import * as THREE from 'three';

/** index: triangles over the mesh's points. err: how far they may lie from the real thing, metres. */
export interface Coarse { index: ArrayLike<number>; err: number; shadow?: boolean }
export interface Level { start: number; count: number; err: number }
/** The coarser levels that came with the file, kept with each mesh until it has its final shape: levels.ts dressLevels(). */
export async function coarse(meshes: THREE.SkinnedMesh[], parser: { getDependency(type: string, index: number): Promise<unknown> }): Promise<void> {
  await Promise.all(meshes.map(async (m) => {
    const l = m.geometry.userData['levels'] as { at: number; err: number; shadow?: boolean }[] | undefined; if (!l) return;
    m.userData['coarse'] = await Promise.all(l.map(async ({ at, err, shadow }): Promise<Coarse> => ({ index: ((await parser.getDependency('accessor', at)) as THREE.BufferAttribute).array as ArrayLike<number>, err, ...(shadow ? { shadow } : {}) })));
  }));
}
/** Largest mistake on the screen, pixels, and how much smaller it has to be before a coarser level is taken: at the border nothing flickers. */
export const MOST = 0.7, CALM = 0.8;

/** Which level to draw at so many pixels to the metre. levels: fine to coarse. */
export function pick(levels: readonly { err: number }[], now: number, pixels: number): number {
  let i = Math.min(now, levels.length - 1); while (i > 0 && levels[i]!.err * pixels > MOST) i--;
  while (i + 1 < levels.length && levels[i + 1]!.err * pixels <= MOST * CALM) i++; return i;
}

/** Room for a mesh whatever its bones do: a ball round every bone that pulls at it. A point lies between where its bones want it, so it is never outside what these balls enclose. */
export class Balls {
  private readonly bones: THREE.Object3D[] = []; private readonly r: number[] = []; private readonly at = new THREE.Vector3();
  constructor(mesh: THREE.SkinnedMesh) {
    const g = mesh.geometry, P = g.getAttribute('position'), J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), sk = mesh.skeleton, far = new Map<number, number>(), v = this.at, home = sk.boneInverses.map((m) => new THREE.Vector3().setFromMatrixPosition(m.clone().invert()));
    let give = 0; for (const m of g.morphAttributes.position ?? []) for (let i = 0; i < m.count; i++) give = Math.max(give, Math.hypot(m.getX(i), m.getY(i), m.getZ(i)));
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix); for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > 0) { const b = J.getComponent(i, k), d = v.distanceTo(home[b]!); if (d > (far.get(b) ?? 0)) far.set(b, d); } }
    for (const [b, d] of far) { this.bones.push(sk.bones[b]!); this.r.push(d + Math.min(0.06, 1.5 * give) + 0.002); }
  }
  /** False when all of it is on the far side of one plane of the view. */
  seen(f: THREE.Frustum): boolean {
    for (const p of f.planes) { let out = true; for (let i = 0; out && i < this.r.length; i++) out = p.distanceToPoint(this.at.setFromMatrixPosition(this.bones[i]!.matrixWorld)) < -this.r[i]!; if (out && this.r.length) return false; } return true;
  }
  /** How far in front of the camera the nearest of it can be, metres. */
  near(cam: THREE.Camera): number {
    let z = Infinity; for (let i = 0; i < this.r.length; i++) z = Math.min(z, -this.at.setFromMatrixPosition(this.bones[i]!.matrixWorld).applyMatrix4(cam.matrixWorldInverse).z - this.r[i]!); return Math.max(0.05, z);
  }
}

const SIZE = new THREE.Vector2();
/** Height of what is being drawn to, in its own pixels. */
export const tall = (r: THREE.WebGLRenderer) => Math.max(1, r.getRenderTarget()?.height ?? r.getDrawingBufferSize(SIZE).y);

/** Once everything about the mesh is final: all lists in one index, the right one chosen for every picture, and nothing drawn that is out of the picture. */
export function dressLevels(meshes: THREE.SkinnedMesh[]): void {
  for (const m of meshes) {
    if (!m.isSkinnedMesh) continue; const g = m.geometry, balls = new Balls(m); m.frustumCulled = true; (m as unknown as { intersectsFrustum(f: THREE.Frustum): boolean }).intersectsFrustum = (f) => balls.seen(f);
    const more = (m.userData['coarse'] as Coarse[] | undefined) ?? [], full = g.index; delete m.userData['coarse']; if (!more.length || !full) continue;
    const seen = more.filter((c) => !c.shadow && c.index.length < full.count).sort((a, b) => a.err - b.err), dark = more.find((c) => c.shadow), all = [{ index: full.array as ArrayLike<number>, err: 0 }, ...seen, ...(dark ? [dark] : [])];
    const ix = new (g.getAttribute('position').count > 65535 ? Uint32Array : Uint16Array)(all.reduce((n, c) => n + c.index.length, 0)); let at = 0; const parts = all.map((c): Level => { ix.set(c.index, at); at += c.index.length; return { start: at - c.index.length, count: c.index.length, err: c.err }; });
    g.setIndex(new THREE.BufferAttribute(ix, 1)); const shade = dark ? parts.pop()! : parts[0]!, state = { parts, shade, now: 0, force: -1 }; m.userData['levels'] = state; g.setDrawRange(0, parts[0]!.count);
    const before = m.onBeforeRender; m.onBeforeRender = (r, s, cam, geo, mat, grp) => {
      before.call(m, r, s, cam, geo, mat, grp); state.now = state.force >= 0 ? Math.min(state.force, parts.length - 1) : pick(parts, state.now, (cam.projectionMatrix.elements[5]! * tall(r)) / 2 / balls.near(cam)); const p = parts[state.now]!; g.setDrawRange(p.start, p.count);
    };
    m.onBeforeShadow = () => { g.setDrawRange(shade.start, shade.count); }; m.onAfterShadow = () => { const p = parts[state.now]!; g.setDrawRange(p.start, p.count); };
  }
}
