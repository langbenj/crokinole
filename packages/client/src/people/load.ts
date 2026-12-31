/** Fetches a person's mesh and dresses it. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { coarse, tall } from './levels.ts';
import type { FaceLight } from './materials.ts';

export async function loadPerson(file: string, mats: Record<string, THREE.Material>, light: FaceLight): Promise<{ model: THREE.Object3D; meshes: THREE.SkinnedMesh[] }> {
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}models/people/${file}.glb`);
  const meshes: THREE.SkinnedMesh[] = [];
  g.scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh; if (!m.isMesh) return;
    const name = (m.material as THREE.Material).name, mat = mats[name];
    if (!mat) throw new Error(`people: no material for ${name}`);
    (m.material as THREE.Material).dispose(); m.material = mat; meshes.push(m);
    m.frustumCulled = false; // bounds of the bind pose say nothing about the seated pose
    const clear = mat.transparent;
    m.castShadow = !clear && !['eye', 'lash', 'mouth', 'tongue', 'gum', 'teeth', 'gold' /* a chain on the skin: its shadow was a gray speck on the shirt */].includes(name); m.receiveShadow = !clear;
    m.renderOrder = { lidshade: 1, lash: 1.5, cornea: 2, wet: 3, haircard: 4 }[name] ?? 0;
    if ((name === 'hair' || name === 'haircard') && !m.geometry.getAttribute('_lock')) m.geometry.setAttribute('_lock', new THREE.BufferAttribute(new Int8Array(m.geometry.getAttribute('position').count * 4), 4, true)); // an older file: it stays as stiff as it was
    if (name === 'lash') halves(m.geometry);
    m.onBeforeRender = (r, _s, camera) => { light.sync(camera, r.toneMappingExposure); light.uniforms.fPixel.value = 2 / tall(r); };
  });
  await coarse(meshes, g.parser); return { model: g.scene, meshes };
}
/** Every lash is five points: two pairs across it and its tip. Which way each point lies from the middle of the hair, so that the shader can widen it. */
export function halves(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position'), h = new Float32Array(p.count * 3);
  for (let i = 0; i + 4 < p.count; i += 5) for (const [a, b] of [[i, i + 1], [i + 1, i], [i + 2, i + 3], [i + 3, i + 2]] as const) h.set([(p.getX(a) - p.getX(b)) / 2, (p.getY(a) - p.getY(b)) / 2, (p.getZ(a) - p.getZ(b)) / 2], a * 3);
  g.setAttribute('_half', new THREE.BufferAttribute(h, 3));
}
