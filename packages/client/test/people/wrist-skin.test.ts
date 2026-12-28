/// <reference types="node" />
/** The skin of the player's wrist keeps its thickness, and the forearm is never wrung, however he aims. */
import { beforeAll, describe, expect, test, vi } from 'vitest';
vi.mock('../../src/people/materials.ts', async () => ({ handMaterials: (await import('./node-man.ts')).manMaterials }));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
import * as THREE from 'three';
import { BOARD } from '@crok/shared';
import type { PlayerHand } from '../../src/people/hand.ts';
import { twistOf } from '../../src/people/rig.ts';

const DEG = 180 / Math.PI; let H: PlayerHand, skin: THREE.SkinnedMesh; const rings: { i: number[]; w0: number[] }[] = [], DIRS = Array.from({ length: 12 }, (_, k) => (k / 12) * Math.PI), P = new THREE.Vector3();
const axis = () => H.rig.at('hand_r').clone().sub(H.rig.at('lowerarm_r')).normalize();
/** Widths of a ring of skin across the arm, in twelve directions. */
const widths = (idx: number[], ax: THREE.Vector3): number[] => {
  const e1 = new THREE.Vector3(0.3, 1, 0.2).cross(ax).normalize(), e2 = ax.clone().cross(e1), q = idx.map((i) => { P.fromBufferAttribute(skin.geometry.attributes.position!, i); skin.applyBoneTransform(i, P); P.applyMatrix4(skin.matrixWorld); return [P.dot(e1), P.dot(e2)] as const; });
  return DIRS.map((a) => { let lo = 9, hi = -9; for (const [x, y] of q) { const d = x * Math.cos(a) + y * Math.sin(a); lo = Math.min(lo, d); hi = Math.max(hi, d); } return hi - lo; });
};
beforeAll(async () => {
  H = await (await import('../../src/people/hand.ts')).createHand('low'); H.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && /myhand/.test(o.name + ((o as THREE.Mesh).material as THREE.Material).name)) skin = o as THREE.SkinnedMesh; });
  const { rig } = H, w = rig.bind('hand_r').clone(), ax = w.clone().sub(rig.bind('lowerarm_r')).normalize(), pos = skin.geometry.attributes.position!; const bind = Array.from({ length: pos.count }, (_, i) => P.fromBufferAttribute(pos, i).applyMatrix4(skin.bindMatrix).clone());
  for (const at of [-0.045, -0.03, -0.015, 0]) { const i = bind.map((p, k) => [p.clone().sub(w), k] as const).filter(([p]) => Math.abs(p.dot(ax) - at) < 0.006 && p.clone().addScaledVector(ax, -p.dot(ax)).length() < 0.05).map(([, k]) => k); if (i.length < 8) continue; const e1 = new THREE.Vector3(0.3, 1, 0.2).cross(ax).normalize(), e2 = ax.clone().cross(e1); rings.push({ i, w0: DIRS.map((a) => { const d = i.map((k) => bind[k]!.dot(e1) * Math.cos(a) + bind[k]!.dot(e2) * Math.sin(a)); return Math.max(...d) - Math.min(...d); }) }); }
});
const look = () => {
  H.root.updateMatrixWorld(true); const ax = axis(); let thin = 9, slim = 9; for (const r of rings) { const w = widths(r.i, ax); thin = Math.min(thin, Math.min(...w) / Math.min(...r.w0)); slim = Math.min(slim, Math.max(...w) / Math.max(...r.w0)); }
  const rel = (a: string, b: string) => Math.abs(twistOf(H.rig.delta(a).clone().invert().multiply(H.rig.delta(b)), axis().applyQuaternion(H.rig.delta(a).clone().invert()))) * DEG;
  return { thin, slim, wring: Math.max(rel('lowerarm_r', 'lowerarm_twist_r'), rel('lowerarm_twist_r', 'hand_r')) };
};
describe('own wrist', () => {
  test('rings of skin were found', () => { expect(rings.length).toBeGreaterThan(1); });
  test('keeps its thickness in every aim', { timeout: 120_000 }, () => {
    let thin = 9, slim = 9, wring = 0, at = ''; H.setCarry(null);
    for (const side of [-0.8, 0, 0.8]) { H.setLean({ side, forward: 0.42, rise: 0, yaw: 0 }); for (let pl = -0.785; pl <= 0.79; pl += 0.196) for (let line = -1.3; line <= 1.31; line += 0.26) for (const drag of [0, 0.6, 1]) { H.setAim({ place: pl, aim: pl + line, drag }); H.settle(0.5); const l = look(); if (l.thin < thin) { thin = l.thin; at = `${side} ${pl.toFixed(2)} ${line.toFixed(2)} ${drag}`; } slim = Math.min(slim, l.slim); wring = Math.max(wring, l.wring); } }
    console.log('AIM thin', thin.toFixed(3), 'slim', slim.toFixed(3), 'wring', wring.toFixed(1), at); expect(thin).toBeGreaterThan(0.9); expect(slim).toBeGreaterThan(0.9); expect(wring).toBeLessThan(35);
  });
  test('and while it carries, moves and flicks', { timeout: 60_000 }, () => {
    let thin = 9, slim = 9; const see = (s: number) => { for (let t = 0; t < s; t += 1 / 30) { H.update(1 / 30); const l = look(); thin = Math.min(thin, l.thin); slim = Math.min(slim, l.slim); } };
    H.setLean({ side: 0, forward: 0.42, rise: 0, yaw: 0 }); for (const pl of [-0.7, 0, 0.7]) { H.setIdle(); see(0.4); H.setCarry({ x: Math.sin(pl) * BOARD.outerLineR, y: 0.031, z: Math.cos(pl) * BOARD.outerLineR }); see(0.6); H.setCarry(null); H.setAim({ place: pl, aim: 0, drag: 0 }); see(0.5); for (const a of [-1, 1, 0]) { H.setAim({ place: pl, aim: a, drag: 1 }); see(0.5); } H.flick(); H.setAim(null); see(0.8); }
    console.log('MOVE thin', thin.toFixed(3), 'slim', slim.toFixed(3)); expect(thin).toBeGreaterThan(0.88); expect(slim).toBeGreaterThan(0.88);
  });
});
