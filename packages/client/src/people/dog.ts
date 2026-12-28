/** The player's Rottweiler. He sits beside the chair, minds the room, and likes to be petted. Seat frame: the player at +z. Rig: tools/blender/dog/rig.mjs. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Quality } from '../contracts.ts';
import { Beast, type Turn } from '../rooms/beast.ts';
import { FLOOR } from '../rooms/kit.ts';
import type { Felt } from './petting.ts';
import { FILMED } from '../rooms/film.shader.ts';

const TAU = Math.PI * 2;
const wander = (t: number, s: number, f: number) => Math.sin(t * f * 6.283 + s * 1.7) * 0.6 + Math.sin(t * f * 2.71 + s * 4.1) * 0.4;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export interface Dog {
  readonly root: THREE.Group;
  /** What a click can hit. */
  readonly body: THREE.Object3D;
  /** Somebody turns to him: he looks up. */
  notice(on: boolean): void;
  /** 0..1 along the stroke, from between the ears to the back of the neck: where the palm lies and how. Null in between strokes. */
  stroke(u: number, at: THREE.Vector3, along: THREE.Vector3, up: THREE.Vector3): void;
  /** How much a hand is on him just now, 0..1. */
  touch(k: number): void;
  /** The hand on his head, in detail (petting.ts). */
  feel(f: Felt): void;
  /** Tip of his nose, seat frame. */
  nose(out: THREE.Vector3): THREE.Vector3;
  readonly eyes: THREE.Vector3;
  look(at: { x: number; y: number; z: number } | null): void;
  update(dt: number): void;
  /** On: he sits quite still and looks at the player, exactly as in the first picture of the petting film (petfilm.ts), so that film and model can change places unseen. */
  settle(on: boolean): void;
  /** Light as the film has it. */
  wear(tone: { tint: { value: unknown }; grade: { value: unknown } }): void;
  /** Some tables are wider: he sits this much further out. */
  gap(x: number): void;
  dispose(): void;
}

/** What makes the settled pose the one of the film's first picture, added joint by joint, and where he sits for it. Fitted to the film: tools/films/dog. */
export const FIRST: { at: { x: number; z: number; yaw: number; size: number }; turn: Record<string, Turn> } = { at: { x: 1.0740, z: 0.4879, yaw: -1.5928, size: 0.9892 }, turn: { chest: [-0.0201, 0.0419, 0.0149], neck: [0.0400, 0.0719, 0.0633], head: [0.0525, -0.0427, 0.0397], tail1: [-0.2238, -0.3, 0], tail2: [0.173, -0.0905, 0] } };

export async function createDog(quality: Quality): Promise<Dog> {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const g = await loader.loadAsync(`${import.meta.env.BASE_URL}models/pets/rottweiler${quality === 'high' ? '' : '-low'}.glb`), beast = new Beast(g.scene, ['pawL', 'pawR']), root = new THREE.Group(); root.name = 'rottweiler'; root.add(beast.root);
  // He is the dog of the petting film: his surface lies on the outline he has there, his coat is painted from it (tools/films/dog), and it is lit as the film is. So one can take the other's place unseen.
  const pets = `${import.meta.env.BASE_URL}models/pets/`, [coat, fit] = await Promise.all([new THREE.TextureLoader().loadAsync(`${pets}rottweiler-coat.webp`), fetch(`${pets}rottweiler${quality === 'high' ? '' : '-low'}.fit.bin`).then(async (r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)]);
  coat.flipY = false; coat.colorSpace = THREE.NoColorSpace; coat.anisotropy = 8; coat.generateMipmaps = true; coat.minFilter = THREE.LinearMipmapLinearFilter;
  const tone: Record<string, { value: unknown }> = { map: { value: coat }, tint: { value: new THREE.Vector3(0.8, 0.64, 0.464) }, expo: { value: 1 }, grade: { value: new THREE.Vector2(0.04, 1.06) } }, mats: THREE.Material[] = [];
  const fur = new THREE.ShaderMaterial({ name: 'rottweiler', uniforms: tone, vertexShader: `varying vec2 vUv;
#include <common>
#include <skinning_pars_vertex>
void main(){ vUv = uv; vec3 transformed = position;
#include <skinbase_vertex>
#include <skinning_vertex>
#include <project_vertex>
}`, fragmentShader: `varying vec2 vUv; uniform sampler2D map; ${FILMED}
void main(){ vec3 c = texture2D(map, vUv).rgb; c.g = min(c.g, max(c.r, c.b)); gl_FragColor = vec4(filmed(c), 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  g.scene.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return; mats.push(m.material as THREE.Material); m.material = fur; m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; m.onBeforeRender = (r) => { (fur.uniforms['expo'] as { value: number }).value = r.toneMappingExposure; };
    const P = m.geometry.getAttribute('position'), n = P.count; if (!fit || fit.byteLength < 4 + n * 6) return; const k = new Float32Array(fit, 0, 1)[0]!, d = new Int16Array(fit, 4), q = new Float32Array(n * 3); for (let i = 0; i < n; i++) { q[i * 3] = P.getX(i) + d[i * 3]! * k; q[i * 3 + 1] = P.getY(i) + d[i * 3 + 1]! * k; q[i * 3 + 2] = P.getZ(i) + d[i * 3 + 2]! * k; } m.geometry.setAttribute('position', new THREE.BufferAttribute(q, 3));
  });
  const AT = FIRST.at; beast.place(AT.x, FLOOR, AT.z, AT.yaw); beast.root.scale.setScalar(AT.size);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; void main(){ float r=length(u-.5)*2.; gl_FragColor=vec4(0.,0.,0.,.62*pow(max(0.,1.-r),1.4)); }' })); shade.position.set(AT.x, FLOOR + 0.004, AT.z); shade.renderOrder = 1; root.add(shade);
  let still = 0, stillTo = 0; let out = 0; const shadeX = shade.position.x; let tailT = 0, breathT = 0, t = 0, near = 0, nearTo = 0, on = 0, onTo = 0, joy = 0, yaw = 0, pitch = 0, nextLook = 2, target = new THREE.Vector3(0, 0, 0), seen = false, tilt = 0; const eyes = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), ME = new THREE.Vector3(0.36, 0.55, 0.60);
  const felt: Felt = { x: 0, side: 0, press: 0, rub: 0, sniff: 0, nod: 0 }, ease2 = { x: 0, side: 0, rub: 0, sniff: 0, press: 0, nod: 0 }; let flap = 0, flapV = 0, flap2 = 0, flap2V = 0, was = 0, thumpT = 0;
  const bone = (n: string) => beast.bones[n]!, head = () => bone('head');
  // the line of the stroke on the resting head and neck, in the joints' own frames; measured on the mesh
  const LINE = (g.scene.getObjectByName('dog-line')?.userData['line'] ?? g.scene.userData['line']) as { joint: string; at: [number, number, number]; up: [number, number, number] }[];
  const dog: Dog = {
    root, body: beast.root, eyes, gap(x) { if (x === out && !import.meta.env.DEV) return; out = x; beast.place(AT.x + x, FLOOR, AT.z, AT.yaw); beast.root.scale.setScalar(AT.size); shade.position.x = shadeX + x; }, notice(k) { nearTo = k ? 1 : 0; }, settle(on) { stillTo = on ? 1 : 0; }, wear(x) { fur.uniforms['tint'] = x.tint as THREE.IUniform; fur.uniforms['grade'] = x.grade as THREE.IUniform; fur.uniformsNeedUpdate = true; }, touch(k) { onTo = k; }, feel(f) { Object.assign(felt, f); },
    nose(out) { root.updateWorldMatrix(true, false); return out.set(0, 0.035, 0.235).applyMatrix4(head().matrixWorld).applyMatrix4(root.matrixWorld.clone().invert()); }, look(at) { seen = !!at; if (at) target.set(at.x, at.y, at.z); },
    stroke(u, at, along, up) {
      const n = LINE.length - 1, f = Math.min(n - 1e-4, Math.max(0, u * n)), i = Math.floor(f), k = f - i, pt = (j: number, o: THREE.Vector3) => { const l = LINE[j]!; return o.set(...l.at).applyMatrix4(bone(l.joint).matrixWorld); }, nm = (j: number, o: THREE.Vector3) => { const l = LINE[j]!; return o.set(...l.up).applyQuaternion(bone(l.joint).getWorldQuaternion(Q)); };
      const a = pt(i, new THREE.Vector3()), b = pt(i + 1, new THREE.Vector3()); along.copy(b).sub(a).normalize(); at.copy(a).lerp(b, k); up.copy(nm(i, new THREE.Vector3())).lerp(nm(i + 1, P), k).normalize();
      root.updateWorldMatrix(true, false); const inv = root.matrixWorld.clone().invert(); /* his own seat frame, whichever chair and hand the player has */ at.applyMatrix4(inv); along.transformDirection(inv); up.transformDirection(inv);
    },
    update(dt) {
      t += dt; const k = (v: number, to: number, s: number) => v + (to - v) * (1 - Math.exp(-dt * s)); still = stillTo > still ? Math.min(1, still + dt / 0.7) : Math.max(0, still - dt / 0.8); const free = 1 - ease(still), quick = 4.5 + 6 * still; near = k(near, nearTo, 4); on = k(on, onTo, 9); joy = k(joy, onTo > 0.3 ? 1 : 0, onTo > 0.3 ? 1.6 : 0.5);
      if (!seen && (nextLook -= dt) < 0) { nextLook = 2.5 + 5 * Math.abs(wander(t, 3, 0.37)); const r = Math.abs(wander(t, 9, 0.71)); target.set(...(r < 0.35 ? [0, 0, 0] : r < 0.6 ? [0, 0.45, -0.7] : r < 0.8 ? ME.toArray() : [-1.5, 0, -1.6]) as [number, number, number]); }
      // look at the target; at whoever pets him, more and more
      const goal = P.copy(target).lerp(ME, Math.max(ease(near), 1 - free)); head().getWorldPosition(eyes); root.updateWorldMatrix(true, false); const inv = root.matrixWorld.clone().invert(); /* his own seat frame, whichever chair and hand the player has */ eyes.applyMatrix4(inv);
      const dx = goal.x - eyes.x, dz = goal.z - eyes.z, a = Math.atan2(Math.sin(Math.atan2(dx, dz) - AT.yaw), Math.cos(Math.atan2(dx, dz) - AT.yaw)), e = Math.atan2(goal.y - eyes.y - 0.04, Math.hypot(dx, dz));
      yaw = k(yaw, Math.max(-1.35, Math.min(1.35, a)), quick); pitch = k(pitch, Math.max(-0.45, Math.min(1.0, e)), quick); tilt = k(tilt, still > 0 ? 0 : near > 0.5 && on < 0.2 ? 0.22 * Math.sign(wander(t, 5, 0.13)) : 0, still > 0 ? 9 : 2.5);
      // his own clocks, added up step by step: a speed that changes must never be multiplied by the whole time gone by, or he whirrs like a fan
      tailT += dt * (1.6 + 3.2 * joy + 4 * ease2.rub); breathT += dt * (1.5 + 1.8 * joy);
      const pant = Math.sin(breathT) * (0.008 + 0.004 * joy), lean = 0.05 * joy, push = 0.10 * on, wagS = Math.sin(tailT) * (0.10 + 0.32 * Math.max(joy, 0.5 * near)), wig = Math.sin(tailT - 0.8) * 0.006 * joy;
      // the hand moves his head: he is pushed to and fro, leans into it, and his loose ears swing after the skull a little later
      for (const n of ['x', 'side', 'rub', 'sniff', 'press', 'nod'] as const) ease2[n] = k(ease2[n], felt[n], n === 'x' ? 22 : 9); const { x: fx, rub, sniff } = ease2, roll = 0.17 * fx * Math.min(1, ease2.press + rub), jolt = (roll - was) / Math.max(dt, 1e-3); was = roll;
      const ear = (at: number, vel: number, pull: number) => { const nv = (vel + dt * (-520 * at + pull)) * Math.exp(-dt * 11); return [at + dt * nv, nv] as const; }; [flap, flapV] = ear(flap, flapV, -46 * jolt); [flap2, flap2V] = ear(flap2, flap2V, -46 * jolt * 0.86 + 9 * rub * Math.sin(t * 27)); flap = Math.max(-0.7, Math.min(0.7, flap)); flap2 = Math.max(-0.7, Math.min(0.7, flap2));
      thumpT += dt * 7.5 * TAU * (rub > 0.6 ? 1 : 0); const smell = sniff * (0.5 + 0.5 * Math.sin(t * 19)) * 0.045, mid = Math.max(0, 1 - Math.abs(ease2.side) * 1.2), bliss = rub * (0.04 - 0.15 * mid + 0.03 * Math.sin(t * 2.1)), up = pitch * (1 - 0.55 * Math.max(rub, 0.6 * ease2.press)), /* scratched on the crown he ducks into the hand, behind the ear he lays his head over */ shiver = rub * Math.sin(thumpT) * 0.012;
      const pose: Record<string, Turn> = {
        root: [0, (wig + shiver) * free, (lean * 0.4 + wig) * free + 0.10 * roll], spine: [pant * 0.6 * free, -wig * free, lean * 0.5 * free + 0.14 * roll], chest: [pant * free - 0.3 * bliss, 0.10 * yaw, lean * 0.4 * free + 0.2 * roll + shiver],
        neck: [-0.40 * up - push * 0.5 - 0.5 * bliss - 0.12 * sniff + 0.5 * smell + 0.04 * ease2.nod + 0.02 * free * wander(t, 1, 0.11), 0.42 * yaw - 0.25 * roll, 0.35 * tilt + 0.55 * roll], head: [-0.52 * up - push - 0.6 * bliss + 0.22 * sniff + smell + 0.09 * ease2.nod + 0.03 * free * wander(t, 2, 0.17), 0.48 * yaw + 0.05 * on * Math.sin(t * 1.1), 0.65 * tilt + 0.09 * on * (1 - rub) * Math.sin(t * 1.1 + 0.7) + roll],
        earL: [mix(0, 0.10, on), 0, mix(0.05 * free * Math.max(0, wander(t, 7, 0.4)), -0.22, on) + flap], earR: [mix(0, 0.10, on), 0, mix(-0.05 * free * Math.max(0, wander(t, 8, 0.4)), 0.22, on) + flap2], tail1: [0, wagS * free, 0], tail2: [0, free * Math.sin(tailT - 0.6) * (0.12 + 0.38 * Math.max(joy, 0.5 * near)), 0],
      };
      for (const n in FIRST.turn) { const a = pose[n] ??= [0, 0, 0], b = FIRST.turn[n]!; pose[n] = [a[0]! + b[0]! * (1 - free), a[1]! + b[1]! * (1 - free), a[2]! + b[2]! * (1 - free)]; }
      beast.pose(pose, { grounded: false }); root.updateMatrixWorld(true); void seen;
    },
    dispose() { root.removeFromParent(); g.scene.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isMesh) { m.geometry.dispose(); m.skeleton?.dispose(); } }); for (const m of mats as THREE.MeshStandardMaterial[]) { for (const x of [m.map, m.normalMap, m.roughnessMap]) x?.dispose(); m.dispose(); } fur.dispose(); coat.dispose(); shade.geometry.dispose(); shade.material.dispose(); },
  };
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>)['__dogplace'] = Object.assign(() => dog.gap(out), { first: FIRST });
  dog.update(0.01); return dog;
}
