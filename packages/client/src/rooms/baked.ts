/** Shared by the cottage, hall and cafe: loads a baked room, hangs picture backdrops, plays Blender clips as gags. */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import type { AmbientCube, Kit } from './kit.ts';
import type { Cue, Gag } from './gags.ts';

/** Numbers written by tools/blender/rooms-b/make.py. */
export interface LightInfo { max: number; probes: Record<string, number[][]> }

export async function loadBaked(ctx: RoomCtx, info: LightInfo, o: { gloss?: number } = {}) {
  const { kit, env, root } = ctx;
  const dir = `models/rooms/${env}/`;
  const low = kit.high ? '' : '-low';
  const [g, map, environment] = await Promise.all([kit.glb(`${dir}room${low}.glb`), kit.texture(`${dir}light${low}.webp`), kit.environment(`${dir}env.hdr`)]);
  g.scene.traverse((c) => { // real refraction draws the whole room a second time: plain see-through glass will do
    const m = (c as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
    if (m?.transmission) { m.transmission = 0; m.thickness = 0; m.transparent = true; m.opacity = 0.28; }
  });
  kit.lightmap(g.scene, map, info.max);
  const find = (n: string) => g.scene.children.find((c) => c.name.startsWith(n)) ?? new THREE.Group();
  const far = find('room'), near = find('near');
  far.traverse((c) => { // materials shared with the table set need their own copy
    const m = c as THREE.Mesh; if (!m.isMesh) return;
    const src = m.material as THREE.MeshStandardMaterial, mat = src.clone();
    delete mat.userData['crokLightmapped']; kit.noDiffuseEnvironment(mat); bakedOnly(mat);
    m.material = kit.own(mat);
  });
  g.scene.traverse((c) => {
    const m = c as THREE.Mesh; if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    let live = false; for (let p: THREE.Object3D | null = m; p; p = p.parent) live ||= p === near;
    m.castShadow = live && !mat.transparent; m.receiveShadow = live;
    if (mat.transparent) mat.depthWrite = false;
    const metal = mat.metalness > 0.7 && !mat.metalnessMap;
    if (metal) mat.lightMap = null; // the baker leaves bare metal black, and it shows only reflections anyway
    mat.envMapIntensity = (o.gloss ?? 1) * (metal ? 1.25 : 1);
    m.matrixAutoUpdate = false; m.updateMatrix();
  });
  root.add(g.scene);
  const probe = (k: string) => { const c = info.probes[k]; if (!c) throw new Error(`${env}: no light probe ${k}`); return c as unknown as AmbientCube; };
  return { scene: g.scene, far, near, environment, probe };
}

/**
 * A photo on a half cylinder round the room. azimuth in degrees: 0 = +z, 180 = -z; span = degrees the photo covers.
 * It goes on mirrored to both sides and its top and bottom rows are stretched. Same placing as props.py picture_wall().
 */
export async function backdrop(kit: Kit, path: string, o: { azimuth: number; strength: number; aspect: number; span?: number; radius?: number; horizon?: number; eye?: number; tint?: THREE.ColorRepresentation }): Promise<THREE.Mesh> {
  const R = o.radius ?? 30, span = o.span ?? 120, over = 0.6;
  const h = R * THREE.MathUtils.degToRad(span / o.aspect);
  const geo = kit.keep(new THREE.PlaneGeometry(1, 1, 64, 1));
  const p = geo.getAttribute('position') as THREE.BufferAttribute, uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), a = THREE.MathUtils.degToRad(o.azimuth - x * 180); // u grows to the viewer's right
    const v = y < 0 ? -over : 1 + over;
    uv.setXY(i, 0.5 + (x * 180) / span, v);
    p.setXYZ(i, R * Math.sin(a), (o.eye ?? 0.46) + (v - (o.horizon ?? 0.5)) * h, R * Math.cos(a));
  }
  geo.computeBoundingSphere();
  const map = await kit.texture(path, { flipY: true });
  map.wrapS = THREE.MirroredRepeatWrapping; map.wrapT = THREE.ClampToEdgeWrapping;
  const mat = kit.keep(new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, fog: false }));
  mat.color.set(o.tint ?? 0xffffff).multiplyScalar(o.strength);
  const m = new THREE.Mesh(geo, mat); m.name = 'backdrop'; m.renderOrder = -10;
  return m;
}

/** The far room is fully baked, key lamp included, so live lamps must not light it twice. */
function bakedOnly(mat: THREE.Material): void {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.directDiffuse = vec3( 0.0 );\n\treflectedLight.directSpecular = vec3( 0.0 );');
  };
  mat.customProgramCacheKey = () => 'crokBakedOnly';
}

/** One posed model with a clip that covers the whole joke. */
export interface Act { root: THREE.Object3D; pose(t: number): void }

export function act(root: THREE.Object3D, clip: THREE.AnimationClip): Act {
  const mixer = new THREE.AnimationMixer(root);
  const a = mixer.clipAction(clip); a.play(); a.loop = THREE.LoopOnce; a.clampWhenFinished = true;
  root.traverse((c) => { c.frustumCulled = false; });
  return { root, pose(t) { a.enabled = true; a.paused = false; a.time = Math.min(t, clip.duration - 1e-4); a.weight = 1; mixer.update(0); } };
}

export function gag(o: { id: string; duration: number; side: -1 | 0 | 1; cues?: Cue[]; play(t: number): void; reset?(): void; show?: THREE.Object3D[]; stay?: true }): Gag {
  const set = (v: boolean) => { for (const s of o.show ?? []) s.visible = v; };
  set(false);
  const g: Gag = { id: o.id, duration: o.duration, side: o.side, play(t) { set(true); o.play(t); }, reset() { set(false); o.reset?.(); } };
  if (o.cues) g.cues = o.cues; if (o.stay) g.stay = true;
  return g;
}

export function shadows(o: THREE.Object3D, cast = true, receive = true): void {
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = cast; c.receiveShadow = receive; } });
}
