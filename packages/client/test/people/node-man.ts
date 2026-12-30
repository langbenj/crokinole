/// <reference types="node" />
/** The real opponent without a browser: his model is read from disk and his materials are blanks. Import this before opponent.ts is loaded. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RAY, type Character } from '../../src/people/cast.ts';
import { coarse } from '../../src/people/levels.ts';
import { HairSway } from '../../src/people/sway.ts';

export const EXPR = ['concentrate', 'breath', 'smile', 'grin', 'laugh', 'pout', 'rueful', 'shut', 'down', 'smirk', 'brow'];
export async function manMaterials(_quality?: string, who: Character = RAY): Promise<unknown> {
  return { byName: {}, sway: new HairSway(who.hair, new THREE.Vector3()), light: { room() {}, sync() {} }, textures: [], expr: { wU: { value: new Float32Array(11) }, wL: { value: new Float32Array(11) }, wB: { value: new THREE.Vector2() } } };
}
export async function loadPerson(file: string): Promise<unknown> {
  const b = readFileSync(new URL(`../../public/models/people/${file}.glb`, import.meta.url)), g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, ''), meshes: THREE.SkinnedMesh[] = [];
  g.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isMesh) meshes.push(o as THREE.SkinnedMesh); }); await coarse(meshes, g.parser); return { model: g.scene, meshes };
}
export const handMaterials = () => manMaterials();
