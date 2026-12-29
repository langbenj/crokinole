/** People on a plain table at true scale, under four kinds of light. window.dev drives it from scripts; the buttons drive it by hand. */
import * as THREE from 'three';
import { BOARD, DISC, HEAD_REST, headTransform, type AimPreview, type Pose, type ShotGrade } from '@crok/shared';
import { createHand, createOpponent, type Opponent } from '../src/people/index.ts';
import { CHAIR_Z, FLOOR, SEAT_TOP, TABLE_TOP } from '../src/people/motion.ts';

const qs = new URLSearchParams(location.search), quality = qs.get('q') === 'low' ? 'low' : 'high', size = (qs.get('size') ?? '').split('x').map(Number);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.appendChild(renderer.domElement);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.02, 20), aux = new THREE.PerspectiveCamera(20, 1, 0.02, 20);
const resize = () => { const w = size[0] || innerWidth, h = size[1] || innerHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }; resize(); addEventListener('resize', resize);

// ---- stand-in furniture
const M = (c: number, r = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
const oak = M(0x5a3820, 0.5), dark = M(0x2e1a0e, 0.55), maple = M(0xc79255, 0.35);
add(new THREE.BoxGeometry(1.1, 0.035, 1.1), oak, 0, TABLE_TOP - 0.0175, 0);
add(new THREE.CylinderGeometry(BOARD.surfaceR, BOARD.surfaceR, 0.03, 96), maple, 0, -0.015, 0);
const lathe = new THREE.LatheGeometry([[BOARD.surfaceR, -0.02], [BOARD.surfaceR + BOARD.ditchWidth, -0.02], [BOARD.surfaceR + BOARD.ditchWidth, BOARD.railHeight], [BOARD.surfaceR + BOARD.ditchWidth + BOARD.railWidth, BOARD.railHeight], [BOARD.surfaceR + BOARD.ditchWidth + BOARD.railWidth, TABLE_TOP]].map(([x, y]) => new THREE.Vector2(x, y)), 96);
const rail = add(lathe, dark, 0, 0, 0); (rail.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
for (const r of [BOARD.outerLineR, BOARD.line10R, BOARD.line15R]) { const l = add(new THREE.RingGeometry(r - 0.0008, r + 0.0008, 128), new THREE.MeshBasicMaterial({ color: 0x1a0f08 }), 0, 0.0004, 0); l.rotation.x = -Math.PI / 2; l.castShadow = false; }
for (let i = 0; i < 8; i++) { const a = BOARD.pegPhase + (i * Math.PI) / 4; add(new THREE.CylinderGeometry(BOARD.pegR, BOARD.pegR, BOARD.pegHeight, 16), M(0x8a5a3a, 0.4), Math.sin(a) * BOARD.line15R, BOARD.pegHeight / 2, Math.cos(a) * BOARD.line15R); }
for (const s of [1, -1]) { add(new THREE.BoxGeometry(0.42, 0.03, 0.42), dark, 0, SEAT_TOP - 0.015, s * CHAIR_Z); add(new THREE.BoxGeometry(0.42, 0.45, 0.025), dark, 0, SEAT_TOP + 0.26, s * (CHAIR_Z + 0.2)); }
add(new THREE.PlaneGeometry(8, 8), M(0x2a211b, 0.8), 0, FLOOR, 0).rotation.x = -Math.PI / 2;
const wall = add(new THREE.PlaneGeometry(8, 4), M(0x3a2c22, 0.9), 0, 1, -2.6); wall.castShadow = false;
const disc = (x: number, z: number, c: number) => add(new THREE.CylinderGeometry(DISC.r, DISC.r, DISC.h, 40), M(c, 0.4), x, DISC.h / 2, z);
disc(0.08, -0.12, 0x201612); disc(-0.12, 0.05, 0xd8b98a);
const shooter = disc(0, 0, 0x201612), mine = disc(0, 0, 0xd8b98a);

const standIns = scene.children.slice();
// ---- light: warm night, morning sun, golden hour, fluorescent
interface Lamp { key: number; keyI: number; pos: [number, number, number]; sky: number; ground: number; amb: number; env: [number, number, number][]; face: { key: number; k: number; rim: number; r: number; dir: [number, number, number] }; exposure: number }
const L: Record<string, Lamp> = {
  night: { key: 0xffc890, keyI: 9, pos: [0, 1.15, 0.05], sky: 0x5a4a50, ground: 0x4a2c18, amb: 0.55, env: [[1.6, 0.95, 0.5], [0.5, 0.12, 0.16], [0.1, 0.16, 0.42]], face: { key: 0xffd0a0, k: 0.55, rim: 0x7fa4ff, r: 0.5, dir: [0.1, 0.8, 0.75] }, exposure: 1.05 },
  morning: { key: 0xfff2de, keyI: 16, pos: [-1.6, 1.4, 0.7], sky: 0xbcd4f0, ground: 0x8a7458, amb: 1.5, env: [[3, 3, 3.1], [1.4, 1.5, 1.7], [0.8, 0.75, 0.7]], face: { key: 0xfff0dc, k: 0.35, rim: 0xdde8ff, r: 0.4, dir: [-0.5, 0.6, 0.8] }, exposure: 0.85 },
  golden: { key: 0xffa352, keyI: 18, pos: [1.7, 0.75, 0.3], sky: 0xd8a878, ground: 0x6a4428, amb: 0.9, env: [[3, 1.7, 0.8], [1.2, 0.7, 0.45], [0.35, 0.4, 0.6]], face: { key: 0xffc48a, k: 0.35, rim: 0xffb070, r: 0.5, dir: [0.5, 0.5, 0.8] }, exposure: 0.9 },
  fluorescent: { key: 0xeef6ff, keyI: 9, pos: [0.3, 1.5, 0], sky: 0xdfe9ee, ground: 0x8c8c84, amb: 1.5, env: [[2.2, 2.4, 2.5], [0.9, 1, 1], [0.6, 0.6, 0.6]], face: { key: 0xf6f8ff, k: 0.3, rim: 0xe6f0ff, r: 0.3, dir: [0, 0.8, 0.8] }, exposure: 0.85 },
};
const hemi = new THREE.HemisphereLight(), key = new THREE.SpotLight(0xffffff, 1, 6, 0.95, 0.7, 2); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004; key.shadow.radius = 5; key.target.position.set(0, 0.05, -0.25); scene.add(hemi, key, key.target);
const pm = new THREE.PMREMGenerator(renderer);
function env(l: Lamp): THREE.Texture {
  const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(l.ground).multiplyScalar(0.35), side: THREE.BackSide })); s.add(box);
  const p = (c: [number, number, number], w: number, h: number, pos: [number, number, number]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(2.2), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m); };
  p(l.env[0]!, 1.2, 0.8, [l.pos[0] * 1.6, 1.8, l.pos[2] + 0.4]); p(l.env[1]!, 1.6, 1.2, [-3.6, 0.6, 0.5]); p(l.env[2]!, 2.4, 1.6, [2.4, 0.7, 3.6]);
  return pm.fromScene(s, 0.02).texture;
}
function light(name: string): void {
  const l = L[name]!; hemi.color.set(l.sky); hemi.groundColor.set(l.ground); hemi.intensity = l.amb; key.color.set(l.key); key.intensity = l.keyI; key.position.set(...l.pos); renderer.toneMappingExposure = l.exposure;
  scene.environment?.dispose(); scene.environment = env(l); scene.environmentIntensity = 0.8; scene.background = new THREE.Color(l.ground).multiplyScalar(0.12);
  if (man) { const f = man.light; f.key.color.set(l.face.key); f.key.intensity = l.face.k; f.key.dir.set(...l.face.dir).normalize(); f.rim.color.set(l.face.rim); f.rim.intensity = l.face.r; f.rim.dir.set(-0.7, 0.35, -0.65).normalize(); f.catch.dir.set(0.2, 0.42, 1).normalize(); }
}

let man: Opponent | null = null, aim: AimPreview | null = null, handAim: AimPreview | null = null, view = 'seat', run = !qs.has('still');
const putDisc = (o: THREE.Object3D, a: AimPreview | null, far: boolean) => { o.visible = !!a; if (a) { const s = far ? -1 : 1; o.position.set(s * Math.sin(a.place) * BOARD.outerLineR, DISC.h / 2, s * Math.cos(a.place) * BOARD.outerLineR); } };
const manSpot = new THREE.Group(); manSpot.rotation.y = Math.PI; scene.add(manSpot);
if (!qs.has('noman')) { man = await createOpponent(quality, (qs.get('who') ?? 'ray') as 'ray'); manSpot.add(man.root); }
const hand = qs.has('hand') ? await createHand(quality) : null; if (hand) scene.add(hand.root);
light(qs.get('light') ?? 'night');
if (qs.has('room')) { // the real thing instead of the stand-ins
  const { createRoom } = await import('../src/rooms/index.ts'), { createBoard } = await import('../src/board/index.ts');
  for (const o of standIns) if (o !== shooter && o !== mine) o.visible = false; hemi.visible = key.visible = false;
  const room = await createRoom(qs.get('room') as Parameters<typeof createRoom>[0], quality), board = await createBoard('maple', quality);
  scene.add(room.root, board.root); scene.environment = room.environment; scene.environmentIntensity = 1; scene.background = room.background; renderer.toneMappingExposure = room.exposure; man?.light.room(qs.get('room')!); room.update(1 / 30, { calm: true, gags: 'off' });
}

const V: Record<string, [number[], number[], number]> = { // eye, target, fov
  seat: [[0, HEAD_REST.y, HEAD_REST.z], [0, 0.1, -0.35], 42], face: [[0.05, 0.47, -0.02], [0, 0.445, -0.66], 24], close: [[0.05, 0.47, -0.16], [0, 0.45, -0.66], 20], side: [[1.9, 0.5, -0.4], [0, 0.0, -0.6], 32], quarter: [[0.42, 0.52, -0.22], [0, 0.44, -0.66], 25], top: [[0, 1.9, -0.45], [0, 0, -0.45], 34], under: [[1.5, -0.2, -0.1], [0, -0.3, -0.7], 40], hands: [[0.0, 0.42, 0.1], [0, 0, -0.42], 26], profile: [[0.75, 0.46, -0.6], [0, 0.45, -0.6], 20], mine: [[0, HEAD_REST.y, HEAD_REST.z], [0.02, 0, 0.22], 42],
  handclose: [[0.0, 0.3, 0.5], [0.03, 0.02, 0.35], 32],
};
function frame(): void { const [e, t, f] = V[view]!; camera.position.set(e[0]!, e[1]!, e[2]!); camera.fov = f; camera.updateProjectionMatrix(); camera.lookAt(t[0]!, t[1]!, t[2]!); putDisc(shooter, aim, true); putDisc(mine, handAim, false); renderer.render(scene, camera); }
const step = (s: number, d = 1 / 30) => { for (let t = 0; t < s - 1e-6; t += d) { man?.update(d); hand?.update(d); } };
let prev = 0; if (run) renderer.setAnimationLoop((t) => { const d = Math.min(0.1, (t - prev) / 1000); prev = t; man?.update(d); hand?.update(d); frame(); });
export const dev = {
  man, hand, THREE, scene, camera, renderer, V, light, step, frame, headTransform,
  look(name: string) { view = name; },
  aim(a: AimPreview | null) { aim = a ?? aim; man?.setAim(a); if (!a) aim = null; }, handAim(a: AimPreview | null) { handAim = a; hand?.setAim(a); },
  pose(p: Partial<Pose>) { man?.setPose({ side: 0, forward: 0, rise: 0, yaw: 0, ...p }); },
  grade(q: number, own: boolean, x: Partial<ShotGrade> = {}) { man?.reactToShot({ q, label: 'ordinary', twenty: false, nearMiss: false, takeouts: 0, ...x } as ShotGrade, own); },
};
(window as unknown as { dev: typeof dev }).dev = dev;
const ui = document.getElementById('ui')!, btn = (n: string, f: () => void) => { const b = document.createElement('button'); b.textContent = n; b.onclick = f; ui.appendChild(b); };
if (run) {
  for (const n of Object.keys(V)) btn(n, () => dev.look(n)); for (const n of Object.keys(L)) btn(n, () => light(n));
  btn('aim', () => dev.aim({ place: 0.1, aim: 0.05, drag: 0.6 })); btn('flick', () => { man?.flick(); man?.setAim(null); }); btn('lean', () => dev.pose({ side: 0.8, forward: 0.5 })); btn('sit', () => dev.pose({}));
  for (const [n, q, own, x] of [['his 20', 0.9, true, { twenty: true }], ['his miss', -0.9, true, {}], ['his near', 0, true, { nearMiss: true }], ['your 20', 0.9, false, { twenty: true }], ['your miss', -0.9, false, {}], ['plain', 0, true, {}]] as const) btn(n, () => dev.grade(q, own, x));
  btn('tense', () => man?.anticipate(1)); btn('calm', () => man?.anticipate(0)); for (const r of ['nice', 'wow', 'oops', 'thinking', 'laugh', 'gg'] as const) btn(r, () => man?.react(r));
}
document.title = 'ready';
