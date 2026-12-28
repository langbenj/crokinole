/** The television in the corner by the window. It has channels, none of them good, and it loses the picture when it matters. */
import * as THREE from 'three';
import type { Kit } from './kit.ts';
import { clamp01, smooth } from './gags.ts';
import { Parts } from './bar.props.ts';
import type { AmbientCube } from './kit.ts';

export type Channel = 'match' | 'fish' | 'weather' | 'replay' | 'snow' | 'fire';
export interface BarTv { mesh: THREE.Object3D; show(c: Channel, seconds?: number): void; update(dt: number): void; channel(): Channel }

const W = 224, HH = 126;
export function makeTv(kit: Kit, at: [number, number, number], yaw: number, light: AmbientCube): BarTv {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = HH; const g = cv.getContext('2d')!, tex = kit.keep(new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace;
  const group = new THREE.Group(); group.position.set(...at); group.rotation.set(0.12, yaw, 0, 'YXZ');
  const body = new THREE.Mesh(kit.keep(new Parts().box(0.66, 0.40, 0.045, [0.012, 0.012, 0.013, 1]).box(0.30, 0.18, 0.05, [0.02, 0.02, 0.02, 1], 0, 0, -0.045).box(0.05, 0.05, 0.16, [0.02, 0.02, 0.02, 1], 0, 0, -0.13).geometry()), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }));
  kit.ambient(body, light, 0.8);
  const screen = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(0.624, 0.351)), kit.keep(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.62, 0.62, 0.66) }))); screen.position.z = 0.0235;
  group.add(body, screen);
  const list: Channel[] = ['match', 'fish', 'weather', 'match', 'fire']; let ch: Channel = 'match', t = 0, left = 24, idx = 0, tick = 0, seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const vig = () => { const r = g.createRadialGradient(W / 2, HH / 2, 30, W / 2, HH / 2, 140); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = r; g.fillRect(0, 0, W, HH); };
  /** The board from above, in a pool of light. s = half width on screen. */
  const board = (cx: number, cy: number, s: number, sq: number) => {
    g.fillStyle = '#2b1a10'; g.fillRect(0, 0, W, HH); const e = (r: number, f: string | null, l?: string, w = 1) => { g.beginPath(); g.ellipse(cx, cy, r, r * sq, 0, 0, 7); if (f) { g.fillStyle = f; g.fill(); } if (l) { g.strokeStyle = l; g.lineWidth = w; g.stroke(); } };
    e(s * 1.16, '#3c2214'); const q = g.createRadialGradient(cx - s * 0.2, cy - s * 0.3 * sq, s * 0.1, cx, cy, s); q.addColorStop(0, '#f0c27a'); q.addColorStop(1, '#b87a38'); e(s, null); g.fillStyle = q; g.fill(); e(s * 0.94, null, '#4a2c16'); e(s * 0.62, null, '#4a2c16'); e(s * 0.3, null, '#4a2c16'); e(s * 0.06, '#4b2a12');
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; g.fillStyle = '#caa24a'; g.fillRect(cx + Math.cos(a) * s * 0.3 - 1, cy + Math.sin(a) * s * 0.3 * sq - 2, 2, 3); }
  };
  const disc = (x: number, y: number, r: number, c: string, sq: number) => { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x + 1, y + r * 0.35, r, r * sq, 0, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, r * sq, 0, 0, 7); g.fill(); };
  const score = (a: number, b: number) => { g.fillStyle = 'rgba(12,16,30,.85)'; g.fillRect(8, HH - 22, 62, 14); g.fillStyle = '#c53b2c'; g.fillRect(8, HH - 22, 4, 14); g.fillStyle = '#e4d6b0'; g.fillRect(39, HH - 22, 4, 14); g.fillStyle = '#fff'; g.font = 'bold 11px sans-serif'; g.fillText(String(a), 17, HH - 11); g.fillText(String(b), 48, HH - 11); };
  const draw = () => {
    if (ch === 'match') { const c = t % 9, wide = c < 6; if (wide) { board(W / 2, 64, 62, 0.62); const seeds = [[-0.4, 0.2], [0.55, -0.3], [0.1, 0.72], [-0.7, -0.35], [0.36, 0.5]]; seeds.forEach(([x, y], i) => disc(W / 2 + x! * 62, 64 + y! * 62 * 0.62, 4, i % 2 ? '#2a1a14' : '#d8b98a', 0.62)); const u = clamp01((c - 1.2) / 1.6), k = 1 - (1 - u) ** 2; if (c > 1.2) disc(W / 2 + 62 * (0.1 - 0.15 * k), 64 + 62 * 0.62 * (0.9 - 1.0 * k + (u > 0.9 ? 0.05 : 0)), 4, '#d8b98a', 0.62); }
      else { g.fillStyle = '#1b2a3c'; g.fillRect(0, 0, W, HH); g.fillStyle = '#26405c'; for (let i = 0; i < 9; i++) g.fillRect(i * 28 + ((t * 6) % 28) - 28, 0, 12, HH); const n = 2 * Math.sin(t * 5); g.fillStyle = '#3d4a35'; g.beginPath(); g.ellipse(W / 2, HH + 18, 52, 56, 0, 0, 7); g.fill(); g.fillStyle = '#c99a78'; g.beginPath(); g.ellipse(W / 2, 54 + n, 19, 25, 0, 0, 7); g.fill(); g.fillStyle = '#4a3526'; g.beginPath(); g.ellipse(W / 2, 40 + n, 20, 14, 0, Math.PI, 0); g.fill(); g.fillStyle = '#7a4a3c'; g.fillRect(W / 2 - 6, 68 + n, 12, 2 + 2 * Math.abs(Math.sin(t * 9))); }
      score(85 + 5 * (Math.floor(t / 9) % 3), 70); }
    else if (ch === 'replay') { const c = t % 4.2, s = 62 + 70 * smooth(c / 2.4), sq = 0.75; board(W / 2, 66, s, sq); const u = clamp01(c / 2.4), in_ = c > 2.4; const r = s * 0.075; if (!in_) disc(W / 2 + s * 0.5 * (1 - u) ** 1.3, 66 + s * sq * 0.8 * (1 - u) ** 1.3, r, '#e2c08c', sq); else { disc(W / 2, 67, r * 0.82, '#a5824f', sq); const f = (c - 2.4) / 0.9; if (f < 1) { g.strokeStyle = `rgba(255,236,170,${1 - f})`; g.lineWidth = 3; g.beginPath(); g.ellipse(W / 2, 66, r + f * s * 0.8, (r + f * s * 0.8) * sq, 0, 0, 7); g.stroke(); } } if (Math.floor(t * 2) % 2) { g.fillStyle = '#e23a2a'; g.beginPath(); g.arc(16, 16, 5, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.beginPath(); g.moveTo(34, 10); g.lineTo(26, 16); g.lineTo(34, 22); g.moveTo(43, 10); g.lineTo(35, 16); g.lineTo(43, 22); g.fill(); }
    else if (ch === 'fish') { const q = g.createLinearGradient(0, 0, 0, HH); q.addColorStop(0, '#8fb6c8'); q.addColorStop(0.5, '#4f8296'); q.addColorStop(1, '#12333f'); g.fillStyle = q; g.fillRect(0, 0, W, HH); g.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 16; i++) g.fillRect((i * 37 + t * 8 * (1 + (i % 3))) % W, 62 + ((i * 13) % 58), 18, 1); const c = (t % 5) / 1.3; if (c < 1) { const x = 60 + 100 * c, y = 74 - 210 * c * (1 - c), a = -0.9 + 1.8 * c; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#a8b0a0'; g.beginPath(); g.ellipse(0, 0, 21, 8, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-18, 0); g.lineTo(-31, -9); g.lineTo(-28, 9); g.fill(); g.fillStyle = '#c86a50'; g.fillRect(-12, 0, 24, 2); g.restore(); } g.fillStyle = '#25302a'; g.fillRect(0, 52, W, 5); g.fillStyle = '#6a4a30'; g.beginPath(); g.ellipse(178, 74, 32, 8, 0, 0, Math.PI); g.fill(); g.fillStyle = '#b06a3a'; g.fillRect(172, 52, 12, 22); g.beginPath(); g.arc(178, 46, 7, 0, 7); g.fill(); g.strokeStyle = '#ddd'; g.beginPath(); g.moveTo(172, 58); g.lineTo(120, 30 + 6 * Math.sin(t * 3)); g.stroke(); }
    else if (ch === 'weather') { g.fillStyle = '#2a5c86'; g.fillRect(0, 0, W, HH); g.fillStyle = '#6d9a58'; g.beginPath(); g.ellipse(120, 76, 78, 44, 0.3, 0, 7); g.fill(); for (let i = 0; i < 5; i++) { const x = 60 + i * 34, y = 40 + ((i * 29) % 46); g.fillStyle = '#dfe6ec'; for (const [a, b, r] of [[0, 0, 9], [9, 2, 7], [-9, 2, 7]] as const) { g.beginPath(); g.arc(x + a + 3 * Math.sin(t + i), y + b, r, 0, 7); g.fill(); } g.fillStyle = '#bfe0ff'; for (let k = 0; k < 4; k++) g.fillRect(x - 9 + k * 6, y + 9 + ((t * 26 + k * 5 + i * 3) % 14), 1.5, 5); } g.fillStyle = '#2b2b33'; g.beginPath(); g.ellipse(26, HH + 6, 24, 58, 0, 0, 7); g.fill(); g.fillStyle = '#d2a486'; g.beginPath(); g.ellipse(26, 46, 10, 13, 0, 0, 7); g.fill(); g.strokeStyle = '#2b2b33'; g.lineWidth = 7; g.beginPath(); g.moveTo(38, 82); g.lineTo(66 + 14 * Math.sin(t * 1.4), 60 + 10 * Math.sin(t * 2.1)); g.stroke(); }
    else if (ch === 'fire') { g.fillStyle = '#150a05'; g.fillRect(0, 0, W, HH); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 26; i++) { const a = (t * (0.7 + (i % 5) * 0.12) + i * 0.137) % 1, x = W / 2 + Math.sin(i * 7.3) * 58 + 8 * Math.sin(t * 4 + i), y = 112 - a * 78, r = 22 * (1 - a) + 4, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,${(150 - 90 * a) | 0},30,${0.5 * (1 - a)})`); q.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); } g.globalCompositeOperation = 'source-over'; g.fillStyle = '#2a140a'; g.fillRect(44, 106, 136, 9); g.fillRect(60, 98, 100, 8); }
    else { const im = g.createImageData(W, HH); for (let i = 0; i < im.data.length; i += 4) { const y = (i / 4 / W) | 0, v = (40 + 170 * rnd()) * (Math.abs(((y + t * 90) % HH) - 30) < 10 ? 0.45 : 1); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); }
    vig(); tex.needsUpdate = true;
  };
  draw();
  return {
    mesh: group, channel: () => ch,
    show(c, seconds = 8) { ch = c; t = 0; left = seconds; draw(); },
    update(dt) { t += dt; tick += dt; left -= dt; if (left <= 0) { idx = (idx + 1) % list.length; ch = list[idx]!; t = 0; left = 16 + 14 * rnd(); } if (tick > 0.083) { tick = 0; draw(); } },
  };
}
