/** ?skin=maple &view=seat|top|close|hole|rail|disc &quality=high|low &discs=0 &bar=0. Draws only when something changes. */
import * as THREE from 'three';
import { BOARD, DISC, HEAD_REST, SKIN_IDS, type Seat, type SkinId } from '@crok/shared';
import type { Quality } from '../src/contracts';
import { createBoard } from '../src/board';

const q = new URLSearchParams(location.search), skin = (q.get('skin') ?? 'maple') as SkinId, view = q.get('view') ?? 'seat', quality = (q.get('quality') ?? 'high') as Quality;
const canvas = document.getElementById('c') as HTMLCanvasElement;
if (q.get('bar') !== '0') document.getElementById('bar')!.innerHTML = SKIN_IDS.map((s) => `<a href="?skin=${s}">${s}</a>`).join('') + ['top', 'close', 'hole', 'rail'].map((v) => `<a href="?skin=${skin}&view=${v}">${v}</a>`).join('');
const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
r.setPixelRatio(Number(q.get('dpr') ?? 1)); r.setSize(innerWidth, innerHeight, false);
r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = Number(q.get('ev') ?? 1.0); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;

/** Warm studio: a dim room, one tall window to the left and behind, a hanging lamp, a few small bulbs for streaks. */
function studio(): THREE.Scene {
  const s = new THREE.Scene(), box = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.ColorRepresentation, gain = 1, side: THREE.Side = THREE.FrontSide) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(gain), side })); m.position.set(x, y, z); s.add(m); return m;
  };
  const dark = skin === 'neon' ? 0.25 : 1;
  box(7, 3.4, 6, 0, 0.95, 0, 0x8a7768, 0.42 * dark, THREE.BackSide); box(7, 0.02, 6, 0, 2.6, 0, 0xb9aa98, 0.55 * dark); box(7, 0.02, 6, 0, -0.74, 0, 0x4a3322, 0.4 * dark);
  for (const y of [0.75, 1.55]) for (const x of [-2.1, -1.35]) box(0.68, 0.72, 0.02, x, y, -2.9, 0xfff1dc, 9 * dark);
  box(0.02, 1.7, 1.6, -3.4, 1.2, 0.4, 0xffeedb, 5 * dark);
  const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc98a).multiplyScalar(26 * dark) })); l.position.set(0.75, 1.15, -1.5); s.add(l);
  for (let i = 0; i < 7; i++) { const b = l.clone(); b.scale.setScalar(0.22); b.position.set(-2.4 + i * 0.85, 1.75 + 0.12 * Math.cos(i * 2.1), -2.7); s.add(b); }
  box(1.6, 1.2, 0.05, 2.0, 0.6, -2.9, 0x2a1d16, 1);
  return s;
}
const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r);
scene.environment = pm.fromScene(studio(), 0.0, 0.05, 20).texture; scene.background = scene.environment; scene.backgroundBlurriness = 0.35; scene.backgroundIntensity = 0.8;
scene.environmentIntensity = 0.85;
const key = new THREE.SpotLight(0xffe6c4, skin === 'neon' ? 1.2 : 16, 0, 0.42, 0.7); key.position.set(-1.25, 1.35, -1.15); key.castShadow = true;
key.shadow.mapSize.set(4096, 4096); key.shadow.camera.near = 0.8; key.shadow.camera.far = 3.6; key.shadow.radius = 4; key.shadow.bias = -0.0003; key.shadow.normalBias = 0.0003; scene.add(key, key.target);
const lamp = new THREE.PointLight(0xffb877, skin === 'neon' ? 0.15 : 1.3); lamp.position.set(0.75, 1.15, -1.5); scene.add(lamp);

const board = await createBoard(skin, quality); scene.add(board.root);
if (q.get('swap')) { await board.setSkin(q.get('swap') as SkinId); await board.setSkin(skin); }
const loader = new THREE.TextureLoader(), wood = await loader.loadAsync('/textures/board/maple-surface.lo.webp'); wood.wrapS = wood.wrapT = THREE.MirroredRepeatWrapping; wood.repeat.set(2.4, 2.4); wood.colorSpace = THREE.SRGBColorSpace; wood.anisotropy = 8;
const table = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.04, 1.3), new THREE.MeshStandardMaterial({ map: wood, color: skin === 'neon' ? 0x15151a : 0x7d6a58, roughness: 0.55 })); table.position.y = -0.072; table.receiveShadow = true; scene.add(table);

const put = (o: Seat, x: number, z: number, y = 0) => { const d = board.makeDisc(o); d.position.set(x, y + DISC.h / 2, z); scene.add(d); return d; };
if (q.get('discs') !== '0') {
  put(0, 0.052, 0.182); put(1, -0.034, 0.128); put(0, -0.135, -0.055); put(1, 0.148, 0.03); put(0, 0.105, -0.13); put(1, -0.075, -0.205); put(1, 0.021, -0.062); put(0, 0.215, 0.12);
  put(1, -0.232, 0.085); put(0, 0.0015, -0.001, -BOARD.holeDepth); put(1, 0.25, 0.257, -BOARD.ditchDepth); put(0, 0.226, 0.279, -BOARD.ditchDepth); put(0, -0.33, -0.13, -BOARD.ditchDepth);
}
const cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.01, 30);
const views: Record<string, () => void> = {
  seat: () => { cam.position.set(0, HEAD_REST.y, HEAD_REST.z); cam.lookAt(0, 0, 0); },
  top: () => { cam.fov = 20; cam.up.set(0, 0, -1); cam.position.set(0, 2.45, 0); cam.lookAt(0, 0, 0); },
  close: () => { cam.fov = 32; cam.position.set(-0.03, 0.2, 0.36); cam.lookAt(0.01, 0, 0.08); },
  hole: () => { cam.fov = 30; cam.position.set(0.02, 0.13, 0.17); cam.lookAt(0, 0, 0.012); },
  rail: () => { cam.fov = 32; cam.position.set(0.33, 0.17, 0.62); cam.lookAt(0.2, -0.01, 0.25); },
  graze: () => { cam.fov = 34; cam.position.set(0, 0.17, 0.62); cam.lookAt(0, -0.01, 0); },
};
(views[view] ?? views.seat!)(); cam.updateProjectionMatrix();

if (view === 'measure') measure(); else r.render(scene, cam);
const err = r.getContext().getError(); document.title = `ready ${r.info.render.triangles} tris err ${err}`;
Object.assign(window, { ready: true, info: { frame: r.info.render.triangles, calls: r.info.render.calls, ...board.root.userData.triangles, err } });
if (q.get('spin') === '1') { const t0 = performance.now(); const loop = () => { const a = Math.sin((performance.now() - t0) / 3000) * 0.5; cam.position.set(Math.sin(a) * 0.66, 0.46, Math.cos(a) * 0.66); cam.lookAt(0, 0, 0); r.render(scene, cam); requestAnimationFrame(loop); }; loop(); }

/** Straight-down orthographic view. Finds the lines in the rendered pixels, then draws the regulation drawing (typed here in inches, not read from the constants) on top. */
function measure() {
  const S = Math.min(innerWidth, innerHeight), half = 0.42, o = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, 5); o.up.set(0, 0, -1); o.position.set(0, 2, 0); o.lookAt(0, 0, 0);
  r.setSize(S, S, false); key.castShadow = false; canvas.style.cssText = `width:${S}px;height:${S}px;position:absolute`; r.render(scene, o);
  const gl = r.getContext(), px = new Uint8Array(S * S * 4); gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const lum = (x: number, z: number) => { const u = ((x / half + 1) / 2) * S - 0.5, v = ((-z / half + 1) / 2) * S - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; const g = (p: number, q: number) => { const k = (q * S + p) * 4; return px[k]! + px[k + 1]! + px[k + 2]!; }; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  const inch = 0.0254, D = Math.PI / 180;
  const dark = (at: (t: number) => number, c: number, w: number) => { let s = 0, m = 0; const n = 160, v = Array.from({ length: n }, (_, i) => at(c - w + (2 * w * i) / n)), top = [...v].sort((a, b) => b - a)[20]!; v.forEach((q, i) => { const k = Math.max(0, top - q - 60); s += k; m += k * (c - w + (2 * w * i) / n); }); return m / s; };
  const found = [4, 8, 12].map((R) => { const l = [0, 90, 180, 270].flatMap((q) => [7, 33, 57, 83].map((d) => (q + d) * D)).map((a) => dark((t) => lum(Math.sin(a) * t * inch, Math.cos(a) * t * inch), R, 0.16)); return { inches: R, mean: l.reduce((a, b) => a + b) / l.length, worst: Math.max(...l.map((x) => Math.abs(x - R))) }; });
  const lines = [45, 135, 225, 315].map((a) => { const l = [8.6, 10, 11.4].map((R) => dark((t) => lum(Math.sin(t * D) * R * inch, Math.cos(t * D) * R * inch), a, 1.6)); return { degrees: a, mean: l.reduce((p, c) => p + c) / 3 }; });
  Object.assign(window, { measured: { found, lines } });
  const c = document.createElement('canvas'); c.width = c.height = S; c.style.cssText = 'position:absolute;left:0;top:0'; document.body.append(c); const g = c.getContext('2d')!; const k = S / (2 * half);
  g.translate(S / 2, S / 2); g.lineWidth = 1.5; g.font = `600 ${Math.round(S / 70)}px system-ui`; g.textAlign = 'center';
  const ring = (R: number, col: string, dash = [14, 22]) => { g.strokeStyle = col; g.setLineDash(dash); g.beginPath(); g.arc(0, 0, R * inch * k, 0, 7); g.stroke(); };
  const text = (t: string, x: number, y: number) => { g.setLineDash([]); g.lineWidth = 4; g.strokeStyle = '#000c'; g.strokeText(t, x, y); g.fillStyle = '#fff'; g.fillText(t, x, y); g.lineWidth = 1.5; };
  for (const R of [4, 8, 12, 13]) ring(R, '#00d0ff'); ring(1.375 / 2, '#00d0ff', [6, 6]); ring(15, '#ff50c0'); ring(15 + 0.02 / inch, '#ff50c0');
  g.strokeStyle = '#ff50c0'; g.setLineDash([4, 10]); for (const a of [0, 90]) { g.beginPath(); g.moveTo(-Math.sin(a * D) * S, -Math.cos(a * D) * S); g.lineTo(Math.sin(a * D) * S, Math.cos(a * D) * S); g.stroke(); }
  g.strokeStyle = '#00d0ff'; g.setLineDash([10, 12]); for (const a of [45, 135, 225, 315]) { g.beginPath(); g.moveTo(Math.sin(a * D) * 8 * inch * k, Math.cos(a * D) * 8 * inch * k); g.lineTo(Math.sin(a * D) * 12 * inch * k, Math.cos(a * D) * 12 * inch * k); g.stroke(); }
  g.setLineDash([]); g.strokeStyle = '#ffe000'; for (let i = 0; i < 8; i++) { g.strokeStyle = '#ffe000'; const a = (22.5 + 45 * i) * D, x = Math.sin(a) * 4 * inch * k, y = Math.cos(a) * 4 * inch * k; g.beginPath(); g.arc(x, y, 0.32 * inch * k, 0, 7); g.moveTo(x * 1.1, y * 1.1); g.lineTo(x * 1.45, y * 1.45); g.stroke(); text(`${22.5 + 45 * i}`, x * 1.6, y * 1.6 + 6); }
  found.forEach((q) => text(`${q.inches} in ring: measured ${q.mean.toFixed(3)}`, 0, -(q.inches * inch * k) - 8)); text('13 in edge', 0, -13 * inch * k - 8);
  lines.forEach((q) => { const a = q.degrees * D; text(`${q.mean.toFixed(2)} deg`, Math.sin(a) * 10 * inch * k, Math.cos(a) * 10 * inch * k + (Math.cos(a) > 0 ? -16 : 24)); });
  text('SEAT 0 (+z)', 0, S / 2 - 10); text('SEAT 1 (-z)', 0, -S / 2 + 24);
}
