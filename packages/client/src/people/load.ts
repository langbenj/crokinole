/** Fetches a person's mesh and dresses it. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { FaceLight } from './materials.ts';

export async function loadPerson(file: string, mats: Record<string, THREE.Material>, light: FaceLight): Promise<{ model: THREE.Object3D; meshes: THREE.SkinnedMesh[] }> {
  const g = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/people/${file}.glb`);
  const meshes: THREE.SkinnedMesh[] = [];
  g.scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh; if (!m.isMesh) return;
    const name = (m.material as THREE.Material).name, mat = mats[name];
    if (!mat) throw new Error(`people: no material for ${name}`);
    (m.material as THREE.Material).dispose(); m.material = mat; meshes.push(m);
    m.frustumCulled = false; // bounds of the bind pose say nothing about the seated pose
    const clear = mat.transparent;
    m.castShadow = !clear && !['eye', 'lash', 'mouth', 'tongue', 'gum', 'teeth'].includes(name); m.receiveShadow = !clear;
    m.renderOrder = { lidshade: 1, cornea: 2, wet: 3, haircard: 4 }[name] ?? 0;
    m.onBeforeRender = (r, _s, camera) => light.sync(camera, r.toneMappingExposure);
  });
  return { model: g.scene, meshes };
}
