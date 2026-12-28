/**
 * Gliding powder: a turned dish of it beside the board. A pinch goes into the gutter, the disc is rubbed in it, and slides further on that shot.
 * Seat frame, metres. The dish and the heap are drawn by the tabletop's root, so they turn with the player's seat.
 */
import * as THREE from 'three';
import { BOARD, DISC } from './core.ts';

const RING = BOARD.surfaceR + BOARD.ditchWidth / 2, FLOOR = -BOARD.ditchDepth, TOP = DISC.h / 2, GRAINS = 90;
const smooth = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
/** Where the heap lies: to the left in front of the player, where an upright phone still shows the gutter. */
export const HEAP = { angle: -0.56, x: Math.sin(-0.56) * RING, y: FLOOR, z: Math.cos(-0.56) * RING } as const;
/** Pinches last for this many discs. */
const USES = 3;
type P3 = { x: number; y: number; z: number };
interface Way { t: number; p: P3; lift?: number }

function soft(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d')!, size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function rnd(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

export class Powder {
  readonly dish = new THREE.Group(); readonly heap = new THREE.Group(); readonly dust: THREE.Points;
  /** Glows a little under the pointer. */
  readonly dishMat: THREE.MeshStandardMaterial; readonly heapMat: THREE.MeshStandardMaterial;
  /** Rubs left in the gutter. */
  left = 0;
  /** What the hand is doing, and where it (and the disc, when rubbing) is. */
  job: 'pour' | 'rub' | null = null; readonly at = new THREE.Vector3();
  private t = 0; private ways: Way[] = []; private size = 0; private keep: Array<{ dispose(): void }> = []; private speck: THREE.Texture; private film: THREE.Texture;
  private vel = new Float32Array(GRAINS * 3); private life = new Float32Array(GRAINS); private next = 0; private r = rnd(77); private spilled = 0; private film2: THREE.MeshStandardMaterial;

  constructor(wood: THREE.Material, rim: THREE.Material) {
    const k = <T extends { dispose(): void }>(x: T) => { this.keep.push(x); return x; };
    this.speck = k(soft(32, (g, s) => { const q = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); }));
    this.film = k(soft(256, (g, s) => { const r = rnd(5); for (let i = 0; i < 900; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * s * 0.47, z = 2 + r() * 11; g.fillStyle = `rgba(255,253,246,${0.03 + 0.12 * r()})`; g.beginPath(); g.ellipse(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, z, z * 0.5, r() * 3, 0, 7); g.fill(); } }));
    const white = () => k(new THREE.MeshStandardMaterial({ color: 0xf6f2e8, roughness: 1, emissive: 0xfff1d8, emissiveIntensity: 0 })); this.dishMat = white();
    const lathe = (pts: number[][], m: THREE.Material, to: THREE.Object3D) => { const o = new THREE.Mesh(k(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 56)), m); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    lathe([[0, 0], [0.019, 0], [0.021, 0.002], [0.0275, 0.008], [0.0305, 0.0165], [0.0298, 0.0185], [0.0282, 0.0185], [0.0265, 0.013], [0.0235, 0.0085], [0, 0.0075]], wood, this.dish);
    lathe([[0.0300, 0.0165], [0.0308, 0.0172], [0.0308, 0.0186], [0.0298, 0.0193], [0.0282, 0.0190], [0.0280, 0.0182]], rim, this.dish);
    const heapOf = (r: number, h: number, seed: number) => { const g = k(new THREE.PlaneGeometry(2 * r, 2 * r, 40, 40).rotateX(-Math.PI / 2)), p = g.attributes.position as THREE.BufferAttribute; const q = rnd(seed), w = Array.from({ length: 7 }, () => [q() * 6.28, 2 + q() * 5, 0.04 + q() * 0.05] as const); for (let i = 0; i < p.count; i++) { let x = p.getX(i) / r, z = p.getZ(i) / r; const f = Math.max(Math.abs(x), Math.abs(z)) / (Math.hypot(x, z) || 1); x *= f; z *= f; p.setX(i, x * r); p.setZ(i, z * r); /* the square sheet drawn in to a round one */ const a = Math.atan2(z, x); let e = 1; for (const [f, n, s] of w) e += s * Math.sin(a * Math.round(n) + f); const d = Math.hypot(x, z) / e; p.setY(i, h * Math.max(-0.12, Math.cos(Math.min(1.15, d) * 1.45) ** 1.2 || -0.12) * (1 + 0.08 * Math.sin(x * 9 + seed) * Math.cos(z * 11))); } g.computeVertexNormals(); return g; };
    const inBowl = new THREE.Mesh(heapOf(0.027, 0.0085, 11), this.dishMat); inBowl.position.y = 0.0128; inBowl.receiveShadow = true; this.dish.add(inBowl);
// what lies in the gutter is only dust: fine specks, thick in the middle, gone at the edges, following the curve of the gutter
    const dusty = k(soft(512, (g, z) => { const q = rnd(91), n = () => (q() + q() + q() - 1.5) / 1.5; g.filter = 'blur(9px)'; for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,252,244,${0.03 + 0.05 * q()})`; g.beginPath(); g.ellipse(z / 2 + n() * z * 0.3, z / 2 + n() * z * 0.26, 20 + q() * 44, 14 + q() * 34, q() * 3, 0, 7); g.fill(); } g.filter = 'none'; for (let i = 0; i < 5200; i++) { const x = n(), y = n(), w = q() < 0.06 ? 2.4 : 0.7 + q() * 1.1; g.fillStyle = `rgba(255,253,247,${0.10 + 0.5 * q() * Math.exp(-1.5 * (x * x + y * y))})`; g.fillRect(z / 2 + x * z * 0.47, z / 2 + y * z * 0.44, w, w * 1.6); } }));
    const strip = k(new THREE.PlaneGeometry(1, 1, 24, 4)), sp = strip.attributes.position as THREE.BufferAttribute; for (let i = 0; i < sp.count; i++) { const a = HEAP.angle + sp.getX(i) * 0.30, r = RING + sp.getY(i) * -0.040; sp.setXYZ(i, Math.sin(a) * r - HEAP.x, 0.0007, Math.cos(a) * r - HEAP.z); } strip.computeVertexNormals(); const up = strip.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0);
    this.film2 = k(new THREE.MeshStandardMaterial({ map: dusty, transparent: true, depthWrite: false, roughness: 1, opacity: 0, side: THREE.DoubleSide, emissive: 0xfff1d8, emissiveIntensity: 0, emissiveMap: dusty })); this.heapMat = this.film2; const lies = new THREE.Mesh(strip, this.film2); lies.receiveShadow = true; this.heap.add(lies); this.heap.visible = false;
    const g = k(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GRAINS * 3).fill(-9), 3)); this.dust = new THREE.Points(g, k(new THREE.PointsMaterial({ map: this.speck, size: 0.0042, transparent: true, opacity: 0.75, depthWrite: false, color: 0xfffaf0 }))); this.dust.frustumCulled = false;
  }
  /** The film of powder a rubbed disc wears on top. */
  coat(mesh: THREE.Object3D) { if (mesh.getObjectByName('powder')) return; const m = new THREE.Mesh(this.coatGeo ??= new THREE.CircleGeometry(DISC.r * 0.93, 40).rotateX(-Math.PI / 2), this.coatMat ??= new THREE.MeshStandardMaterial({ map: this.film, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })); m.name = 'powder'; m.position.y = TOP + 0.0004; m.renderOrder = 2; mesh.add(m); }
  wipe(mesh: THREE.Object3D) { const m = mesh.getObjectByName('powder'); if (m) mesh.remove(m); }
  private coatGeo?: THREE.CircleGeometry; private coatMat?: THREE.MeshStandardMaterial;

  /** The hand's way: from where it is to the dish and over to the gutter, or with the disc into the powder. */
  start(job: 'pour' | 'rub', from: P3, still: boolean) {
    this.job = job; this.t = 0; this.spilled = 0; const s = { ...from }, d = this.dish.position, over = { x: HEAP.x, y: 0.022, z: HEAP.z }, low = { x: HEAP.x, y: FLOOR + TOP + 0.001, z: HEAP.z };
    this.ways = job === 'pour' ? [{ t: 0, p: s }, { t: 0.55, p: { x: d.x, y: d.y + 0.032, z: d.z }, lift: 0.05 }, { t: 0.72, p: { x: d.x, y: d.y + 0.021, z: d.z } }, { t: 0.95, p: { x: d.x, y: d.y + 0.055, z: d.z } }, { t: 1.3, p: over, lift: 0.02 }, { t: 1.95, p: over }] : [{ t: 0, p: s }, { t: 0.55, p: { ...low, y: 0.03 }, lift: 0.025 }, { t: 0.72, p: low }, { t: 1.75, p: low }, { t: 1.95, p: { ...low, y: 0.03 } }];
    if (still) { this.t = 9; } this.at.set(s.x, s.y, s.z);
  }
  get scraping() { return this.job === 'pour' ? this.t > 1.3 && this.t < 1.95 : this.t > 0.72 && this.t < 1.75; }
  stop() { this.job = null; }
  clear() { this.left = 0; this.job = null; }
  /** home: where the disc waits for the hand. Returns the job that has just been finished. */
  update(dt: number, home: P3): 'pour' | 'rub' | null {
    let done: 'pour' | 'rub' | null = null;
    if (this.job) {
      this.t += dt; const w = this.ways, last = w[w.length - 1]!, back = 0.5, t = this.t;
      if (t >= last.t) { const u = smooth((t - last.t) / back); this.at.set(last.p.x + (home.x - last.p.x) * u, last.p.y + (home.y - last.p.y) * u + 0.03 * Math.sin(Math.PI * u), last.p.z + (home.z - last.p.z) * u); if (t >= last.t + back) { done = this.job; if (this.spilled === 0) this.land(this.job); this.job = null; } }
      else { let i = 1; while (w[i]!.t <= t) i++; const a = w[i - 1]!, b = w[i]!, u = smooth((t - a.t) / (b.t - a.t)); this.at.set(a.p.x + (b.p.x - a.p.x) * u, a.p.y + (b.p.y - a.p.y) * u + (b.lift ?? 0) * Math.sin(Math.PI * u), a.p.z + (b.p.z - a.p.z) * u); }
      if (this.job === 'pour' && t > 1.3 && t < 1.95) { this.at.x += 0.0028 * Math.sin(t * 46); this.at.z += 0.0022 * Math.sin(t * 39 + 1); for (let n = 0; n < 2; n++) this.puff(this.at.x, this.at.y - 0.008, this.at.z, 0.02, -0.05); if (t > 1.55 && !this.spilled) this.land('pour'); }
      if (this.job === 'rub' && t > 0.72 && t < 1.75) { const u = Math.sin(Math.PI * Math.min(1, (t - 0.72) / 1.03)), a = (t - 0.72) * 13; const c = Math.cos(HEAP.angle), s = Math.sin(HEAP.angle), x = Math.cos(a) * 0.011 * u, z = Math.sin(a) * 0.0055 * u; this.at.x += x * c + z * s; this.at.z += -x * s + z * c; if (this.r() < dt * 26) this.puff(this.at.x, FLOOR + 0.006, this.at.z, 0.09, 0.05); if (t > 1.3 && !this.spilled) this.land('rub'); }
    }
    const goal = this.left ? 0.4 + (0.5 * this.left) / USES : 0; this.size += (goal - this.size) * (1 - Math.exp(-dt * 7)); this.heap.visible = this.size > 0.03; this.film2.opacity = this.size;
    this.fall(dt); return done;
  }
  private land(j: 'pour' | 'rub') { this.spilled = 1; this.left = j === 'pour' ? USES : Math.max(0, this.left - 1); }
  private puff(x: number, y: number, z: number, spread: number, up: number) { const i = this.next++ % GRAINS, p = this.dust.geometry.attributes.position as THREE.BufferAttribute; p.setXYZ(i, x + (this.r() - 0.5) * 0.006, y, z + (this.r() - 0.5) * 0.006); this.vel[i * 3] = (this.r() - 0.5) * spread; this.vel[i * 3 + 1] = up * (0.5 + this.r()); this.vel[i * 3 + 2] = (this.r() - 0.5) * spread; this.life[i] = 0.7; }
  private fall(dt: number) {
    const p = this.dust.geometry.attributes.position as THREE.BufferAttribute; let any = false;
    for (let i = 0; i < GRAINS; i++) { if (this.life[i]! <= 0) continue; any = true; this.life[i]! -= dt; this.vel[i * 3 + 1]! -= 0.7 * dt; const y = Math.max(FLOOR + 0.001, p.getY(i) + this.vel[i * 3 + 1]! * dt), on = y <= FLOOR + 0.0011; p.setXYZ(i, p.getX(i) + (on ? 0 : this.vel[i * 3]! * dt), this.life[i]! <= 0 ? -9 : y, p.getZ(i) + (on ? 0 : this.vel[i * 3 + 2]! * dt)); }
    this.dust.visible = any; if (any) p.needsUpdate = true;
  }
  dispose() { this.keep.forEach((x) => x.dispose()); this.coatGeo?.dispose(); this.coatMat?.dispose(); }
}
