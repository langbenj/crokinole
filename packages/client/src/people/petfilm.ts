/**
 * The player's dog, filmed. He is on film all the time: a clip of him sitting there, two takes of a real-looking hand petting him and one
 * in which he gives his paw, made from the player's own eyes. All of them begin and end in one and the same picture, so there is never a change of dog, only a film that goes on.
 * The picture hangs where his head is and turns to whoever looks; from the place of the petting it is exactly what was filmed.
 * Where no video will play he sits there as a photograph.
 */
import { fresh } from '../files.ts';
import * as THREE from 'three';
import type { EnvironmentId } from '@crok/shared';
import { FLOOR } from './motion.ts';
import { filmMaterials, type FilmUniforms } from '../rooms/film.shader.ts';

/** The lens the picture for the takes was made with, and how far off the film hangs: behind the edge of the table, before the floor. */
export const LENS = 38.65; const FAR = 1.15, SHAPE = 16 / 9;
/** He looks away between these moments (seconds) of the sitting clip; at any other he sits as the takes begin. */
const AWAY = [1.75, 5.5] as const, HURRY = 4;
const TAKES = ['dog/pet1.mp4', 'dog/pet2.mp4', 'dog/paw.mp4'], IN = 0.26, OUT = 0.3, PATIENCE = 6000;
/** The takes were lit evenly; each room has its own light. */
const LIGHT: Record<EnvironmentId, { exposure: number; tint: [number, number, number] }> = { bar: { exposure: 0.8, tint: [1, 0.8, 0.58] }, kitchen: { exposure: 1.15, tint: [1, 0.97, 0.9] }, cottage: { exposure: 0.95, tint: [1, 0.86, 0.66] }, hall: { exposure: 0.95, tint: [1, 0.98, 0.92] }, cafe: { exposure: 0.95, tint: [1, 0.97, 0.94] } };

export class PetFilm {
  readonly root = new THREE.Group(); /** The dark under him, on the floor. */ readonly shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; void main(){ float r=length(u-.5)*2.; gl_FragColor=vec4(0.,0.,0.,.62*pow(max(0.,1.-r),1.4)); }' }));
  private u: FilmUniforms; private show: { value: number }; private geo: THREE.PlaneGeometry; private mats: THREE.Material[];
  private reels: { el: HTMLVideoElement; tex: THREE.VideoTexture; seen: boolean; bad: boolean; run: number; held: boolean }[] = []; private on = -1; private asked = 0; private more = false; private last = -1;
  private sit: PetFilm['reels'][number]; private photo: THREE.Texture | null = null; private live = false; private calm = true;
  /** Resolves when his picture is there. */ readonly still: Promise<void>;
  /** He can be seen. */
  get stands(): boolean { return !!this.photo; }
  constructor(base: string) {
    const h = 2 * FAR * Math.tan((LENS * Math.PI) / 360), m = filmMaterials({ exposure: 1, tint: [1, 1, 1], black: 0.04, saturation: 1.06, shadow: 0, shadowSize: [1, 1], choke: [0.06, 0.94], key: [0, 0, 0], unmix: 0, green: 1 }); this.u = m.uniforms; this.mats = [m.colour, m.depth];
    m.uniforms.soft.value = 0.3; // near and sharp
    this.show = m.uniforms.fade as { value: number }; this.show.value = 0;
    this.geo = new THREE.PlaneGeometry(h * SHAPE, h); for (const [i, mat] of this.mats.entries()) { const q = new THREE.Mesh(this.geo, mat); q.name = 'film-dog'; q.frustumCulled = false; q.renderOrder = 30 + i * 0.001; if (!i) q.onBeforeRender = (r) => { this.u.expo.value = r.toneMappingExposure; }; this.root.add(q); }
    this.root.visible = false; this.root.matrixAutoUpdate = false; (this.u.still.value as THREE.Vector2).set(1, 0);
    this.still = new THREE.TextureLoader().loadAsync(`${base}films/dog/idle.webp`).then((t) => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; this.photo = t; if (!this.live) this.u.a.value = t; this.u.b.value ??= t; }, () => {});
    const reel = (t: string) => {
      const el = document.createElement('video'); el.muted = el.defaultMuted = true; el.playsInline = true; el.preload = t.includes('idle') ? 'auto' : 'none'; el.setAttribute('muted', ''); el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', ''); el.tabIndex = -1; el.setAttribute('aria-hidden', 'true'); el.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none'; document.body.append(el);
      const tex = new THREE.VideoTexture(el); tex.colorSpace = THREE.NoColorSpace; const r = { el, tex, seen: false, bad: false, run: 0, held: false }; el.addEventListener('error', () => { r.bad = true; }); el.src = fresh(`${base}films/${t}`); return r;
    };
    this.sit = reel('dog/idle.mp4'); this.sit.el.loop = true; for (const t of TAKES) this.reels.push(reel(t)); for (const t of ['dog/happy.mp4', 'dog/sad.mp4']) this.moods.push(reel(t));
  }
  /** Something happened at the board: he pricks his ears, or feels for you. Nothing while he is petted or looks away. */
  private moods: PetFilm['reels'] = []; private mood: PetFilm['reels'][number] | null = null; private back = false; private then = 0;
  react(kind: 'happy' | 'sad'): void { const r = this.moods[kind === 'happy' ? 0 : 1]; if (!r || r.bad || this.asked || this.mood || !this.live || !this.calm || this.sit.el.paused) return; if (r.el.readyState < 3) { if (r.el.preload === 'none') { r.el.preload = 'auto'; r.el.load(); } return; } this.mood = r; this.back = false; this.then = performance.now(); r.el.currentTime = 0; this.play(r); }
  private feel(): void {
    const r = this.mood; if (!r) return; const T = performance.now(), dt = Math.min(0.1, (T - this.then) / 1000), v = r.el, left = v.ended ? 0 : v.duration - v.currentTime; this.then = T;
    if (r.bad || this.asked) { v.pause(); this.mood = null; if (!this.asked) this.show.value = 0; return; }
    if (v.currentTime > 0.02 && v.readyState >= 2) { this.u.b.value = r.tex; (this.u.rows.value as THREE.Vector2).y = 2 / Math.max(2, v.videoHeight); (this.u.still.value as THREE.Vector2).y = 0; if (left < IN && !this.back) { this.back = true; this.sit.el.currentTime = 0; } this.show.value = Math.max(0, Math.min(1, this.show.value + (this.back ? -dt : dt) / IN)); }
    if (this.back && this.show.value === 0) { v.pause(); this.mood = null; }
  }
  /** The takes are fetched when the game stands, or as soon as somebody wants to pet him. */
  fetch(): void { for (const r of [...this.reels, ...this.moods]) if (r.el.preload === 'none') { r.el.preload = 'auto'; r.el.load(); } }
  /** One of the takes has arrived far enough to be played through. */
  get able(): boolean { return this.reels.some((r) => !r.bad && r.el.readyState >= 3); }
  get active(): boolean { return this.asked > 0; }
  /** 0 he sits, 1 he is petted. */
  get mix(): number { return this.mood ? 0 : this.show.value; }
  light(env: EnvironmentId): void { const l = LIGHT[env]; (this.u.tint.value as THREE.Vector3).set(...l.tint).multiplyScalar(l.exposure); }
  /** Again while it runs: another take follows this one. */
  start(): void { if (this.mood) { this.mood.el.pause(); this.mood = null; this.show.value = 0; } if (this.asked) { this.more = true; this.leaving = false; } else { this.asked = performance.now(); this.more = this.leaving = false; this.take(); } }
  private take(): void {
    const good = this.reels.map((r, i) => ({ r, i })).filter(({ r }) => !r.bad && r.el.readyState >= 2), others = good.filter(({ i }) => i !== this.last), next = others[Math.floor(Math.random() * others.length)] ?? good[0]; // any of them, never the same twice in a row
    if (!next) { this.on = -1; return; }
    const r = next.r, me = ++r.run, v = r.el, chained = this.show.value > 0.9; this.on = this.last = next.i; r.seen = false; r.held = !chained; v.currentTime = 0;
    const there = () => { if (me !== r.run || r.seen) return; r.seen = true; r.tex.needsUpdate = true; if (r.held) { v.pause(); v.currentTime = 0; } }; // his first picture stands still until the eyes are there
    if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(there); else (v as HTMLVideoElement).addEventListener('timeupdate', there, { once: true });
    this.play(r);
  }
  /** Is there hand or dog at this spot of the screen (-1..1 each way)? Read from the matte of the picture on show. */
  covers(x: number, y: number, cam: THREE.PerspectiveCamera): boolean {
    if (!this.root.visible) return false; const take = this.show.value > 0.3 ? this.reels[this.on] : undefined, v = take?.seen ? take.el : this.live ? this.sit.el : null, img = v ?? (this.photo?.image as HTMLImageElement | undefined); if (!img) return false;
    const n = new THREE.Vector3(x, y, 0.5).unproject(cam), o = cam.getWorldPosition(new THREE.Vector3()), q = M2.copy(this.root.matrix).invert(); n.applyMatrix4(q); o.applyMatrix4(q); n.sub(o); const t = -o.z / n.z, p = this.geo.parameters as { width: number; height: number }, u = (o.x + n.x * t) / p.width + 0.5, w = 0.5 - (o.y + n.y * t) / p.height; if (!(t > 0) || u < 0 || u > 1 || w < 0 || w > 1) return false;
    try { const c = (this.probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!), W = v ? v.videoWidth : (img as HTMLImageElement).naturalWidth, H = v ? v.videoHeight / 2 : (img as HTMLImageElement).naturalHeight, g = W * 0.04; c.canvas.width = c.canvas.height = 5; c.drawImage(img, u * W - g / 2, (v ? H : 0) + Math.min(H - g, Math.max(0, w * H - g / 2)), g, g, 0, 0, 5, 5); const d = c.getImageData(0, 0, 5, 5).data; for (let i = v ? 1 : 3; i < d.length; i += 4) if (d[i]! > 128) return true; return false; } catch { return true; }
  }
  private probe: CanvasRenderingContext2D | null = null;
  /** Enough: whatever is on show goes over into the dog as he sits. */
  stop(): void { if (this.asked) { this.more = false; this.leaving = true; } }
  /** Over, or sent away: the eyes turn home, and on the way the film gives the place back. */
  get closing(): boolean { return this.asked > 0 && this.leaving; }
  private leaving = false;
  /** Stopped again before it had begun is no fault; anything else is. */
  private play(r: { el: HTMLVideoElement; bad: boolean }): void { r.el.play().catch((e: unknown) => { if ((e as DOMException)?.name !== 'AbortError') r.bad = true; }); }
  /** Every frame, once the eyes are on the dog. Returns 'failed' when it will not play, 'done' at the end. */
  update(dt: number, eyes = 0): 'on' | 'done' | 'failed' {
    if (this.leaving && this.show.value === 0) { this.end(); return 'done'; }
    const r = this.reels[this.on]; if (!r || r.bad || (!r.seen && performance.now() - this.asked > PATIENCE && this.show.value === 0)) { this.end(); return 'failed'; }
    if (r.held && r.seen && this.show.value >= 1 && eyes > 0.995) { r.held = false; this.play(r); }
    if (r.seen) { this.u.b.value = r.tex; (this.u.rows.value as THREE.Vector2).y = 2 / Math.max(2, r.el.videoHeight); (this.u.still.value as THREE.Vector2).y = 0; }
    const left = r.held ? 9 : r.el.ended ? 0 : r.el.duration - r.el.currentTime;
    if (this.more && left < 0.09) { this.more = false; this.take(); } // all takes begin and end in one and the same picture
    if (!this.more && r.seen && left < 0.12 && !this.leaving) { this.leaving = true; this.sit.el.currentTime = 0; } // he sits as he sat at the start: the eyes may go home
    this.show.value = this.leaving ? Math.max(0, this.show.value - dt / OUT) : r.seen && this.calm && r.el.readyState >= 2 && !r.el.seeking ? Math.min(1, this.show.value + dt / IN) : this.show.value;
    return 'on';
  }
  /** Every frame: he sits there. from = the place of the eyes for the petting (view.petPose), far = how far his head is from it, hold = no moving pictures wanted. */
  place(cam: THREE.PerspectiveCamera, from: THREE.Matrix4, far: number, mirrored: boolean, hold: boolean, out = 0): void {
    this.shade.position.set((1.074 + out) * (mirrored ? -1 : 1), FLOOR + 0.004, 0.488); this.shade.renderOrder = 1; this.shade.visible = this.stands;
    const v = this.sit.el, away = !v.paused && v.currentTime > AWAY[0] && v.currentTime < AWAY[1]; this.root.visible = this.stands; if (!this.stands) return; this.feel();
    if (hold || this.sit.bad || this.show.value >= 1) { if (!v.paused) v.pause(); } else if (v.paused && v.readyState >= 2) this.play(this.sit);
    const rate = this.asked && away ? HURRY : 1; if (v.playbackRate !== rate) v.playbackRate = rate; this.calm = !away || !this.live; // somebody turns to him while he looks elsewhere: he soon looks back, and only then the hand comes
    if (!this.live && !this.sit.bad && !v.paused && v.currentTime > 0.02 && v.readyState >= 2) { this.live = true; this.u.a.value = this.sit.tex; (this.u.rows.value as THREE.Vector2).x = 2 / Math.max(2, v.videoHeight); (this.u.still.value as THREE.Vector2).x = 0; }
    E0.setFromMatrixPosition(from); PV.setFromMatrixColumn(from, 2).multiplyScalar(-far).add(E0); cam.updateMatrixWorld(); E1.setFromMatrixPosition(cam.matrixWorld);
    this.root.matrix.lookAt(E1, PV, UP).scale(SC.setScalar(far / FAR)).setPosition(PV); if (mirrored) this.root.matrix.multiply(M.makeScale(-1, 1, 1)); this.root.matrixWorldNeedsUpdate = true;
  }
  /** The eyes are still on their way to him: the take begins when they are there. */
  wait(): void { this.asked = performance.now(); }
  end(): void { this.asked = 0; this.leaving = false; this.more = false; this.show.value = 0; for (const r of this.reels) r.el.pause(); this.on = -1; }
  dispose(): void { this.end(); this.photo?.dispose(); for (const r of [this.sit, ...this.reels, ...this.moods]) { r.el.removeAttribute('src'); r.el.load(); r.el.remove(); r.tex.dispose(); } this.geo.dispose(); this.shade.geometry.dispose(); (this.shade.material as THREE.Material).dispose(); this.shade.removeFromParent(); for (const m of this.mats) m.dispose(); this.root.removeFromParent(); }
}
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), E0 = new THREE.Vector3(), E1 = new THREE.Vector3(), PV = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
