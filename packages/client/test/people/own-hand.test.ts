/// <reference types="node" />
/** The player's own arm on its real skeleton: joints stay within what looks right, and the fingers are where the disc is. */
import { beforeAll, describe, expect, test, vi } from 'vitest';
vi.mock('../../src/people/materials.ts', async () => ({ handMaterials: (await import('./node-man.ts')).manMaterials }));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
import * as THREE from 'three';
import { BOARD, DISC, powerToSpeed } from '@crok/shared';
import type { PlayerHand } from '../../src/people/hand.ts';

const DEG = 180 / Math.PI, on = (pl: number, y = 0.031) => ({ x: Math.sin(pl) * BOARD.outerLineR, y, z: Math.cos(pl) * BOARD.outerLineR });
let H: PlayerHand; beforeAll(async () => { H = await (await import('../../src/people/hand.ts')).createHand('low'); });
/** Bend and sideways turn of the wrist, degrees. */
const wrist = () => { const { rig, arm } = H, l = rig.at('hand_r').clone().sub(rig.at('lowerarm_r')).normalize().applyQuaternion(rig.delta('hand_r').clone().invert()); return { bend: Math.abs(Math.atan2(l.dot(arm.back), l.dot(arm.fwd))) * DEG, side: Math.abs(Math.asin(l.dot(arm.radial))) * DEG }; };
const tip = (d: string) => { const { rig } = H, a = rig.at(`${d}3_r`).clone(); return a.add(rig.bind(`${d}3_r`).clone().sub(rig.bind(`${d}2_r`)).multiplyScalar(0.85).applyQuaternion(rig.delta(`${d}3_r`))); };
const over = (s: number, each: () => void) => { for (let t = 0; t < s; t += 1 / 60) { H.update(1 / 60); each(); } };
const LEANS = [-0.8, 0, 0.8].map((side) => ({ side, forward: 0.42, rise: 0, yaw: 0 }));

describe('own hand', () => {
  test('carrying a disc: the wrist stays near straight along the whole line', { timeout: 60_000 }, () => {
    for (const p of LEANS) { H.setLean(p); for (let pl = -0.785; pl <= 0.79; pl += 0.157) { H.setIdle(); H.setCarry(on(pl)); H.settle(1); const w = wrist(); expect(w.bend).toBeLessThan(25); expect(w.side).toBeLessThan(17); } }
  });
  test('aiming: within limits for every place, direction and power', { timeout: 120_000 }, () => {
    H.setCarry(null); H.setLean(LEANS[1]!); for (const pl of [-0.785, -0.35, 0, 0.35, 0.785]) for (const line of [-0.9, -0.45, 0, 0.45, 0.9]) for (const drag of [0, 1]) { H.setAim({ place: pl, aim: pl + line, drag }); H.settle(0.8); const w = wrist(); expect(w.bend).toBeLessThan(25); expect(w.side).toBeLessThan(17); }
  });
  test('and in every move between rest, grip, flick and back', { timeout: 60_000 }, () => {
    for (const pl of [-0.7, 0, 0.7]) { let b = 0, s = 0; const see = () => { const w = wrist(); b = Math.max(b, w.bend); s = Math.max(s, w.side); };
      H.setIdle(); H.setCarry(null); H.settle(1); H.setCarry(on(pl)); over(0.8, see); H.setCarry(null); H.setAim({ place: pl, aim: 0, drag: 0 }); over(0.7, see); H.setAim({ place: pl, aim: 0.2, drag: 1 }); over(0.6, see); H.flick(); H.setAim(null); over(1.2, see); H.setCarry(on(pl)); over(0.2, see); H.setCarry(null); over(0.8, see); expect(b).toBeLessThan(35); expect(s).toBeLessThan(17); }
  });
  test('the disc never slips out of the fingers, however fast the mouse', { timeout: 60_000 }, () => {
    H.setIdle(); H.setLean(LEANS[1]!); H.setCarry(on(0)); H.settle(1); const gap = (pl: number) => tip('index').add(tip('thumb')).multiplyScalar(0.5).distanceTo(new THREE.Vector3(...Object.values(on(pl)) as [number, number, number])), still = gap(0); let worst = 0;
    for (let i = 0; i < 90; i++) { const pl = 0.78 * Math.sin(i * 0.9); H.setCarry(on(pl)); H.update(1 / 60); worst = Math.max(worst, gap(pl)); } expect(worst).toBeLessThan(still + 0.004); expect(still).toBeLessThan(0.01);
  });
  test('finger and disc meet when the disc is sent off', { timeout: 60_000 }, () => {
    H.setCarry(null); for (const line of [-0.5, 0, 0.6]) for (const drag of [0.1, 0.5, 1]) {
      H.setIdle(); H.setAim({ place: 0, aim: line, drag }); H.settle(1); H.flick(); H.setAim(null); const t = H.strikeAt(); for (let i = 0; i < 40; i++) H.update(t / 40);
      const p = tip('index').sub(new THREE.Vector3(0, 0, BOARD.outerLineR)), far = p.x * Math.sin(line) - p.z * Math.cos(line); expect(far, `${line} ${drag}`).toBeGreaterThan(-DISC.r - 0.016); expect(far, `${line} ${drag}`).toBeLessThan(-DISC.r + 0.006); expect(p.y).toBeLessThan(0.03); }
  });
  test('more power: the finger is wound tighter and further back; let go, it follows the disc and never runs through it', { timeout: 60_000 }, () => {
    const bent = () => { const d = (n: string) => H.rig.delta(n), a = new THREE.Vector3(0, 1, 0); return a.clone().applyQuaternion(d('index3_r')).angleTo(a.clone().applyQuaternion(d('hand_r'))); }; let far0 = 0, bend0 = 0;
    for (const drag of [0.1, 0.3, 0.6, 1]) {
      H.setIdle(); H.setAim({ place: 0, aim: 0, drag }); H.settle(1); const far = () => BOARD.outerLineR - tip('index').z, wound = -far(), b = bent(); expect(wound).toBeGreaterThan(far0 + 0.005); expect(b).toBeGreaterThan(bend0 + 0.02); far0 = wound; bend0 = b;
      H.flick(); H.setAim(null); const T = H.strikeAt(), v = powerToSpeed(drag); expect(T).toBeLessThan(0.055); for (let t = 0; t < T + 0.12; t += 1 / 240) { H.update(1 / 240); const rear = Math.max(0, t + 1 / 240 - T) * v - DISC.r; expect(far(), `${drag} at ${t.toFixed(3)}`).toBeLessThan(rear + 0.001); } }
  });
});
