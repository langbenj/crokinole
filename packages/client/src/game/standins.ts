/** Plain but presentable replacements. Used while another part is being built, or if it fails to load on someone's machine. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BOARD, DISC, HUMAN, type Seat } from './core.ts';
import type { BoardView, HandView, PersonView, RoomView } from '../contracts.ts';

const std = (color: number, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
function add(p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; }
function free(root: THREE.Object3D) { root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); for (const k of [m.material].flat()) k.dispose(); } }); }

export function boardStandIn(): BoardView {
  const root = new THREE.Group(), wood = std(0xc98f4e, 0.35), dark = std(0x5a3218, 0.45), ink = std(0x20140c, 0.8), peg = std(0x2a1a10, 0.5);
  const R = BOARD.surfaceR, W = R + BOARD.ditchWidth, O = W + BOARD.railWidth;
  const pts = [[BOARD.holeR, -BOARD.holeDepth], [BOARD.holeR, 0], [R, 0], [R, -BOARD.ditchDepth], [W, -BOARD.ditchDepth], [W, BOARD.railHeight], [O, BOARD.railHeight], [O, -0.052]].map(([x, y]) => new THREE.Vector2(x, y));
  add(root, new THREE.LatheGeometry(pts.slice(1, 4).reverse(), 128), wood); add(root, new THREE.LatheGeometry(pts.slice(3).reverse(), 128), dark);
  add(root, new THREE.CylinderGeometry(BOARD.holeR, BOARD.holeR, 0.001, 48), dark, 0, -BOARD.holeDepth);
  add(root, new THREE.CylinderGeometry(BOARD.holeR, BOARD.holeR, BOARD.holeDepth, 48, 1, true), Object.assign(dark.clone(), { side: THREE.BackSide }), 0, -BOARD.holeDepth / 2);
  for (const r of [BOARD.outerLineR, BOARD.line10R, BOARD.line15R]) add(root, new THREE.RingGeometry(r - BOARD.lineWidth / 2, r + BOARD.lineWidth / 2, 128).rotateX(-Math.PI / 2), ink, 0, 0.0003).castShadow = false;
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, m = (BOARD.outerLineR + BOARD.line10R) / 2; const l = add(root, new THREE.PlaneGeometry(BOARD.lineWidth, BOARD.outerLineR - BOARD.line10R).rotateX(-Math.PI / 2), ink, Math.sin(a) * m, 0.0003, Math.cos(a) * m); l.rotation.y = a; l.castShadow = false; }
  for (let i = 0; i < BOARD.pegCount; i++) { const a = BOARD.pegPhase + i * Math.PI / 4; add(root, new THREE.CylinderGeometry(BOARD.pegR, BOARD.pegR, BOARD.pegHeight, 20), peg, Math.sin(a) * BOARD.line15R, BOARD.pegHeight / 2, Math.cos(a) * BOARD.line15R); }
  const h = DISC.h / 2, prof = [[0, -h], [DISC.r - 0.0015, -h], [DISC.r, -h + 0.0015], [DISC.r, h - 0.0015], [DISC.r - 0.0015, h], [DISC.r * 0.62, h], [DISC.r * 0.58, h - 0.0008], [0, h - 0.0008]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(prof, 48), mats = [std(0x7a1c12, 0.3), std(0x14110f, 0.3)];
  return { root, setSkin: async () => {}, makeDisc: (o: Seat) => { const m = new THREE.Mesh(geo, mats[o]); m.castShadow = m.receiveShadow = true; return m; }, dispose: () => free(root) };
}

export function roomStandIn(r: THREE.WebGLRenderer): RoomView {
  const root = new THREE.Group(), top = -0.052, wood = std(0x4a2c18, 0.5);
  add(root, new THREE.BoxGeometry(1.3, 0.04, 1.02), wood, 0, top - 0.02);
  const floor = top - HUMAN.tableHeight; add(root, new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), std(0x2a2019, 0.8), 0, floor);
  add(root, new THREE.BoxGeometry(9, 3, 9), Object.assign(std(0x3a2a22, 0.9), { side: THREE.BackSide }), 0, floor + 1.5).castShadow = false;
  for (const s of [1, -1]) { add(root, new THREE.BoxGeometry(0.44, 0.04, 0.42), wood, 0, floor + HUMAN.chairSeatHeight, s * 0.86); add(root, new THREE.BoxGeometry(0.44, 0.5, 0.03), wood, 0, floor + 0.72, s * 1.08); }
  for (let i = 0; i < 9; i++) { const m = std(0, 1); m.emissive.setHSL((i * 0.13) % 1, 0.8, 0.5); m.emissiveIntensity = 3; for (const s of [1, -1]) add(root, new THREE.SphereGeometry(0.05, 12, 8), m, -3 + i * 0.8, 0.5 + (i % 3) * 0.35, s * 4.2).castShadow = false; }
  const l = new THREE.SpotLight(0xffd9a8, 26, 6, 0.8, 0.7, 2); l.position.set(-0.35, 1.5, 0.15); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.camera.near = 0.6; l.shadow.camera.far = 3.5; l.shadow.bias = -0.0004; l.shadow.radius = 4; root.add(l, l.target, new THREE.HemisphereLight(0xffe8d0, 0x302018, 0.5));
  const g = new THREE.PMREMGenerator(r), environment = g.fromScene(new RoomEnvironment(), 0.04).texture; g.dispose();
  return { root, environment, background: new THREE.Color(0x0a0807), exposure: 0.8, update() {}, cue() {}, dispose() { free(root); environment.dispose(); } };
}

export function personStandIn(): PersonView {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const shirt = std(0x35506e, 0.9), skin = std(0xc08a6a, 0.6);
  body.position.set(0, -0.34, 0.78);
  const b = add(body, new THREE.CapsuleGeometry(0.15, 0.3, 8, 24), shirt, 0, 0.3); b.scale.set(1.3, 1, 0.75); const head = add(body, new THREE.SphereGeometry(0.095, 32, 24), skin, 0, 0.8); head.scale.y = 1.25; add(body, new THREE.CylinderGeometry(0.05, 0.06, 0.1, 20), skin, 0, 0.64);
  for (const s of [1, -1]) { const a = add(body, new THREE.CapsuleGeometry(0.04, 0.3, 6, 16), shirt, s * 0.22, 0.32, -0.16); a.rotation.x = 1.1; }
  let lean = { side: 0, forward: 0 };
  return { root, setPose: (p) => { lean = p; }, setAim() {}, flick() {}, setMood() {}, react() {}, reactToShot() {}, anticipate() {}, lookAt() {}, update() { body.rotation.set(-lean.forward * 0.25, 0, -lean.side * 0.35); }, dispose: () => free(root) };
}
export const handStandIn = (): HandView => ({ root: new THREE.Group(), setAim() {}, flick() {}, setIdle() {}, update() {}, dispose() {} });
