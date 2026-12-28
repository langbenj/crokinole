/**
 * Room preview. ?env=bar&view=near|far&quality=high|low&x=0&still=1&gag=id&t=1.5&sitter=1
 * near = the player at +z looking to -z. far = the mirror. still=1 draws only when asked: window.shot(...).
 */
import * as THREE from 'three';
import { BOARD, HEAD_REST, type EnvironmentId } from '@crok/shared';
import { createRoom } from '../src/rooms/index.ts';
import { CHAIR_Z, SEAT, TABLE_TOP } from '../src/rooms/kit.ts';

const q = new URLSearchParams(location.search);
const env = (q.get('env') ?? 'bar') as EnvironmentId;
const quality = q.get('quality') === 'low' ? 'low' : 'high';
const still = q.has('still');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: still });
renderer.setPixelRatio(still ? 1 : Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 54), innerWidth / innerHeight, 0.05, 40);
let view = q.get('view') ?? 'near';
function look(v = view, x = Number(q.get('x') ?? 0), pitch = Number(q.get('pitch') ?? -13)) {
  view = v;
  const s = v === 'far' ? -1 : 1;
  camera.position.set(x * s, HEAD_REST.y, HEAD_REST.z * s);
  camera.rotation.set((pitch * Math.PI) / 180, s > 0 ? 0 : Math.PI, 0, 'YXZ'); // the game watches at 13 to 15 degrees down
}

function standInBoard(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshPhysicalMaterial({ color: 0xc98d4b, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a2415, roughness: 0.5 });
  const total = 0.4;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(total, total, 0.03, 96), dark); base.position.y = -0.037;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(BOARD.surfaceR, BOARD.surfaceR, 0.02, 96), wood); top.position.y = -0.01;
  const rail = new THREE.Mesh(new THREE.TorusGeometry(total - 0.01, 0.012, 12, 96), dark); rail.rotation.x = Math.PI / 2; rail.position.y = 0.005;
  g.add(base, top, rail);
  g.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  return g;
}
/** Rough seated figure so gags can be checked for being hidden behind the opponent. */
function sitter(): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: 0x46586b, roughness: 0.9 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.3, 6, 20), m); torso.position.set(0, SEAT + 0.32, CHAIR_Z); torso.scale.x = 1.25;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 18), m); head.scale.y = 1.2; head.position.set(0, 0.46, CHAIR_Z - 0.12);
  g.add(torso, head);
  return g;
}

const room = await createRoom(env, quality);
scene.add(room.root, standInBoard());
if (q.has('sitter')) { const s = sitter(); if (view !== 'far') s.rotation.y = Math.PI; scene.add(s); }
scene.environment = room.environment;
scene.background = room.background;
renderer.toneMappingExposure = room.exposure * Number(q.get('ev') ?? 1);
look();

const api = {
  renderer, scene, camera, room, look, THREE, TABLE_TOP,
  /** Skinned people as plain triangles, for the shadow stand-ins in the Blender scenes. */
  people() {
    const out: Record<string, { p: number[]; i: number[] }> = {}, v = new THREE.Vector3();
    room.root.updateMatrixWorld(true);
    room.root.traverse((o) => {
      const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return;
      const pos = m.geometry.getAttribute('position'), p: number[] = [];
      for (let i = 0; i < pos.count; i++) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); p.push(+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)); }
      out[m.name] = { p, i: Array.from(m.geometry.index!.array) };
    });
    return out;
  },
  gags: () => room.scheduler.gags.map((g) => ({ id: g.id, duration: g.duration, side: g.side })),
  /** Steps ambient life, poses a gag at time t, draws one frame. */
  shot(o: { view?: string; x?: number; pitch?: number; gag?: string; t?: number; step?: number; fov?: number; pos?: number[]; at?: number[] } = {}) {
    look(o.view ?? view, o.x, o.pitch);
    if (o.pos) { camera.position.fromArray(o.pos); camera.lookAt(new THREE.Vector3().fromArray(o.at ?? [0, 0, 0])); }
    camera.fov = o.fov ?? Number(q.get('fov') ?? 54); camera.updateProjectionMatrix();
    room.update(o.step ?? 0.016, { calm: true, gags: 'full' });
    if (o.gag) { room.scheduler.start(o.gag); room.scheduler.time = o.t ?? 0; room.scheduler.active?.play(o.t ?? 0); }
    renderer.render(scene, camera);
    const r = { triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, textures: renderer.info.memory.textures };
    return r;
  },
};
(window as unknown as { dev: typeof api }).dev = api;

if (q.get('gag')) room.scheduler.start(q.get('gag')!);
if (still) api.shot({ gag: q.get('gag') ?? undefined, t: Number(q.get('t') ?? 0) });
else {
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = (now - last) / 1000; last = now;
    room.update(dt, { calm: false, gags: 'full' });
    renderer.render(scene, camera);
    document.getElementById('p')!.textContent = `${env} ${view} ${renderer.info.render.triangles} tris ${renderer.info.render.calls} calls ${room.scheduler.active?.id ?? ''}`;
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'v') look(view === 'far' ? 'near' : 'far');
    const g = room.scheduler.gags[Number(e.key) - 1]; if (g) room.scheduler.start(g.id);
  });
}
document.title = 'ready';
