/** The player's own arm when he plays as one of the characters: that person's own right arm, out of the same file and in the same materials as the one who sits across the table. */
import * as THREE from 'three';
import type { Quality } from '../contracts.ts';
import { Arm } from './arm.ts';
import type { Character } from './cast.ts';
import { fitCuffs } from './cuff.ts';
import { sculptForearms, trimForearms } from './forearm.ts';
import { dressLevels, type Coarse } from './levels.ts';
import { loadPerson } from './load.ts';
import { manMaterials } from './materials.ts';
import { Rig } from './rig.ts';
import { tailorShirt } from './shirt.ts';
import { FINGER, thinSkin } from './thin.ts';

/** Leaves only the triangles that belong to the right arm. What the chest or the collarbone pulled at goes with the upper arm from now on: there is nothing else left. */
export function keepArm(mesh: THREE.SkinnedMesh): void {
  const g = mesh.geometry, bones = mesh.skeleton.bones, J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), n = J.count, top = bones.findIndex((b) => b.name === 'upperarm_r');
  if (top < 0) throw new Error('people: no right arm');
  const mine = bones.map((b) => { for (let o: THREE.Object3D | null = b; o; o = o.parent) if (o === bones[top]) return true; return false; });
  const part = new Float32Array(n); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (mine[J.getComponent(i, k)]) part[i] = part[i]! + W.getComponent(i, k);
  const all = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i), to = new Int32Array(n).fill(-1), from: number[] = [];
  const pick = (ix: ArrayLike<number>) => { const out: number[] = []; for (let i = 0; i + 2 < ix.length; i += 3) { const t = [ix[i]!, ix[i + 1]!, ix[i + 2]!]; if (t.every((v) => part[v]! >= 0.5)) for (const v of t) { if (to[v]! < 0) { to[v] = from.length; from.push(v); } out.push(to[v]!); } } return out; };
  const index = pick(all), coarse = ((mesh.userData['coarse'] as Coarse[] | undefined) ?? []).map((c) => ({ ...c, index: pick(c.index) })), next = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    if (name === 'skinIndex' || name === 'skinWeight') continue; const s = a.itemSize, d = new Float32Array(from.length * s);
    from.forEach((v, i) => { for (let c = 0; c < s; c++) d[i * s + c] = a.getComponent(v, c); }); next.setAttribute(name, new THREE.BufferAttribute(d, s));
  }
  const j = new Uint16Array(from.length * 4), w = new Float32Array(from.length * 4);
  from.forEach((v, i) => { const sum = part[v]!, spare = [0, 1, 2, 3].reduce((m, k) => m + W.getComponent(v, k), 0) - sum; let lost = spare > 1e-4 ? spare : 0;
    for (let k = 0; k < 4; k++) { const b = J.getComponent(v, k), x = W.getComponent(v, k); if (mine[b]) { j[i * 4 + k] = b; w[i * 4 + k] = x; } else { j[i * 4 + k] = top; w[i * 4 + k] = Math.min(lost, x); lost = Math.max(0, lost - x); } } });
  next.setAttribute('skinIndex', new THREE.BufferAttribute(j, 4)); next.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); next.setIndex(index); mesh.userData['coarse'] = coarse; g.dispose(); mesh.geometry = next;
}

export async function ownArm(quality: Quality, who: Character) {
  const look = await manMaterials(quality, who, true), { model, meshes: whole } = await loadPerson(`${who.file}_${quality}`, look.byName, look.light);
  const root = new THREE.Group(); root.name = 'player-hand'; root.userData['textures'] = look.textures; root.userData['who'] = who.id; model.rotation.y = Math.PI; root.add(model); // files face +z
  const named = (n: string) => whole.find((m) => (m.material as THREE.Material).name === n && (n !== 'cloth' || m.name === 'cloth')), skin = named('hands'), cloth = named('cloth'); if (!skin || !cloth) throw new Error('people: no arm in this file');
  for (const m of whole) if (m !== skin && m !== cloth) { m.removeFromParent(); m.geometry.dispose(); }
  const rig = new Rig(root, model); if (who.build.joint) rig.move('upperarm_r', new THREE.Vector3(0, who.build.joint, 0));
  if (who.shirt) tailorShirt(cloth, who.shirt); keepArm(skin); keepArm(cloth);
  const arm = new Arm(rig, 'r', new THREE.Vector3(0, 0, -1)), meshes = [skin, cloth];
  rig.part('upperarm_r').up = null; // no body carries it here: the shoulder is put where the player's own would be
  thinSkin(skin, FINGER); sculptForearms(skin, rig, [arm], quality === 'high' ? 3 : 2, who.arms);
  const lining = fitCuffs(skin, cloth, rig, [arm], who.arms); if (lining) meshes.push(lining); trimForearms(skin, cloth, rig, [arm], who.arms);
  dressLevels(meshes); arm.roll = { upper: 0, lower: 0.42, twist: 0.88 };
  look.light.key.intensity = 0.25; look.light.rim.intensity = 0.1; look.light.key.dir.set(0.1, 1, -0.3).normalize();
  return { look, root, rig, arm, meshes };
}
