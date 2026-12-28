/// <reference types="node" />
/** The real opponent without a browser: his model is read from disk and his materials are blanks. Import this before opponent.ts is loaded. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const EXPR = ['concentrate', 'breath', 'smile', 'grin', 'laugh', 'pout', 'rueful', 'shut', 'down', 'smirk', 'brow'];
export async function manMaterials(): Promise<unknown> {
  return { byName: {}, light: { room() {}, sync() {} }, textures: [], expr: { wU: { value: new Float32Array(11) }, wL: { value: new Float32Array(11) }, wB: { value: new THREE.Vector2() } } };
}
export async function loadPerson(file: string): Promise<unknown> {
  const b = readFileSync(new URL(`../../public/models/people/${file}.glb`, import.meta.url)), g = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, ''), meshes: THREE.SkinnedMesh[] = [];
  g.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isMesh) meshes.push(o as THREE.SkinnedMesh); }); return { model: g.scene, meshes };
}
export const handMaterials = manMaterials;
