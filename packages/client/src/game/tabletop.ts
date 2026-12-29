/**
 * The interface as things on the table: the player's tray with the score and his remaining discs, brass buttons, and on the start screen a rack of discs.
 * Everything is a real object in the room's own light. Buttons stay HTML: each lies, invisible, over the object it belongs to, so keys and screen readers work.
 * Positions are in the seat frame (the player at +z), metres.
 */
import * as THREE from 'three';
import { BOARD, DISC, type Seat } from './core.ts';
import { HEAP, Powder } from './powder.ts';
import type { View } from './view.ts';

export type SpotId = 'menu' | 'react' | 'pet' | 'powder' | 'heap' | 'quick' | 'online' | 'boards' | 'pieces' | 'places' | 'howto' | 'settings';
export interface TableText { them: string; theirs: number; mine: number; round: string; twenties: [number, number]; turn: 'me' | 'them' | null; clock: number | null; hurry: boolean }
/** What the interface may do with the table. */
export interface TabletopApi {
  spots: Partial<Record<SpotId, HTMLElement>>;
  write(t: TableText | null): void;
  power(p: number | null): void;
  rack(on: boolean): void;
}

const TABLE = -0.052, TW = 0.185, TD = 0.086, TH = 0.0125, FLOOR = 0.005, STEP = 0.0187, TILT = (k: number) => Math.asin(Math.min(0.65, DISC.h / (STEP * k)));
const GOLD = 0xd0a050, DIR = `${import.meta.env.BASE_URL}textures/`;
const HOME: Array<[SpotId, string[], boolean]> = [['quick', ['Play'], false], ['online', ['Play', 'online'], true]];
/** The small wooden tiles beside or below the rack: [x, z] on a wide and on a tall screen. */
const TILES: Array<[SpotId, string, [number, number], [number, number]]> = [['boards', 'Boards', [-0.262, 0.404], [-0.108, 0.518]], ['pieces', 'Pieces', [-0.262, 0.443], [0, 0.518]], ['places', 'Locations', [-0.262, 0.482], [0.108, 0.518]], ['howto', 'How to play', [0.262, 0.43], [-0.108, 0.551]], ['settings', 'Settings', [0.262, 0.47], [0, 0.551]]];
const HOMELY = new Set<SpotId>(['quick', 'online', 'boards', 'pieces', 'places', 'howto', 'settings']);
const DR = 0.056, DT = 0.017;
type Ctx = CanvasRenderingContext2D;

/** Where the player's tray lies on a screen of this shape, seat frame, and how large it is: clear of the board's rim, and on his own turn whole inside the picture (test/tray.test.ts). On long low screens there is room for a larger one. */
const PLACES: Array<[number, number, number, number]> = [[0.82, -0.136, 0.444, 0.87], [1.2, -0.224, 0.424, 0.87], [1.333, -0.248, 0.416, 0.9], [1.4999, -0.292, 0.4, 0.95], [1.5, -0.278, 0.396, 0.87], [1.6, -0.296, 0.392, 0.92], [1.7, -0.312, 0.39, 1], [1.778, -0.336, 0.378, 1], [2, -0.372, 0.368, 1.2], [2.16, -0.42, 0.34, 1.3], [2.4, -0.48, 0.34, 1.3]];
export function trayPlace(a: number): { x: number; z: number; k: number } {
  if (a < 0.8) { const u = trayUp(a); return { x: -0.063 + 0.027 * u, z: 0.489 - 0.031 * u, k: 1 }; }
  const n = PLACES.length, i = Math.max(1, PLACES.findIndex((p) => p[0] >= a)), j = a >= PLACES[n - 1]![0] ? n - 1 : i, p = PLACES[j - 1]!, q = PLACES[j]!, u = Math.min(1, Math.max(0, (a - p[0]) / (q[0] - p[0]))), mix = (c: 1 | 2 | 3) => p[c] + (q[c] - p[c]) * u; return { x: mix(1), z: mix(2), k: mix(3) };
}
/** 0..1: an upright phone whose browser keeps its bars has less height, so everything before the board moves up to the rim. */
const trayUp = (a: number) => Math.min(1, Math.max(0, (a - 0.5) / 0.087));
/** Outer size of the tray, metres, at size 1. */
export const TRAY = { w: TW, d: TD, h: TH, y: TABLE };

function sheet(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { c, g, t, w, h };
}
type Sheet = ReturnType<typeof sheet>;
function noise(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
/** Largest type of this face, up to size, that keeps the words inside width. */
function fit(g: Ctx, text: string, face: string, size: number, width: number) { g.font = face.replace('$', String(size)); const w = g.measureText(text).width; if (w > width) g.font = face.replace('$', String(Math.floor((size * width) / w))); }
const SERIF = '400 $px "Young Serif", Georgia, serif', HAND = '700 $px Cabin, sans-serif';

/** Centred words; figures come from the sans face, because the serif's old-style nought reads as the letter o. */
function engrave(g: Ctx, text: string, size: number, width: number, x: number, y: number, bold = 0) {
  const parts = text.split(/(\d+)/).filter(Boolean), face = (p: string, z: number) => (/\d/.test(p) ? HAND : SERIF).replace('$', String(z)), long = (z: number) => parts.reduce((n, p) => { g.font = face(p, z); return n + g.measureText(p).width; }, 0);
  let w = long(size); if (w > width) { size = Math.floor((size * width) / w); w = long(size); } g.textAlign = 'left'; let at = x - w / 2; for (const p of parts) { g.font = face(p, size); g.fillText(p, at, y); if (bold) { g.lineWidth = bold; g.strokeText(p, at, y); } at += g.measureText(p).width; } g.textAlign = 'center';
}
/** Brushed brass with letters cut into it. */
function brass(s: Sheet, letters: (g: Ctx) => void) {
  const { g, w, h } = s, r = noise(7), k = g.createLinearGradient(0, 0, w, h); k.addColorStop(0, '#e9c98a'); k.addColorStop(0.45, '#c99a4e'); k.addColorStop(0.7, '#ddb56c'); k.addColorStop(1, '#a97c38'); g.globalCompositeOperation = 'source-over'; g.fillStyle = k; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,240,200,.07)' : 'rgba(60,35,5,.07)'; g.fillRect(0, r() * h, w, 1 + r()); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(0, h * 0.022); g.fillStyle = g.strokeStyle = 'rgba(255,238,190,.75)'; letters(g); g.restore(); g.fillStyle = g.strokeStyle = '#1d1004'; letters(g); s.t.needsUpdate = true;
}

export class Tabletop implements TabletopApi {
  readonly root = new THREE.Group(); private near = new THREE.Group(); private far = new THREE.Group(); private start = new THREE.Group(); private tray = new THREE.Group();
  spots: Partial<Record<SpotId, HTMLElement>> = {};
  /** Called when the tray has moved, so the discs in it can follow. */
  moved: () => void = () => {};
  private score = sheet(512, 176); private turn = sheet(384, 176); private keep: Array<{ dispose(): void }> = [];
  private turnMat!: THREE.MeshStandardMaterial; private at = new Map<SpotId, { o: THREE.Object3D; r: number; hx: number; hz: number; y0: number; press: number }>();
  private text: TableText | null = null; private pw: number | null = null; private pwShown = -1;
  private rackOn = false; private rackZ = 0; private rackU = 1; private trayU = 1; private glow = 0; private key = ''; private seen = ''; private wood = new Map<string, HTMLImageElement>(); private woodT: THREE.Texture;
  private rings = new Map<SpotId, THREE.MeshStandardMaterial>(); private faces: Array<() => void> = [];
  readonly powder: Powder;
  /** Buttons that lead nowhere just now. */
  readonly off = new Set<SpotId>();
  still = false; seat: Seat = 0; private lefty = false;

  constructor() {
    this.root.name = 'tabletop'; this.root.add(this.near, this.far, this.start); this.near.add(this.tray);
    this.woodT = new THREE.TextureLoader().load(`${DIR}walnut.webp`); this.woodT.colorSpace = THREE.SRGBColorSpace; this.woodT.wrapS = this.woodT.wrapT = THREE.RepeatWrapping; this.woodT.anisotropy = 8; this.keep.push(this.woodT, this.score.t, this.turn.t);
    this.powder = new Powder(this.woodMat(0xb98a68), this.mat({ color: GOLD, metalness: 1, roughness: 0.3 })); this.near.add(this.powder.dish); this.root.add(this.powder.heap, this.powder.dust); this.shade(this.powder.dish, 0.062, 0.062, true); this.powder.heap.position.set(HEAP.x, HEAP.y, HEAP.z);
    this.at.set('powder', { o: this.powder.dish, r: 0.031, hx: 0.031, hz: 0.031, y0: TABLE, press: 0 }); this.at.set('heap', { o: this.powder.heap, r: 0.026, hx: 0.026, hz: 0.026, y0: HEAP.y, press: 0 }); this.rings.set('powder', this.powder.dishMat); this.rings.set('heap', this.powder.heapMat);
    this.buildTray(); this.buildButtons(); this.buildRack(); this.paint();
    const again = () => { this.seen = ''; this.paint(); this.faces.forEach((f) => f()); };
    void Promise.all([document.fonts?.load('400 40px "Young Serif"'), document.fonts?.load('700 40px Cabin')]).then(again, again);
    for (const n of ['maple-surface', 'walnut-surface']) { const i = new Image(); i.onload = () => { this.wood.set(n, i); this.faces.forEach((f) => f()); }; i.src = `${DIR}board/${n}.lo.webp`; }
  }

  private mat(p: THREE.MeshStandardMaterialParameters) { const m = new THREE.MeshStandardMaterial(p); this.keep.push(m); return m; }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, x = 0, y = 0, z = 0) { this.keep.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; }
  /** A soft dark patch: things have to sit on the table, whatever lamps the room has. */
  private shade(to: THREE.Object3D, w: number, d: number, round = false, dark = 0.62) {
    const s = sheet(128, 128), g = s.g; g.fillStyle = '#000'; g.filter = 'blur(10px)'; if (round) { g.beginPath(); g.arc(64, 64, 40, 0, 7); g.fill(); } else g.fillRect(22, 22, 84, 84); g.filter = 'none';
    const m = new THREE.MeshBasicMaterial({ map: s.t, transparent: true, opacity: dark, depthWrite: false, toneMapped: false }); this.keep.push(m, s.t); s.t.needsUpdate = true;
    const o = this.mesh(new THREE.PlaneGeometry(w * 1.5, d * 1.5).rotateX(-Math.PI / 2), m, to, 0, 0.0008, 0.003); o.castShadow = o.receiveShadow = false; o.renderOrder = 1; return o;
  }
  /** A block with softened edges, lying flat: x wide, y up from 0, z deep. */
  private block(w: number, h: number, d: number, r = 0.004, e = 0.0012, holes: THREE.Path[] = []) {
    const s = new THREE.Shape(), x = w / 2 - e, z = d / 2 - e; s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.quadraticCurveTo(x, -z, x, -z + r); s.lineTo(x, z - r); s.quadraticCurveTo(x, z, x - r, z); s.lineTo(-x + r, z); s.quadraticCurveTo(-x, z, -x, z - r); s.lineTo(-x, -z + r); s.quadraticCurveTo(-x, -z, -x + r, -z); s.holes.push(...holes);
    return new THREE.ExtrudeGeometry(s, { depth: h - 2 * e, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelSegments: 3, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(0, e, 0);
  }
  private plate(s: Sheet, w: number, d: number, extra: THREE.MeshStandardMaterialParameters = {}) {
    const g = new THREE.Group(), edge = this.mat({ color: GOLD, metalness: 1, roughness: 0.34 }), face = this.mat({ map: s.t, metalness: 0.72, roughness: 0.4, ...extra });
    this.mesh(this.block(w, 0.0022, d, 0.0035, 0.0006), edge, g); const f = this.mesh(new THREE.PlaneGeometry(w - 0.003, d - 0.003).rotateX(-Math.PI / 2), face, g, 0, 0.0029, 0); f.castShadow = false; return { g, face };
  }
  private woodMat(color = 0xffffff, scale = 4) { const t = this.woodT.clone(); t.repeat.set(scale, scale); t.rotation = Math.PI / 2; this.keep.push(t); return this.mat({ map: t, color, roughness: 0.44 }); }

  // --- the player's tray ---------------------------------------------------------------------------------------------------
  private buildTray() {
    const t = this.tray, wood = this.woodMat(0xffe2c8), gz = TD / 2 - 0.0275, half = (STEP * 7) / 2 + DISC.r + 0.004, r = DISC.r + 0.003;
    const hole = new THREE.Path(), y = -gz; hole.moveTo(-half + r, y - r); hole.lineTo(half - r, y - r); hole.absarc(half - r, y, r, -Math.PI / 2, Math.PI / 2, false); hole.lineTo(-half + r, y + r); hole.absarc(-half + r, y, r, Math.PI / 2, Math.PI * 1.5, false);
    this.mesh(this.block(TW, TH, TD, 0.007, 0.0016, [hole]), wood, t); this.mesh(new THREE.BoxGeometry(TW - 0.006, FLOOR, TD - 0.006).translate(0, FLOOR / 2, 0), this.woodMat(0x8d7464), t); this.shade(t, TW, TD);
    const a = this.plate(this.score, 0.1, 0.032), b = this.plate(this.turn, 0.0735, 0.032, { emissive: 0xffc168, emissiveIntensity: 0, emissiveMap: this.turn.t }); this.turnMat = b.face;
    a.g.position.set(-TW / 2 + 0.0042 + 0.05, TH, -TD / 2 + 0.0185); b.g.position.set(TW / 2 - 0.0042 - 0.03675, TH, -TD / 2 + 0.0185); t.add(a.g, b.g);
  }
  /** Where disc i of those left lies in the tray, seat frame, and how it leans on its neighbour. */
  slot(i: number, out: THREE.Vector3): number {
    const a = this.tray.rotation.y, k = this.tray.scale.x, tilt = TILT(k), x = (-(STEP * 7) / 2 + i * STEP) * k, z = (TD / 2 - 0.0275) * k, p = this.tray.position; out.set(p.x + x * Math.cos(a) + z * Math.sin(a), this.trayFloor + DISC.h * 0.5 + Math.sin(tilt) * DISC.r * 0.98 + 0.0004, p.z - x * Math.sin(a) + z * Math.cos(a)); return tilt;
  }
  /** Height of the tray's floor. The tray may be larger or smaller, the discs in it never are. */
  get trayFloor() { return TABLE + FLOOR * this.tray.scale.x; }
  get trayTurn() { return this.tray.rotation.y; }
  /** Slid out of sight while the start screen is up. */
  get trayAway() { return this.trayU > 0.6; }
  get traySlide() { return this.slide(this.trayU); }
  private slide(u: number) { return u * u * 0.42; }

  // --- brass buttons -------------------------------------------------------------------------------------------------------
  private coin(id: SpotId, to: THREE.Object3D, r: number, draw: (g: Ctx) => void) {
    const o = new THREE.Group(), s = sheet(320, 320), rim = this.mat({ color: GOLD, metalness: 1, roughness: 0.3 }), face = this.mat({ map: s.t, metalness: 0.72, roughness: 0.38, emissive: 0xffc168, emissiveIntensity: 0, emissiveMap: s.t }), H = 0.0095; this.keep.push(s.t); to.add(o);
    this.mesh(new THREE.LatheGeometry([[0, 0], [r * 0.97, 0], [r, 0.0018], [r, H - 0.0016], [r * 0.975, H], [r * 0.9, H], [r * 0.87, H - 0.0014], [0, H - 0.0014]].map(([x, y]) => new THREE.Vector2(x, y)), 64), rim, o);
    const f = this.mesh(new THREE.CircleGeometry(r * 0.88, 56).rotateX(-Math.PI / 2), face, o, 0, H - 0.0006, 0); f.castShadow = false; this.shade(o, r * 2.2, r * 2.2, true); this.rings.set(id, face);
    const paint = () => brass(s, draw); this.faces.push(paint); paint(); this.at.set(id, { o, r, hx: r, hz: r, y0: TABLE, press: 0 });
  }
  private buildButtons() {
    this.coin('pet', this.far, 0.036, (g) => { g.beginPath(); g.ellipse(160, 200, 56, 46, 0, 0, 7); g.fill(); for (const [x, y, a] of [[84, 146, -0.5], [130, 100, -0.15], [190, 100, 0.15], [236, 146, 0.5]] as const) { g.beginPath(); g.ellipse(x, y, 22, 31, a, 0, 7); g.fill(); } });
    this.coin('menu', this.far, 0.036, (g) => { g.lineWidth = 20; g.lineCap = 'round'; for (const y of [108, 160, 212]) { g.beginPath(); g.moveTo(96, y); g.lineTo(224, y); g.stroke(); } });
    this.coin('react', this.near, 0.031, (g) => { g.lineWidth = 13; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.arc(160, 146, 84, Math.PI * 0.62, Math.PI * 2.47); g.lineTo(96, 262); g.closePath(); g.stroke(); for (const x of [132, 190]) { g.beginPath(); g.arc(x, 128, 11, 0, 7); g.fill(); } g.beginPath(); g.arc(161, 146, 42, 0.35, Math.PI - 0.35); g.stroke(); });
  }

  // --- the start screen's rack ---------------------------------------------------------------------------------------------
  private buildRack() {
    const g = this.start, wood = this.woodMat(0xffd9b8), gap = 0.117, L = gap * HOME.length + 0.026, rack = new THREE.Group(); g.add(rack); rack.position.set(0, TABLE, 0.466);
    const lip = new THREE.Shape(), hh = 0.034; lip.moveTo(-L / 2, 0); lip.lineTo(L / 2, 0); lip.lineTo(L / 2, hh); for (let i = HOME.length - 1; i >= 0; i--) { const x = (i - (HOME.length - 1) / 2) * gap; lip.lineTo(x + 0.041, hh); lip.quadraticCurveTo(x + 0.03, 0.013, x, 0.013); lip.quadraticCurveTo(x - 0.03, 0.013, x - 0.041, hh); } lip.lineTo(-L / 2, hh); lip.closePath();
    this.mesh(new THREE.ExtrudeGeometry(lip, { depth: 0.008, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, 0.018), wood, rack);
    this.mesh(this.block(L, 0.008, 0.07, 0.003), wood, rack, 0, 0, -0.012); this.mesh(this.block(L, 0.03, 0.009, 0.002), wood, rack, 0, 0, -0.045); for (const s of [-1, 1]) this.mesh(this.block(0.011, 0.04, 0.073, 0.003), wood, rack, s * (L / 2 - 0.002), 0, -0.011); this.shade(rack, L * 0.96, 0.085);
    HOME.forEach(([id, words, dark], i) => {
      const o = new THREE.Group(), lay = new THREE.Group(); o.add(lay); rack.add(o); o.position.set((i - (HOME.length - 1) / 2) * gap, 0.008, 0.012); lay.rotation.x = 0.56; // leaning back on the far wall
      const s = sheet(512, 512), side = this.mat({ color: dark ? 0x7a4c2c : 0xd9ab6c, roughness: 0.5 }), face = this.mat({ map: s.t, roughness: 0.42, emissive: 0xffd49a, emissiveIntensity: 0, emissiveMap: s.t }); this.keep.push(s.t);
      const P = [[0, 0], [DR - 0.003, 0], [DR, 0.003], [DR, DT - 0.003], [DR - 0.003, DT], [0, DT]].map(([x, y]) => new THREE.Vector2(x, y)), c = this.mesh(new THREE.LatheGeometry(P, 64), side, lay, 0, 0, -DR); const f = this.mesh(new THREE.CircleGeometry(DR - 0.0028, 64).rotateX(-Math.PI / 2), face, c, 0, DT + 0.0007, 0); f.castShadow = false;
      const paint = () => this.token(s, words, dark, i); this.faces.push(paint); paint(); this.rings.set(id, face); this.at.set(id, { o: c, r: DR, hx: DR, hz: DR, y0: 0, press: 0 });
    });
    TILES.forEach(([id, words], i) => {
      const o = new THREE.Group(), w = 0.112, d = 0.034, s = sheet(560, 170), side = this.mat({ color: i < 3 ? 0x7a4c2c : 0xcf9f62, roughness: 0.5 }), face = this.mat({ map: s.t, roughness: 0.95, envMapIntensity: 0.45, emissive: 0xffd49a, emissiveIntensity: 0, emissiveMap: s.t }); this.keep.push(s.t); g.add(o); o.position.y = TABLE; o.rotation.y = [0.02, -0.015, 0.012, 0.03, -0.025][i]!;
      this.mesh(this.block(w, 0.009, d, 0.004), side, o); const f = this.mesh(new THREE.PlaneGeometry(w - 0.004, d - 0.004).rotateX(-Math.PI / 2), face, o, 0, 0.0099, 0); f.castShadow = false; this.shade(o, w, d);
      const paint = () => this.grain(s, i < 3, i + 5, (q) => { fit(q, words, SERIF, i < 3 ? 86 : 74, 480); q.fillText(words, 280, 88); }); this.faces.push(paint); paint(); this.rings.set(id, face); this.at.set(id, { o, r: w / 2, hx: w / 2, hz: d / 2, y0: TABLE, press: 0 });
    });
  }
  private grain(s: Sheet, dark: boolean, seed: number, letters: (g: Ctx) => void) {
    const { g, w, h } = s, i = this.wood.get(dark ? 'walnut-surface' : 'maple-surface'), r = noise(seed * 977 + 3); g.fillStyle = dark ? '#7a4c2c' : '#e2b677'; g.fillRect(0, 0, w, h);
    if (i) { const q = Math.min(i.width, i.height) * 0.42; g.drawImage(i, r() * (i.width - q), r() * (i.height - (q * h) / w), q, (q * h) / w, 0, 0, w, h); if (dark) { g.fillStyle = 'rgba(190,105,50,.26)'; g.fillRect(0, 0, w, h); } }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(0, 2.5); g.fillStyle = dark ? 'rgba(20,8,0,.6)' : 'rgba(255,240,210,.6)'; letters(g); g.restore(); g.fillStyle = dark ? '#ffe9c4' : '#2b1808'; letters(g); s.t.needsUpdate = true;
  }
  private token(s: Sheet, words: string[], dark: boolean, i: number) {
    this.grain(s, dark, i + 1, (g) => { const size = words.length > 2 ? 100 : 118, gap = size * 0.98; words.forEach((t, n) => { fit(g, t, SERIF, size, 405); g.fillText(t, 256, 256 + (n - (words.length - 1) / 2) * gap); }); });
    const g = s.g; for (const [r, w, c] of [[236, 9, dark ? 'rgba(25,10,2,.55)' : 'rgba(95,52,18,.55)'], [241, 3, 'rgba(255,235,200,.35)']] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); } s.t.needsUpdate = true;
  }

  // --- words ---------------------------------------------------------------------------------------------------------------
  write(t: TableText | null) { this.text = t; this.paint(); }
  power(p: number | null) { this.pw = p; const q = p === null ? -1 : Math.round(p * 50); if (q !== this.pwShown) { this.pwShown = q; this.paintTurn(); } }
  rack(on: boolean) { this.rackOn = on; }
  private paint() {
    const k = JSON.stringify(this.text); if (k === this.seen) return; this.seen = k; const x = this.text;
    brass(this.score, (g) => { engrave(g, `YOU ${x?.mine ?? 0}  ·  ${(x?.them ?? 'Walt').toUpperCase()} ${x?.theirs ?? 0}`, 88, 488, 256, 62, 3); engrave(g, (x?.round ?? '').toUpperCase(), 54, 470, 256, 134, 2); }); this.paintTurn();
  }
  private paintTurn() {
    const x = this.text, p = this.pw; if (!this.turnMat) return;
    brass(this.turn, (g) => {
      if (p !== null) { g.lineWidth = 6; g.strokeRect(24, 108, 336, 42); g.fillRect(24, 108, 336 * p, 42); engrave(g, `POWER ${Math.round(p * 100)}`, 74, 352, 192, 58, 3); return; }
      const t = !x || !x.turn ? 'ROUND OVER' : x.turn === 'me' ? (x.clock !== null && x.clock <= 20 ? `YOUR TURN ${x.clock}` : 'YOUR TURN') : `${x.them.toUpperCase()}’S TURN`; engrave(g, t, 86, 366, 192, 91, 3);
    });
  }

  // --- where things lie ----------------------------------------------------------------------------------------------------
  private layout(w: number, h: number) {
    const a = w / h, k = `${a.toFixed(3)}${this.lefty}`; if (k === this.key) return; this.key = k; const tall = a < 0.8, m = this.lefty && tall ? -1 : 1 /* beside the board the right side belongs to the tray for sunk discs */, wide = a >= 1.5, y = TABLE;
    const put = (o: THREE.Object3D, x: number, z: number, r = 0) => { o.position.set(x * m, y, z); o.rotation.y = r * m; };
    const coin = (id: SpotId, x: number, z: number) => { this.at.get(id)!.o.position.set(x, y, z); }, tile = (id: SpotId, x: number, z: number) => { this.at.get(id)!.o.position.set(x, y, z); };
    // Tall: between the rim and the table's near edge. Wide: beside the board, the slate and the buttons halfway along so they show on both players' turns.
    const tp = trayPlace(a), up = trayUp(a); this.tray.scale.setScalar(tp.k); put(this.tray, tp.x, tp.z);
    if (tall) { put(this.at.get('react')!.o, 0.056, 0.491); coin('menu', -0.345, -0.462); coin('pet', 0.345, -0.462); put(this.powder.dish, -0.158 - 0.008 * up, 0.411 - 0.007 * up); }
    else if (wide) { coin('menu', -0.525, -0.2); coin('pet', 0.52, -0.15); coin('react', -0.52, -0.105); this.powder.dish.position.set(this.lefty ? -0.462 : 0.462, y, 0.1); }
    else { coin('menu', -0.4, -0.47); coin('pet', 0.4, -0.47); coin('react', -0.315, -0.475); this.powder.dish.position.set(this.lefty ? -0.44 : 0.44, y, 0.16); }
    this.powder.dish.scale.setScalar(tall ? 0.85 : 1);
    // The rack is larger on a wide screen, where the picture shows more of the room, and the two small tiles lie beside it.
    this.homeTall = tall; this.petSeat.copy(this.at.get('pet')!.o.position); const k2 = tall ? 0.92 : 1.22; this.start.scale.setScalar(k2); this.start.position.y = TABLE * (1 - k2); this.rackZ = 0.468 * (1 - k2);
    if (tall) this.rackZ -= 0.004; /* clear of the rim behind it and of the tiles before it */ for (const [id, , w2, t2] of TILES) { tile(id, ...(tall ? t2 : w2)); this.at.get(id)!.o.scale.setScalar(tall ? 0.87 : 1); } this.moved();
  }

  private homeTall = false; private petSeat = new THREE.Vector3();
  private a = new THREE.Vector3(); private b = new THREE.Vector3();
  update(dt: number, view: View, w: number, h: number, lefty: boolean) {
    if (lefty !== this.lefty) this.lefty = lefty; this.layout(w, h); this.root.rotation.y = this.seat === 0 ? 0 : Math.PI;
    const go = (v: number, to: number, s: number) => (this.still ? to : v + Math.sign(to - v) * Math.min(Math.abs(to - v), dt / s)), home = view.kind === 'home', was = this.trayU;
    this.rackU = go(this.rackU, home && this.rackOn ? 0 : 1, 0.4); this.trayU = go(this.trayU, home ? 1 : 0, 0.7);
    this.start.position.z = this.rackZ + this.slide(this.rackU); this.start.visible = this.rackU < 1; this.near.position.z = this.slide(this.trayU); this.near.visible = this.trayU < 1; if (was !== this.trayU) this.moved();
    for (const id of ['menu', 'react'] as const) this.at.get(id)!.o.visible = false; // these are buttons on the glass now, top right
    { const mb = this.at.get('pet')!.o, atHome = this.trayU > 0.5, t = this.homeTall; if (this.petSeat.x === 0) this.petSeat.copy(mb.position); if (atHome) mb.position.set(t ? 0.108 : 0.46, this.petSeat.y, t ? 0.533 : 0.488); else mb.position.copy(this.petSeat); mb.visible = atHome && this.rackU < 0.6; mb.scale.setScalar(Math.max(0.001, (this.trayU * 2 - 1) * (t ? 0.46 : 1))); } // the paw is on the start screen too, beside the small tiles
    const turn = this.text?.turn === 'me' ? (this.text.hurry && !this.still ? 0.42 + 0.34 * Math.sin(performance.now() / 130) : 0.26) : 0; this.glow += (turn - this.glow) * (1 - Math.exp(-dt * 7)); this.turnMat.emissiveIntensity = this.glow;
    // the buttons over their things
    for (const [id, p] of this.at) {
      const e = this.spots[id]; if (!e) continue; const start = HOMELY.has(id), on = this.off.has(id) ? false : start ? home && this.rackOn && this.rackU < 0.6 && view.pet < 0.3 : (view.kind === 'match' ? this.trayU < 0.05 : id === 'pet' && home && this.trayU > 0.95 && this.rackOn && this.rackU < 0.6) && view.pet < 0.3; if (e.hidden === on) e.hidden = !on; if (!on) continue;
      const hot = e.matches(':hover, :focus-visible'), down = e.matches(':active'); p.press += ((down ? -0.5 : hot ? 1 : 0) - p.press) * (this.still ? 1 : 1 - Math.exp(-dt * 18)); const ring = this.rings.get(id)!; ring.emissiveIntensity = Math.max(0, p.press) * (start ? 0.3 : 0.35) + (id === 'quick' ? 0.07 : 0); p.o.position.y = p.y0 + p.press * (id === 'heap' ? 0 : 0.0045);
      p.o.updateWorldMatrix(true, false); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const steps = p.hx === p.hz ? 12 : 4;
      for (let i = 0; i < steps; i++) { const t = steps === 4 ? 0 : (i / steps) * Math.PI * 2; this.a.set(steps === 4 ? (i & 1 ? p.hx : -p.hx) : Math.cos(t) * p.r, 0.01, steps === 4 ? (i & 2 ? p.hz : -p.hz) : Math.sin(t) * p.r).applyMatrix4(p.o.matrixWorld); const q = view.project(this.a.x, this.a.y, this.a.z); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      if (!start && (x1 < 0 || y1 < 0 || x0 > w || y0 > h)) { e.hidden = true; continue; } // out of the picture: no button at its edge that nobody can see
      const W = Math.max(46, x1 - x0), H = Math.max(46, y1 - y0), cx = Math.min(w - W / 2 - 2, Math.max(W / 2 + 2, (x0 + x1) / 2)), cy = Math.min(h - H / 2 - 2, Math.max(H / 2 + 2, (y0 + y1) / 2)), css = `${(cx - W / 2).toFixed(1)}px,${(cy - H / 2).toFixed(1)}px,${W.toFixed(1)},${H.toFixed(1)}`;
      if (e.dataset.at !== css) { e.dataset.at = css; e.style.transform = `translate(${(cx - W / 2).toFixed(1)}px,${(cy - H / 2).toFixed(1)}px)`; e.style.width = `${W.toFixed(1)}px`; e.style.height = `${H.toFixed(1)}px`; }
    }
  }
  dispose() { this.root.removeFromParent(); this.keep.forEach((k) => k.dispose()); this.powder.dispose(); }
}
void BOARD;
