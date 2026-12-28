/** Films the opponent's hands through the audit's scripts: rows of his own view, the player's seated view and one from the side. window.film(name, fps) returns a sheet. */
import { dev } from './people.ts';
import { play, SCENARIOS } from '../test/people/scenarios.ts';
import * as THREE from 'three';
import { BOARD, DISC } from '@crok/shared';

const { man, scene, renderer } = dev, W = 260, H = 190; renderer.setSize(W * 3, H); renderer.setPixelRatio(1); renderer.setScissorTest(true);
const cam = new THREE.PerspectiveCamera(30, W / H, 0.02, 20), v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), at = v(), r = man!.rig, root = man!.root;
const VIEWS = ['his', 'player', 'side'] as const, extra: Record<string, [number[], number[]?]> = {};
let spot: { place: number } | null = null; const disc = new THREE.Mesh(new THREE.CylinderGeometry(DISC.r, DISC.r, DISC.h, 32), new THREE.MeshStandardMaterial({ color: 0x201612, roughness: 0.4 })); scene.add(disc);
const set = man!.setAim, fl = man!.flick; let gone = 0; man!.setAim = (a) => { if (a) { spot = a; gone = 0; } set(a); }; man!.flick = () => { gone = 0.06; fl(); };
function shoot(which: 'both' | 'r' | 'l', views: readonly string[] = VIEWS): void {
  root.updateWorldMatrix(true, true); const pts = (which === 'both' ? ['r', 'l'] : [which]).flatMap((s) => ['hand', 'middle3', 'thumb3', 'index3'].map((b) => root.localToWorld(r.at(`${b}_${s}`).clone())));
  const c = new THREE.Box3().setFromPoints(pts).getCenter(at), rad = Math.max(0.085, ...pts.map((p) => p.distanceTo(c))) + 0.035;
  views.forEach((n, i) => {
    const e = n === 'his' ? root.localToWorld(man!.eye.clone()).add(v(0, 0.02, 0.04)) : n === 'player' ? v(0, 0.46, 0.66) : n === 'side' ? c.clone().add(v(1.1, 0.16, 0.12)) : v(...(extra[n]![0] as [number, number, number])).add(c);
    cam.position.copy(e); cam.up.set(0, 1, 0); cam.near = 0.05; cam.lookAt(c); cam.fov = Math.min(70, (2 * Math.atan((rad * 0.85) / e.distanceTo(c)) * 180) / Math.PI); cam.updateProjectionMatrix(); renderer.setViewport(i * W, 0, W, H); renderer.setScissor(i * W, 0, W, H); renderer.shadowMap.autoUpdate = i === 0;
    // from his own eyes his head would be in the way
    renderer.render(scene, cam);
  });
}
const place = () => { disc.visible = !!spot; if (spot) disc.position.set(-Math.sin(spot.place) * BOARD.outerLineR, DISC.h / 2, -Math.cos(spot.place) * BOARD.outerLineR); };
/** One sheet: every tile is his view, player's view, side view of one moment. */
export function film(name: string, fps = 8, which: 'both' | 'r' | 'l' = 'both', cols = 2, from = 0, to = 99): string {
  const s = SCENARIOS.find((x) => x.name === name)!, every = Math.round(60 / fps), shots: HTMLCanvasElement[] = []; spot = null;
  play(man!, s, (t, f) => {
    if (gone > 0) { gone -= 1 / 60; if (gone <= 0) spot = null; }
    if (f % every || t < from || t > to) return; place(); shoot(which); const c = document.createElement('canvas'); c.width = W * 3; c.height = H; const g = c.getContext('2d')!; g.drawImage(renderer.domElement, 0, 0); g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.fillText(`${name}  ${t.toFixed(2)}s`, 6, 15); shots.push(c);
  });
  return sheet(shots, cols);
}
/** One moment out of each of many scripts. */
export function moments(list: [string, number][], which: 'both' | 'r' | 'l' = 'both', cols = 2): string {
  const shots: HTMLCanvasElement[] = [];
  for (const [name, when] of list) { const s = SCENARIOS.find((x) => x.name === name); if (!s) continue; spot = null; let done = false; play(man!, { ...s, len: Math.min(s.len, when + 0.02) }, (t) => { if (gone > 0) { gone -= 1 / 60; if (gone <= 0) spot = null; } if (done || t < when - 1e-3) return; done = true; place(); shoot(which); const c = document.createElement('canvas'); c.width = W * 3; c.height = H; const g = c.getContext('2d')!; g.drawImage(renderer.domElement, 0, 0); g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.fillText(`${name}  ${t.toFixed(2)}s`, 6, 15); shots.push(c); }); }
  return sheet(shots, cols);
}
/** Big pictures of one hand at one moment, from directions given in metres from the hand (root turned: he faces +z here). */
export function big(name: string, when: number, side: 'r' | 'l', dirs: number[][], w = 520, h = 420, rad = 0.13): string {
  const s = SCENARIOS.find((x) => x.name === name)!, c = document.createElement('canvas'); c.width = w * dirs.length; c.height = h; const g = c.getContext('2d')!; let done = false; spot = null; renderer.setSize(w, h); renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.shadowMap.autoUpdate = true;
  play(man!, { ...s, len: Math.min(s.len, when + 0.02) }, (t) => { if (done || t < when - 1e-3) return; done = true; place(); root.updateWorldMatrix(true, true); const m = root.localToWorld(r.at(`middle1_${side}`).clone());
    dirs.forEach((d, i) => { cam.aspect = w / h; cam.fov = (2 * Math.atan(rad / 0.8) * 180) / Math.PI; cam.position.set(d[0]!, d[1]!, d[2]!).setLength(0.8).add(m); cam.lookAt(m); cam.updateProjectionMatrix(); renderer.render(scene, cam); g.drawImage(renderer.domElement, i * w, 0); }); });
  cam.aspect = W / H; renderer.setSize(W * 3, H); return c.toDataURL('image/jpeg', 0.9);
}
function sheet(shots: HTMLCanvasElement[], cols: number): string { const c = document.createElement('canvas'), n = Math.ceil(shots.length / cols); c.width = cols * W * 3; c.height = n * H; const g = c.getContext('2d')!; shots.forEach((s, i) => g.drawImage(s, (i % cols) * W * 3, Math.floor(i / cols) * H)); return c.toDataURL('image/jpeg', 0.88); }
Object.assign(window, { film, moments, big, names: SCENARIOS.map((s) => s.name), extra });
document.title = 'hands ready';
