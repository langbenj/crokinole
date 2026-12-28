/**
 * Petting the dog, filmed: two takes of a real-looking hand and dog, seen from the player's own eyes, cut out and hung before the camera at
 * the dog's distance, so that the room behind and the table in front stay what they are. Every take begins and ends as the 3D dog sits.
 * Whatever goes wrong (no video, a browser that refuses) the 3D hand does the petting instead: petting.ts.
 */
import * as THREE from 'three';
import type { EnvironmentId } from '@crok/shared';
import { filmMaterials, type FilmUniforms } from '../rooms/film.shader.ts';

/** The lens the picture for the takes was made with, and how far off the film hangs: behind the edge of the table, before the floor. */
export const LENS = 38.65, FAR = 1.15, SHAPE = 16 / 9;
const TAKES = ['dog/pet1.mp4', 'dog/pet2.mp4'], IN = 0.26, OUT = 0.3, PATIENCE = 1600;
/** The takes were lit evenly; each room has its own light. */
const LIGHT: Record<EnvironmentId, { exposure: number; tint: [number, number, number] }> = { bar: { exposure: 0.8, tint: [1, 0.8, 0.58] }, kitchen: { exposure: 1.15, tint: [1, 0.97, 0.9] }, cottage: { exposure: 0.95, tint: [1, 0.86, 0.66] }, hall: { exposure: 0.95, tint: [1, 0.98, 0.92] }, cafe: { exposure: 0.95, tint: [1, 0.97, 0.94] } };

export class PetFilm {
  readonly root = new THREE.Group(); private u: FilmUniforms; private show: { value: number }; private geo: THREE.PlaneGeometry; private mats: THREE.Material[];
  private reels: { el: HTMLVideoElement; tex: THREE.VideoTexture; seen: boolean; bad: boolean; run: number; held: boolean }[] = []; private on = -1; private asked = 0; private more = false; private last = Math.random() < 0.5 ? 0 : 1;
  constructor(base: string) {
    const h = 2 * FAR * Math.tan((LENS * Math.PI) / 360), m = filmMaterials({ exposure: 1, tint: [1, 1, 1], black: 0.04, saturation: 1.06, shadow: 0, shadowSize: [1, 1], choke: [0.06, 0.94], key: [0, 0, 0], unmix: 0, green: 1 }); this.u = m.uniforms; this.mats = [m.colour, m.depth];
    this.show = m.uniforms.show as { value: number }; this.show.value = 0;
    this.geo = new THREE.PlaneGeometry(h * SHAPE, h); for (const [i, mat] of this.mats.entries()) { const q = new THREE.Mesh(this.geo, mat); q.name = 'film-dog'; q.frustumCulled = false; q.renderOrder = 30 + i * 0.001; if (!i) q.onBeforeRender = (r) => { this.u.expo.value = r.toneMappingExposure; }; this.root.add(q); }
    this.root.visible = false; this.root.matrixAutoUpdate = false; (this.u.still.value as THREE.Vector2).set(0, 0);
    for (const t of TAKES) {
      const el = document.createElement('video'); el.muted = el.defaultMuted = true; el.playsInline = true; el.preload = 'auto'; el.setAttribute('muted', ''); el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', ''); el.tabIndex = -1; el.setAttribute('aria-hidden', 'true'); el.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none'; document.body.append(el);
      const tex = new THREE.VideoTexture(el); tex.colorSpace = THREE.NoColorSpace; const r = { el, tex, seen: false, bad: false, run: 0, held: false }; el.addEventListener('error', () => { r.bad = true; }); el.src = `${base}films/${t}`; this.reels.push(r);
    }
  }
  /** The light the film is shown in: the 3D dog is drawn in the same one. */
  get tone(): Pick<FilmUniforms, 'tint' | 'expo' | 'grade'> { return { tint: this.u.tint, expo: this.u.expo, grade: this.u.grade }; }
  /** One of the takes has arrived far enough to be played through. */
  get able(): boolean { return this.reels.some((r) => !r.bad && r.el.readyState >= 3); }
  get active(): boolean { return this.asked > 0; }
  /** 0 the 3D dog, 1 the film. */
  get mix(): number { return this.show.value; }
  light(env: EnvironmentId): void { const l = LIGHT[env]; (this.u.tint.value as THREE.Vector3).set(...l.tint).multiplyScalar(l.exposure); }
  /** Again while it runs: another take follows this one. */
  start(): void { if (this.asked) { this.more = true; this.leaving = false; } else { this.asked = performance.now(); this.more = this.leaving = false; this.take(); } }
  private take(): void {
    const good = this.reels.map((r, i) => ({ r, i })).filter(({ r }) => !r.bad && r.el.readyState >= 2), next = good.find(({ i }) => i !== this.last) ?? good[0]; if (!next) { this.on = -1; return; }
    const r = next.r, me = ++r.run, v = r.el, chained = this.show.value > 0.9; this.on = this.last = next.i; r.seen = false; r.held = !chained; v.currentTime = 0;
    const there = () => { if (me !== r.run || r.seen) return; r.seen = true; r.tex.needsUpdate = true; if (r.held) { v.pause(); v.currentTime = 0; } }; // his first picture stands still until the eyes are there
    if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(there); else (v as HTMLVideoElement).addEventListener('timeupdate', there, { once: true });
    this.play(r);
  }
  /** Is there hand or dog at this spot of the screen (-1..1 each way)? Read from the matte of the picture on show. */
  covers(x: number, y: number, cam: THREE.PerspectiveCamera): boolean {
    const r = this.reels[this.on]; if (!r || !r.seen || this.show.value < 0.3) return false; const n = new THREE.Vector3(x, y, 0.5).unproject(cam), o = cam.getWorldPosition(new THREE.Vector3()), q = M2.copy(this.root.matrix).invert(); n.applyMatrix4(q); o.applyMatrix4(q); n.sub(o); const t = -o.z / n.z, p = this.geo.parameters as { width: number; height: number }, u = (o.x + n.x * t) / p.width + 0.5, v = 0.5 - (o.y + n.y * t) / p.height; if (!(t > 0) || u < 0 || u > 1 || v < 0 || v > 1) return false;
    try { const c = (this.probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!), W = r.el.videoWidth, H = r.el.videoHeight / 2, g = W * 0.04; c.canvas.width = c.canvas.height = 5; c.drawImage(r.el, u * W - g / 2, H + Math.min(H - g, Math.max(0, v * H - g / 2)), g, g, 0, 0, 5, 5); const d = c.getImageData(0, 0, 5, 5).data; for (let i = 1; i < d.length; i += 4) if (d[i]! > 128) return true; return false; } catch { return true; }
  }
  private probe: CanvasRenderingContext2D | null = null;
  /** Enough: whatever is on show fades into the 3D dog, as he sits. */
  stop(): void { if (this.asked) { this.more = false; this.leaving = true; } }
  /** Over, or sent away: the eyes turn home, and on the way the film gives the place back. */
  get closing(): boolean { return this.asked > 0 && this.leaving; }
  private leaving = false;
  /** Stopped again before it had begun is no fault; anything else is. */
  private play(r: { el: HTMLVideoElement; bad: boolean }): void { r.el.play().catch((e: unknown) => { if ((e as DOMException)?.name !== 'AbortError') r.bad = true; }); }
  /** Every frame, once the eyes are on the dog. Returns 'failed' when the 3D hand has to do it, 'done' at the end. */
  update(dt: number, cam: THREE.PerspectiveCamera, mirrored: boolean, anchor: THREE.Matrix4 = cam.matrixWorld, eyes = 0): 'on' | 'done' | 'failed' {
    if (this.leaving && this.show.value === 0) { this.end(); return 'done'; }
    const r = this.reels[this.on]; if (!r || r.bad || (!r.seen && performance.now() - this.asked > PATIENCE && this.show.value === 0)) { this.end(); return 'failed'; }
    if (r.held && r.seen && this.show.value >= 1 && eyes > 0.995) { r.held = false; this.play(r); }
    if (r.seen) { this.u.a.value = this.u.b.value = r.tex; const row = 2 / Math.max(2, r.el.videoHeight); (this.u.rows.value as THREE.Vector2).set(row, row); }
    const left = r.held ? 9 : r.el.ended ? 0 : r.el.duration - r.el.currentTime;
    if (this.more && left < 0.09) { this.more = false; this.take(); } // both takes begin and end in one and the same picture
    if (!this.more && r.seen && left < 0.12) this.leaving = true; // he sits as he sat at the start: the eyes may go home
    this.show.value = this.leaving ? Math.max(0, this.show.value - dt / OUT) : r.seen && r.el.readyState >= 2 && !r.el.seeking ? Math.min(1, this.show.value + dt / IN) : this.show.value;
    cam.updateMatrixWorld(); this.root.matrix.copy(anchor).multiply(M.makeTranslation(0, 0, -FAR)); if (mirrored) this.root.matrix.multiply(M.makeScale(-1, 1, 1)); this.root.matrixWorldNeedsUpdate = true; this.root.visible = this.show.value > 0.002;
    return 'on';
  }
  /** The eyes are still on their way to him: the take begins when they are there. */
  wait(): void { this.asked = performance.now(); }
  end(): void { this.asked = 0; this.leaving = false; this.more = false; this.show.value = 0; this.root.visible = false; for (const r of this.reels) r.el.pause(); this.on = -1; }
  dispose(): void { this.end(); for (const r of this.reels) { r.el.removeAttribute('src'); r.el.load(); r.el.remove(); r.tex.dispose(); } this.geo.dispose(); for (const m of this.mats) m.dispose(); this.root.removeFromParent(); }
}
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4();
