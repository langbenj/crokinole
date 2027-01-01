/**
 * The interface as things on the table: the player's tray with the score and his remaining discs, brass buttons, and on the start screen a rack of discs.
 * Everything is a real object in the room's own light. Buttons stay HTML: each lies, invisible, over the object it belongs to, so keys and screen readers work.
 * Positions are in the seat frame (the player at +z), metres.
 */
import { fresh } from '../files.ts';
import * as THREE from 'three';
import { DISC, type Seat } from './core.ts';
import { Lean } from './lean.ts';
import { Peer } from './peer.ts';
import { HEAP, Powder } from './powder.ts';
import { EDGE, View } from './view.ts';

export type SpotId = 'menu' | 'react' | 'pet' | 'powder' | 'heap' | 'quick' | 'online' | 'boards' | 'pieces' | 'places' | 'howto' | 'settings';
export interface TableText { them: string; theirs: number; mine: number; round: string; twenties: [number, number]; turn: 'me' | 'them' | null; clock: number | null; hurry: boolean }
/** What the interface may do with the table. */
export interface TabletopApi {
  spots: Partial<Record<SpotId, HTMLElement>>;
  write(t: TableText | null): void;
  rack(on: boolean): void;
}

const TABLE = -0.052, TW = 0.176, TD = 0.0405, TH = 0.0125, FLOOR = 0.005, STEP = 0.0187, TILT = Math.asin(Math.min(0.65, DISC.h / STEP));
const GOLD = 0xd0a050, DIR = `${import.meta.env.BASE_URL}textures/`;
const HOME: Array<[SpotId, string[], boolean]> = [['quick', ['Play'], false], ['online', ['Play', 'online'], true]];
/** The small wooden tiles beside or below the rack: [x, z] on a wide and on a tall screen. */
const TILES: Array<[SpotId, string, [number, number], [number, number]]> = [['boards', 'Boards', [-0.262, 0.369], [-0.108, 0.518]], ['pieces', 'Pieces', [-0.262, 0.407], [0, 0.518]], ['places', 'Locations', [-0.262, 0.445], [0.108, 0.518]], ['howto', 'How to play', [0.262, 0.43], [-0.108, 0.551]], ['settings', 'Settings', [0.262, 0.47], [0, 0.551]]];
export interface Rect { x: number; y: number; w: number; h: number }
/**
 * The start screen for a finger: where each thing has to be on the screen, CSS pixels, x its middle and y its foot. Nothing smaller than a fingertip and always clear room between two of them,
 * whatever the screen; what that is on the table follows from it (Tabletop.fingers). rack: w is one of its two discs. foot: how far down the table reaches.
 */
export function menu(w: number, h: number, e: Insets, foot = h): Record<'rack' | 'boards' | 'pieces' | 'places' | 'howto' | 'settings' | 'pet', Rect> {
  const gap = 12, side = 10 + Math.max(e.l, e.r), low = Math.min(foot, h - Math.max(8, e.b + 4)), T = Math.min(60, Math.max(48, h * 0.066)), big = Math.min(124, Math.max(88, Math.min(w, h) * 0.215)), at = (x: number, y: number, W = 0): Rect => ({ x, y, w: W, h: T });
  if (w < h * 1.15) { // held upright: three rows
    const W = Math.min(170, (w - 2 * side - 2 * gap) / 3), x = (i: number) => w / 2 + i * (W + gap), a = low - T - gap;
    return { rack: { x: w / 2, y: a - T - gap - 6, w: big, h: big }, boards: at(x(-1), a, W), pieces: at(x(0), a, W), places: at(x(1), a, W), howto: at(x(-1), low, W), settings: at(x(0), low, W), pet: at(x(1), low, T) };
  }
  // on its side: beside the rack, one above two, because the table is wider at its near edge
  const half = big * 1.08 + 20 + gap, W = Math.min(150, Math.max(104, w * 0.122), (w / 2 - half - gap - side) / 2), x = (i: number) => half + W / 2 + i * (W + gap), a = low - T - gap;
  return { rack: { x: w / 2, y: low, w: big, h: big }, boards: at(w / 2 - x(0), a, W), pieces: at(w / 2 - x(1), low, W), places: at(w / 2 - x(0), low, W), howto: at(w / 2 + x(0), a, W), settings: at(w / 2 + x(0), low, W), pet: at(w / 2 + x(1) - W / 2 + T / 2, low, T) };
}
const HOMELY = new Set<SpotId>(['quick', 'online', 'boards', 'pieces', 'places', 'howto', 'settings']);
/** Metres to a capital's height as the sign is built: near its real size, so the grain and the edges are too. */
const U = 0.0055;
/** The light the plates have of their own. */
const OWN = 0.3;
const DR = 0.056, DT = 0.017;
type Ctx = CanvasRenderingContext2D;

/** The tray with the player's own discs, metres, and the sign with the score. The sign is measured in the height of its capitals: that is what has to be read, so its size follows from it. */
export const TRAY = { w: TW, d: TD, h: TH, y: TABLE };
const LIP = 0.35, TILT_SIGN = 36 * Math.PI / 180, PLATE = 2.85, TURN_W = 9.6;
/** Its two forms, w along, d up the slope: the plates side by side for the strip below the board on an upright phone, one above the other for the corner between the board and the edge of the table. plates: middle along, middle up, width. */
export const SIGNS = {
  row: { w: 18.3, d: 3.1, plates: [[4.9, 1.55, 8.2], [-4.2, 1.55, TURN_W]] }, // whose turn it is outermost: the arm that shoots comes in from the other side and would lie over it
  block: { w: 9.9, d: 6.05, plates: [[0, 4.5, TURN_W], [0, 1.55, TURN_W]] },
} as const;
export type Form = keyof typeof SIGNS;
/** Middles of a plate's two lines, up from its own middle. */
const LINES = [0.68, -0.68] as const;
/** The tables of all the rooms reach this far from the middle of the board: nothing may hang over. */
export const REACH = 0.545;
/** x, z: middle of the near edge; k: metres to one capital's height. */
export interface Place { x: number; z: number; k: number }
/** form: of the sign. tx, tz, turn: middle of the tray for the discs. cap: the smaller line's capitals on this screen, CSS pixels. */
export interface Desk { form: Form; sign: Place; tx: number; tz: number; turn: number; cap: number; /** of a phone's own strips along the edges, how much is kept free */ part: number }
export interface Insets { l: number; r: number; b: number }
const cosT = Math.cos(TILT_SIGN), sinT = Math.sin(TILT_SIGN);
/** A point of the sign, seat frame: x along it from its middle, u up its slope from the near edge, in capitals. */
export const signPoint = (p: Place, x: number, u: number, up: number = LIP): [number, number, number] => [p.x + x * p.k, TABLE + (u * sinT + up * cosT) * p.k, p.z + (up * sinT - u * cosT) * p.k];
/** The picture from my own chair before the mouse has moved it, or from where I watch him play. */
export function eyes(w: number, h: number, mine: boolean): View {
  const v = new View(), lean = new Lean(), peer = new Peer(); v.reduced = true; v.resize(w, h); v.play = { mine, id: 1, running: false, spent: false, power: !mine, loading: false, remark: false }; peer.begin(); if (mine) { lean.set(peer.pose()); v.look = peer.look(); }
  for (let i = 0; i < 200; i++) { v.closeTo = mine ? 1 : 0; v.update(1 / 20, lean.update(1 / 20)); } return v;
}
/** Where the dish with the powder stands on an upright phone: at the rim, nearer to it where the browser keeps its bars. */
export function dish(a: number): { x: number; z: number } { const up = Math.min(1, Math.max(0, (a - 0.5) / 0.087)), wide = a > 0.65; return { x: -0.158 - 0.008 * up - (wide ? 0.006 : 0), z: 0.411 - 0.007 * up - (wide ? 0.005 : 0) }; }
/** How large the letters should be, CSS pixels: on my own turn, and while he plays, when the table is seen from further off. */
const GOOD = [15, 10] as const;
/**
 * The one place on the table where sign and tray lie for the whole match. They are things on a table: whatever the eyes do, they stay put (test/tray.test.ts).
 * So it has to serve both views, the one from my own chair and the one from which he is watched: the sign whole and readable in both, the tray whole on my turn, nothing in front of the board.
 * Tried from the largest letters down; of the places that will do, the best one to the left, for the arm that shoots comes in from the right.
 */
export function desk(w: number, h: number, inset: Insets = { l: 0, r: 0, b: 0 }): Desk {
  const see = [eyes(w, h, true), eyes(w, h, false)].map(({ cam }) => { cam.updateMatrixWorld(); return { m: cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse).elements, c: cam.position }; }), q = [0, 0] as [number, number];
  const at = (i: number, x: number, y: number, z: number) => { const m = see[i]!.m, W = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!; q[0] = ((m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / W + 1) / 2 * w; q[1] = (1 - (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / W) / 2 * h; return q; };
  type P3 = readonly [number, number, number];
  const inside = (i: number, ps: P3[], part: number, air: number) => ps.every((p) => { const [x, y] = at(i, ...p); return x > inset.l * part + air && x < w - inset.r * part - air && y > 0 && y < h - inset.b * part - air; });
  const clear = (i: number, ps: P3[]) => ps.every(([x, y, z]) => { const c = see[i]!.c; return EDGE.every(([r, H]) => { const t = (c.y - H) / (c.y - y); return Math.hypot(c.x + (x - c.x) * t, c.z + (z - c.z) * t) > r + 0.001; }); });
  const bowl = w / h < 0.8 ? dish(w / h) : null, off = (x0: number, x1: number, z0: number, z1: number) => !bowl || Math.hypot(bowl.x - Math.min(x1, Math.max(x0, bowl.x)), bowl.z - Math.min(z1, Math.max(z0, bowl.z))) > 0.029;
  let best: Desk | null = null, most = -1;
  // need: 2 = the sign in both views; 1 = in mine, and it may lean out of his; what a phone keeps for itself along the edges is given up last but one
  for (const [need, part, air] of [[2, 1, 6], [2, 0.5, 4], [2, 0, 3], [1, 1, 5], [1, 0, 3]] as const) {
    for (const form of w / h < 0.8 ? (['row', 'block'] as const) : (['block', 'row'] as const)) {
      const S = SIGNS[form], half = S.w / 2; let left = 5;
      for (let k = 0.019; k > 0.0035 && left; k *= 0.92) {
        let found = false; const wide = half * k;
        for (let z = REACH - LIP * sinT * k; z > 0.28; z -= 0.008) for (let x = wide - REACH; x <= Math.min(REACH - wide, 0.3); x += 0.014) {
          const p: Place = { x, z, k }, hull = [-half, half].flatMap((n) => [signPoint(p, n, 0, 0), signPoint(p, n, 0), signPoint(p, n, S.d)]); if (!inside(0, hull, part, air) || (need === 2 && !inside(1, hull, part, 3))) continue;
          const top = [-1, -0.5, 0, 0.5, 1].map((n) => signPoint(p, n * half, S.d)); if (!clear(0, top) || !clear(1, top)) continue;
          const cap = see.map((_, i) => Math.min(...S.plates.flatMap(([, u]) => LINES.flatMap((l) => [-half, half].map((n) => { const [a, b] = at(i, ...signPoint(p, n, u + l - 0.5)); const [c, d] = at(i, ...signPoint(p, n, u + l + 0.5)); return Math.hypot(a - c, b - d); }))))) as [number, number]; if (cap[0] > GOOD[0] * 1.35 + Math.min(w, h) * 0.008) continue;
          const back = z - S.d * cosT * k, front = z + LIP * sinT * k; if (!off(x - wide, x + wide, back, front)) continue;
          for (const turn of [0, 1]) { const [a, b] = turn ? [TD, TW] : [TW, TD]; for (const [tx, tz] of [[x - wide + a / 2, back - 0.006 - b / 2], [x - wide + a / 2, front + 0.006 + b / 2], [x + wide + 0.008 + a / 2, front - b / 2], [x + wide + 0.008 + a / 2, back + b / 2], [x - wide - 0.008 - a / 2, front - b / 2], [x - wide - 0.008 - a / 2, back + b / 2 - 0.03]] as const) {
            if (Math.abs(tx) + a / 2 > REACH || tz + b / 2 > REACH || !off(tx - a / 2, tx + a / 2, tz - b / 2, tz + b / 2)) continue; const box = [-1, 1].flatMap((n) => [-1, 1].flatMap((o) => [TABLE, TABLE + TH].map((y): P3 => [tx + n * a / 2, y, tz + o * b / 2]))); if (!inside(0, box, part, air)) continue;
            const lid = [-1, -0.5, 0, 0.5, 1].flatMap((n) => [-1, 0, 1].map((o): P3 => [tx + n * a / 2, TABLE + TH, tz + o * b / 2])); if (!clear(0, lid) || !clear(1, lid)) continue; found = true;
            // the sign stands up: how much of a tray behind it would it hide?
            const hidden = [0, 1].map((i) => { if (tz > z || Math.abs(tx - x) > wide + a / 2) return 0; const edge = at(i, ...signPoint(p, 0, S.d))[1], near = at(i, tx, TABLE + TH, tz + b / 2)[1], far = at(i, tx, TABLE + TH, tz - b / 2)[1]; return Math.min(1, Math.max(0, (near - edge) / Math.max(1, near - far))); });
            const his = (inside(1, box, 0, 0) ? 0.06 : 0) - Math.max(0, hidden[0]! - 0.1) * 0.9 - Math.max(0, hidden[1]! - 0.25) * 0.35, score = Math.min(1, cap[0] / GOOD[0]) + Math.min(1, cap[1] / GOOD[1]) * (need === 2 ? 1 : 0) - (need === 2 ? 0 : 0.6) + his - Math.max(0, x) * 0.5 - Math.max(0, tx + a / 2 - 0.1) * 0.4 - (turn ? 0.03 : 0); if (score > most) { most = score; best = { form, sign: p, tx, tz, turn: turn * Math.PI / 2, cap: cap[0], part }; }
          } }
        }
        if (found) left--; // a little smaller may leave the tray in the open
      }
    }
    if (best && most > (need === 2 ? 1.3 : 0)) break;
  }
  return best ?? { form: 'block', sign: { x: -0.3, z: 0.45, k: 0.006 }, tx: -0.4, tz: 0.35, turn: 0, cap: 0, part: 0 };
}

function sheet(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { c, g, t, w, h };
}
type Sheet = ReturnType<typeof sheet>;
function noise(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
/** Largest type of this face, up to size, that keeps the words inside width. */
function fit(g: Ctx, text: string, face: string, size: number, width: number) { g.font = face.replace('$', String(size)); const w = g.measureText(text).width; if (w > width) g.font = face.replace('$', String(Math.floor((size * width) / w))); }
const SERIF = '400 $px "Young Serif", Georgia, serif', HAND = '700 $px Cabin, sans-serif';

/** One line of the sign in capitals of this height, from the middle, the left or the right. A long name is cut, never made smaller than least. Gives back its width. */
function line(g: Ctx, text: string, cap: number, x: number, y: number, width: number, side: 'left' | 'center' | 'right' = 'center', least = 1): number {
  g.textBaseline = 'alphabetic'; const at = (n: number) => { g.font = HAND.replace('$', '100'); const H = g.measureText('H').actualBoundingBoxAscent || 70; g.font = HAND.replace('$', ((n * 100) / H).toFixed(2)); };
  at(cap); let w = g.measureText(text).width; if (w > width) { at(cap * Math.max(least, width / w)); w = g.measureText(text).width; } if (w > width) { let t = text; while (t.length > 1 && g.measureText(`${t.trim()}…`).width > width) t = t.slice(0, -1); text = `${t.trim()}…`; w = g.measureText(text).width; }
  g.textAlign = side; const y0 = y + g.measureText('H').actualBoundingBoxAscent / 2; g.fillText(text, x, y0); return w;
}
/** Brushed brass with letters cut into it. */
function brass(s: Sheet, letters: (g: Ctx) => void) {
  const { g, w, h } = s, r = noise(7), k = g.createLinearGradient(0, 0, w, h); k.addColorStop(0, '#e9c98a'); k.addColorStop(0.45, '#c99a4e'); k.addColorStop(0.7, '#ddb56c'); k.addColorStop(1, '#a97c38'); g.globalCompositeOperation = 'source-over'; g.fillStyle = k; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,240,200,.07)' : 'rgba(60,35,5,.07)'; g.fillRect(0, r() * h, w, 1 + r()); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(0, Math.max(1, h * 0.012)); g.fillStyle = g.strokeStyle = 'rgba(255,238,190,.75)'; letters(g); g.restore(); g.fillStyle = g.strokeStyle = '#1d1004'; letters(g); s.t.needsUpdate = true;
}

export class Tabletop implements TabletopApi {
  readonly root = new THREE.Group(); private near = new THREE.Group(); private far = new THREE.Group(); private start = new THREE.Group(); private tray = new THREE.Group(); /** The sign and the tray together. */ private kit = new THREE.Group(); private signs: Record<Form, THREE.Group> = { row: new THREE.Group(), block: new THREE.Group() }; private form: Form = 'block';
  spots: Partial<Record<SpotId, HTMLElement>> = {};
  /** Called when the tray has moved, so the discs in it can follow. */
  moved: () => void = () => {};
  private score = sheet(64, 32); private turn = sheet(64, 32); private keep: Array<{ dispose(): void }> = [];
  private turnMats: THREE.MeshStandardMaterial[] = []; private at = new Map<SpotId, { o: THREE.Object3D; r: number; hx: number; hz: number; y0: number; press: number; v: number }>();
  private text: TableText | null = null;
  private rackOn = false; private rackZ = 0; private rackU = 1; private trayU = 1; private glow = 0; private key = ''; private seen = ''; private wood = new Map<string, HTMLImageElement>(); private woodT: THREE.Texture;
  private rings = new Map<SpotId, THREE.MeshStandardMaterial>(); private faces: Array<() => void> = [];
  readonly powder: Powder;
  /** Buttons that lead nowhere just now. */
  readonly off = new Set<SpotId>();
  still = false; seat: Seat = 0; private lefty = false;

  constructor() {
    this.root.name = 'tabletop'; this.root.add(this.near, this.far, this.start); this.near.add(this.kit); this.kit.add(this.tray, this.signs.row, this.signs.block);
    this.woodT = new THREE.TextureLoader().load(`${DIR}walnut.webp`); this.woodT.colorSpace = THREE.SRGBColorSpace; this.woodT.wrapS = this.woodT.wrapT = THREE.RepeatWrapping; this.woodT.anisotropy = 8; this.keep.push(this.woodT, this.score.t, this.turn.t);
    this.powder = new Powder(this.woodMat(0xb98a68), this.mat({ color: GOLD, metalness: 1, roughness: 0.3 })); this.near.add(this.powder.dish); this.root.add(this.powder.heap, this.powder.dust); this.shade(this.powder.dish, 0.062, 0.062, true); this.powder.heap.position.set(HEAP.x, HEAP.y, HEAP.z);
    this.at.set('powder', { o: this.powder.dish, r: 0.031, hx: 0.031, hz: 0.031, y0: TABLE, press: 0, v: 0 }); this.at.set('heap', { o: this.powder.heap, r: 0.026, hx: 0.026, hz: 0.026, y0: HEAP.y, press: 0, v: 0 }); this.rings.set('powder', this.powder.dishMat); this.rings.set('heap', this.powder.heapMat);
    this.buildTray(); this.buildSign('row'); this.buildSign('block'); this.buildButtons(); this.buildRack(); this.paint();
    const again = () => { this.cap = 0; this.size(); this.faces.forEach((f) => f()); };
    void Promise.all([document.fonts?.load('400 40px "Young Serif"'), document.fonts?.load('700 40px Cabin')]).then(again, again);
    for (const n of ['maple-surface', 'walnut-surface']) { const i = new Image(); i.onload = () => { this.wood.set(n, i); this.faces.forEach((f) => f()); }; i.src = fresh(`${DIR}board/${n}.lo.webp`); }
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
    const t = this.tray, wood = this.woodMat(0xffe2c8), half = (STEP * 7) / 2 + DISC.r + 0.002, r = DISC.r + 0.002;
    const hole = new THREE.Path(); hole.moveTo(-half + r, -r); hole.lineTo(half - r, -r); hole.absarc(half - r, 0, r, -Math.PI / 2, Math.PI / 2, false); hole.lineTo(-half + r, r); hole.absarc(-half + r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    this.mesh(this.block(TW, TH, TD, 0.006, 0.0012, [hole]), wood, t); this.mesh(new THREE.BoxGeometry(TW - 0.006, FLOOR, TD - 0.006).translate(0, FLOOR / 2, 0), this.woodMat(0x8d7464), t); this.shade(t, TW, TD);
  }
  /** The sign: a sloping block of wood with two brass plates, facing the player. Built in capitals (SIGN), and made as large as they have to be. */
  private buildSign(form: Form) {
    const { w, d, plates } = SIGNS[form], to = this.signs[form], m = (n: number) => n * U, e = 0.0009, s = new THREE.Shape();
    s.moveTo(e, e); s.lineTo(m(d) * cosT - e, e); s.lineTo(m(d) * cosT - e, m(d) * sinT + m(LIP) * cosT - e); s.lineTo(e, m(LIP) - e); s.closePath();
    this.mesh(new THREE.ExtrudeGeometry(s, { depth: m(w) - 2 * e, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelSegments: 2 }).rotateY(Math.PI / 2).translate(-m(w) / 2 + e, 0, 0), this.woodMat(0xffe2c8), to); this.shade(to, m(w), m(d), false, 0.55).position.z = -m(d) / 2;
    const slope = new THREE.Group(); slope.rotation.x = TILT_SIGN; slope.position.y = m(LIP); to.add(slope);
    plates.forEach(([x, u, long], i) => { const q = this.plate(i ? this.turn : this.score, m(long), m(PLATE), { metalness: 0.12, roughness: 0.62, emissive: 0xffd9a0, emissiveIntensity: OWN, emissiveMap: (i ? this.turn : this.score).t }); /* no bare metal, and a little light of its own: against a window or under a dim lamp the plates went as dark as their letters */ if (i) this.turnMats.push(q.face); q.g.position.set(m(x), 0, -m(u)); if (form === 'row') this.sides.push([q.g, m(x)]); slope.add(q.g); });
  }
  /** Where disc i of those left lies in the tray, seat frame, and how it leans on its neighbour. */
  slot(i: number, out: THREE.Vector3): number {
    const p = this.tray.position, a = this.tray.rotation.y, x = -(STEP * 7) / 2 + i * STEP; out.set(p.x + x * Math.cos(a), this.trayFloor + DISC.h * 0.5 + Math.sin(TILT) * DISC.r * 0.98 + 0.0004, p.z - x * Math.sin(a)); return TILT;
  }
  /** From a place in the tray as it is laid out to where it is now: the whole may have been slid along. */
  carry(p: THREE.Vector3) { const k = this.kit; p.multiplyScalar(k.scale.x).add(k.position); }
  get carried() { return this.kit.scale.x; }
  get trayFloor() { return TABLE + FLOOR; }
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
    const paint = () => brass(s, draw); this.faces.push(paint); paint(); this.at.set(id, { o, r, hx: r, hz: r, y0: TABLE, press: 0, v: 0 });
  }
  private buildButtons() {
    this.coin('pet', this.far, 0.036, (g) => { g.beginPath(); g.ellipse(160, 200, 56, 46, 0, 0, 7); g.fill(); for (const [x, y, a] of [[84, 146, -0.5], [130, 100, -0.15], [190, 100, 0.15], [236, 146, 0.5]] as const) { g.beginPath(); g.ellipse(x, y, 22, 31, a, 0, 7); g.fill(); } });
    this.coin('menu', this.far, 0.036, (g) => { g.lineWidth = 20; g.lineCap = 'round'; for (const y of [108, 160, 212]) { g.beginPath(); g.moveTo(96, y); g.lineTo(224, y); g.stroke(); } });
    this.coin('react', this.near, 0.031, (g) => { g.lineWidth = 13; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.arc(160, 146, 84, Math.PI * 0.62, Math.PI * 2.47); g.lineTo(96, 262); g.closePath(); g.stroke(); for (const x of [132, 190]) { g.beginPath(); g.arc(x, 128, 11, 0, 7); g.fill(); } g.beginPath(); g.arc(161, 146, 42, 0.35, Math.PI - 0.35); g.stroke(); });
  }

  // --- the start screen's rack ---------------------------------------------------------------------------------------------
  private buildRack() {
    const g = this.start, wood = this.woodMat(0xffd9b8), gap = 0.127, L = gap * HOME.length + 0.026, rack = this.rackAt = new THREE.Group(); g.add(rack); rack.position.set(0, TABLE, 0.466);
    const lip = new THREE.Shape(), hh = 0.034; lip.moveTo(-L / 2, 0); lip.lineTo(L / 2, 0); lip.lineTo(L / 2, hh); for (let i = HOME.length - 1; i >= 0; i--) { const x = (i - (HOME.length - 1) / 2) * gap; lip.lineTo(x + 0.041, hh); lip.quadraticCurveTo(x + 0.03, 0.013, x, 0.013); lip.quadraticCurveTo(x - 0.03, 0.013, x - 0.041, hh); } lip.lineTo(-L / 2, hh); lip.closePath();
    this.mesh(new THREE.ExtrudeGeometry(lip, { depth: 0.008, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, 0.018), wood, rack);
    this.mesh(this.block(L, 0.008, 0.07, 0.003), wood, rack, 0, 0, -0.012); this.mesh(this.block(L, 0.03, 0.009, 0.002), wood, rack, 0, 0, -0.045); for (const s of [-1, 1]) this.mesh(this.block(0.011, 0.04, 0.073, 0.003), wood, rack, s * (L / 2 - 0.002), 0, -0.011); this.shade(rack, L * 0.96, 0.085);
    HOME.forEach(([id, words, dark], i) => {
      const o = new THREE.Group(), lay = new THREE.Group(); o.add(lay); rack.add(o); o.position.set((i - (HOME.length - 1) / 2) * gap, 0.008, 0.012); lay.rotation.x = 0.56; // leaning back on the far wall
      const s = sheet(512, 512), side = this.mat({ color: dark ? 0x7a4c2c : 0xd9ab6c, roughness: 0.5 }), face = this.mat({ map: s.t, roughness: 0.42, emissive: 0xffd49a, emissiveIntensity: 0, emissiveMap: s.t }); this.keep.push(s.t);
      const P = [[0, 0], [DR - 0.003, 0], [DR, 0.003], [DR, DT - 0.003], [DR - 0.003, DT], [0, DT]].map(([x, y]) => new THREE.Vector2(x, y)), c = this.mesh(new THREE.LatheGeometry(P, 64), side, lay, 0, 0, -DR); const f = this.mesh(new THREE.CircleGeometry(DR - 0.0028, 64).rotateX(-Math.PI / 2), face, c, 0, DT + 0.0007, 0); f.castShadow = false;
      const paint = () => this.token(s, words, dark, i); this.faces.push(paint); paint(); this.rings.set(id, face); this.at.set(id, { o: c, r: DR, hx: DR, hz: DR, y0: 0, press: 0, v: 0 });
    });
    TILES.forEach(([id, words], i) => {
      const o = new THREE.Group(), w = 0.112, d = 0.034, s = sheet(560, 170), side = this.mat({ color: i < 4 ? 0x7a4c2c : 0xcf9f62, roughness: 0.5 }), face = this.mat({ map: s.t, roughness: 0.95, envMapIntensity: 0.45, emissive: 0xffd49a, emissiveIntensity: 0, emissiveMap: s.t }); this.keep.push(s.t); g.add(o); o.position.y = TABLE; o.rotation.y = [0.02, -0.015, 0.012, -0.02, 0.03, -0.025][i]!;
      this.mesh(this.block(w, 0.009, d, 0.004), side, o); const f = this.mesh(new THREE.PlaneGeometry(w - 0.004, d - 0.004).rotateX(-Math.PI / 2), face, o, 0, 0.0099, 0); f.castShadow = false; this.shade(o, w, d);
      const paint = () => this.grain(s, i < 4, i + 5, (q) => { const k = this.deep; q.save(); q.translate(280, 88); q.scale(1, 1 / k); fit(q, words, SERIF, (i < 4 ? 86 : 74) * Math.min(1.25, k), 480); q.fillText(words, 0, 0); q.restore(); }); this.faces.push(paint); paint(); this.rings.set(id, face); this.at.set(id, { o, r: w / 2, hx: w / 2, hz: d / 2, y0: TABLE, press: 0, v: 0 });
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
  rack(on: boolean) { this.rackOn = on; }
  private paint() {
    const k = JSON.stringify(this.text); if (k === this.seen) return; this.seen = k; const x = this.text, c = this.unit, W = SIGNS[this.form].plates[0][2] * c, y = (i: 0 | 1) => (PLATE / 2 - LINES[i]) * c, least = Math.min(1, 12.2 / Math.max(12.2, this.cap));
    brass(this.score, (g) => { ([['YOU', x?.mine ?? 0], [x?.them ?? 'Walt', x?.theirs ?? 0]] as const).forEach(([name, n], i) => { const at = y(i as 0 | 1), w = line(g, String(n), c, W - 0.55 * c, at, 3 * c, 'right'); line(g, name.toUpperCase(), c, 0.55 * c, at, W - w - 1.6 * c, 'left', least); }); }); this.paintTurn();
  }
  private paintTurn() {
    const x = this.text, c = this.unit, W = TURN_W * c, y = (i: 0 | 1) => (PLATE / 2 - LINES[i]) * c, say = (g: Ctx, i: 0 | 1, t: string) => line(g, t, c, W / 2, y(i), W - 0.45 * c, 'center', Math.min(1, 12.2 / Math.max(12.2, this.cap)));
    brass(this.turn, (g) => {
      const late = x?.turn === 'me' && x.clock !== null && x.clock <= 20; if (x?.round) say(g, 0, late ? (x.clock === 1 ? '1 SECOND' : `${x.clock} SECONDS`) : x.round.toUpperCase().replace(' OF ', '/') /* short: every letter in it makes the sign longer or the letters smaller */); const his = `${x?.them.toUpperCase()}’S TURN`; g.font = HAND.replace('$', '100');
      say(g, 1, !x || !x.turn ? 'ROUND OVER' : x.turn === 'me' ? 'YOUR TURN' : g.measureText(his).width * c / 70 > W - 0.45 * c ? 'THEIR TURN' : his);
    });
  }
  /** The plates are written as fine as this screen shows them, no finer: small letters stay sharp. */
  private unit = 24; private cap = 0; private dpr = 0; private sized: Form | null = null;
  private size() {
    const cap = this.lies.cap, dpr = Math.min(3, globalThis.devicePixelRatio || 1); if (cap === this.cap && dpr === this.dpr && this.form === this.sized) return; this.cap = cap; this.sized = this.form; this.dpr = dpr; const c = (this.unit = Math.round(Math.min(72, Math.max(20, cap * dpr * 1.35))));
    for (const [s, w] of [[this.score, SIGNS[this.form].plates[0][2]], [this.turn, TURN_W]] as const) { s.w = s.c.width = Math.round(w * c); s.h = s.c.height = Math.round(PLATE * c); s.t.dispose(); /* another size needs another place in the card's memory */ s.t.needsUpdate = true; } this.seen = ''; this.paint();
  }

  // --- where things lie ----------------------------------------------------------------------------------------------------
  /** The two plates of the row, and where they lie for the right hand. */
  private sides: Array<[THREE.Object3D, number]> = [];
  private lies: Desk = { form: 'block', sign: { x: 0, z: 0.5, k: 0.01 }, tx: 0, tz: 0.5, turn: 0, cap: 13, part: 1 }; private mirror = 1; private probe: HTMLElement | null = null; private edge: Insets = { l: 0, r: 0, b: 0 };
  /** What the phone keeps for itself along the edges. */
  private insets(): Insets {
    if (!this.probe) { this.probe = document.createElement('i'); this.probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.append(this.probe); }
    const s = getComputedStyle(this.probe), n = (v: string) => parseFloat(v) || 0; return { l: n(s.paddingLeft), r: n(s.paddingRight), b: n(s.paddingBottom) };
  }
  /** Everything to its place, once for a screen; from then on nothing here moves. */
  private set() { const g = this.signs[this.form], a = this.lies, m = this.mirror; g.position.set(a.sign.x * m, TABLE, a.sign.z); g.scale.setScalar(a.sign.k / U); this.tray.position.set(a.tx * m, TABLE, a.tz); this.tray.rotation.y = a.turn * m; this.moved(); }
  private layout(w: number, h: number, eye: View['start']) {
    const a = w / h, k = `${w}x${h}${this.lefty}`; if (k === this.key) return; this.key = k; const tall = a < 0.8, m = this.lefty && tall ? -1 : 1 /* beside the board the right side belongs to the tray for sunk discs */, wide = a >= 1.5, y = TABLE;
    const put = (o: THREE.Object3D, x: number, z: number, r = 0) => { o.position.set(x * m, y, z); o.rotation.y = r * m; };
    const coin = (id: SpotId, x: number, z: number) => { this.at.get(id)!.o.position.set(x, y, z); }, tile = (id: SpotId, x: number, z: number) => { this.at.get(id)!.o.position.set(x, y, z); };
    // Tall: between the rim and the table's near edge. Wide: beside the board, the slate and the buttons halfway along so they show on both players' turns.
    this.edge = this.insets(); this.lies = desk(w, h, this.edge); this.mirror = m; for (const [g, x] of this.sides) g.position.x = x * m; this.homeTall = tall; this.form = this.lies.form; for (const f of ['row', 'block'] as const) this.signs[f].visible = f === this.form; this.size(); this.set();
    if (tall) { put(this.at.get('react')!.o, 0.056, 0.491); coin('menu', -0.345, -0.462); coin('pet', 0.345, -0.462); const d = dish(a); put(this.powder.dish, d.x, d.z); }
    if (tall) { /* the dish has its place already */ } else if (wide) { coin('menu', -0.525, -0.2); coin('pet', 0.52, -0.15); coin('react', -0.52, -0.105); this.powder.dish.position.set(this.lefty ? -0.462 : 0.462, y, 0.1); }
    else { coin('menu', -0.4, -0.47); coin('pet', 0.4, -0.47); coin('react', -0.315, -0.475); this.powder.dish.position.set(this.lefty ? -0.44 : 0.44, y, 0.16); }
    this.powder.dish.scale.setScalar(tall ? 0.85 : 1);
    // The rack is larger on a wide screen, where the picture shows more of the room, and the two small tiles lie beside it.
    this.homeTall = tall; this.petSeat.copy(this.at.get('pet')!.o.position); const k2 = tall ? 0.92 : 1.22; this.start.scale.setScalar(k2); this.start.position.y = TABLE * (1 - k2); this.rackZ = 0.468 * (1 - k2);
    if (tall) this.rackZ -= 0.004; /* clear of the rim behind it and of the tiles before it */ for (const [id, , w2, t2] of TILES) { tile(id, ...(tall ? t2 : w2)); this.at.get(id)!.o.scale.setScalar(tall ? 0.87 : 1); } if (this.touch) this.fingers(w, h, eye); this.moved();
  }

  /** The player's finger is what presses here: things are laid out by how large they are on the screen. */
  private readonly touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  private rackAt!: THREE.Group; /** the letters of a tile that was made deeper stay as they are */ private deep = 1; private paw: { p: THREE.Vector3; k: number; lean: number } | null = null;
  private fingers(w: number, h: number, eye: View['start']) {
    const c = Math.cos(eye.pitch), n = Math.sin(eye.pitch), H = h / 2 / eye.t, P = new THREE.Vector3(), v = new THREE.Vector3(), LEAN = 1.2;
    /** Where the resting eyes see a point. */
    const seen = (p: THREE.Vector3) => { const y = eye.y - p.y, z = eye.z - p.z, far = z * c + y * n; return { x: w / 2 + p.x * H / far, y: h / 2 + (y * c - z * n) * H / far, far }; };
    const M = menu(w, h, this.edge, seen(v.set(0, TABLE, 0.54)).y - 3);
    /** The place on the table that is seen there, or, where that would be in the board, one before the board on the same line of sight. Gives back how many pixels a metre has at it, and the slope one looks down at. */
    const on = (x: number, y: number, least: number) => {
      const q = (y - h / 2) / H, down = c * q + n, ahead = c - q * n; // the way of the line of sight: so much down for so much ahead
      const z = Math.max(least, eye.z - ((eye.y - TABLE) * ahead) / down), d = eye.z - z, Y = eye.y - (d * down) / ahead, far = d * c + (eye.y - Y) * n; P.set(((x - w / 2) * far) / H, Y, z); return { px: H / far, see: Math.atan2(eye.y - Y, d) };
    };
    /** Something that lies flat, r half its size, set up so that it is seen exactly in this rectangle. Things nearer the eyes look larger, so this takes a few rounds. */
    const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const, ROUND = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)] as const);
    const set = (R: Rect, hx: number, hz: number, round = false) => {
      const g = { ...R }; let o = { p: new THREE.Vector3(), k: 1, z: 1, a: 0 };
      for (let i = 0; i < 8; i++) {
        const { px, see } = on(g.x, g.y, w < h * 1.15 ? 0.485 : 0), a = Math.max(0.1, LEAN - see), k = g.w / (2 * hx * px), z = round ? k : g.h / (2 * hz * px * Math.sin(LEAN)); o = { p: new THREE.Vector3(P.x, P.y + hz * z * Math.sin(a), P.z - hz * z * Math.cos(a)), k, z, a };
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [sx, sz] of round ? ROUND : CORNERS) { const q = seen(v.set(sx * hx * k, 0.01 * Math.cos(a) - sz * hz * z * Math.sin(a), 0.01 * Math.sin(a) + sz * hz * z * Math.cos(a)).add(o.p)); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
        g.x += R.x - (x0 + x1) / 2; g.y += R.y - y1; g.w *= round ? R.w / Math.max(x1 - x0, y1 - y0) : R.w / (x1 - x0); g.h *= R.h / (y1 - y0);
      } return o;
    };
    this.start.scale.setScalar(1); this.start.position.y = 0; this.rackZ = 0; { const { px } = on(M.rack.x, M.rack.y, 0.5), k = (M.rack.w * 0.94) / (2 * DR * px); this.rackAt.scale.setScalar(k); this.rackAt.position.set(0, P.y, P.z - 0.03 * k); }
    let deep = 1; for (const [id] of TILES) { const p = this.at.get(id)!, q = set(M[id as 'boards'], p.hx, p.hz); p.o.rotation.x = q.a; p.o.scale.set(q.k, q.k, q.z); p.o.position.copy(q.p); p.y0 = q.p.y; deep = q.z / q.k; for (const x of p.o.children) { x.castShadow = x.receiveShadow = false; /* the rack and the upper row would darken the lower one */ if (x.renderOrder === 1) x.visible = false; /* the soft patch is for what lies flat */ } }
    { const q = set(M.pet, this.at.get('pet')!.r, this.at.get('pet')!.r, true); this.paw = { p: q.p, k: q.k, lean: q.a }; }
    if (Math.abs(deep - this.deep) > 0.01) { this.deep = deep; this.faces.forEach((f) => f()); }
  }
  private homeTall = false; private petSeat = new THREE.Vector3();
  private a = new THREE.Vector3(); private b = new THREE.Vector3();
  update(dt: number, view: View, w: number, h: number, lefty: boolean) {
    if (lefty !== this.lefty) this.lefty = lefty; this.layout(w, h, view.start); this.root.rotation.y = this.seat === 0 ? 0 : Math.PI;
    const go = (v: number, to: number, s: number) => (this.still ? to : v + Math.sign(to - v) * Math.min(Math.abs(to - v), dt / s)), home = view.kind === 'home', was = this.trayU;
    this.rackU = go(this.rackU, home && this.rackOn ? 0 : 1, 0.4); this.trayU = go(this.trayU, home ? 1 : 0, 0.7);
    this.start.position.z = this.rackZ + this.slide(this.rackU); this.start.visible = this.rackU < 1; this.near.position.z = this.slide(this.trayU); this.near.visible = this.trayU < 1; if (was !== this.trayU) this.moved();
    for (const id of ['menu', 'react'] as const) this.at.get(id)!.o.visible = false; // these are buttons on the glass now, top right
    { const mb = this.at.get('pet')!.o, atHome = this.trayU > 0.5, t = this.homeTall; if (this.petSeat.x === 0) this.petSeat.copy(mb.position); const paw = this.paw, seat = this.at.get('pet')!; seat.y0 = atHome && paw ? paw.p.y : this.petSeat.y; mb.rotation.x = atHome && paw ? paw.lean : 0; if (atHome && paw) mb.position.copy(paw.p); else if (atHome) mb.position.set(t ? 0.108 : 0.46, this.petSeat.y, t ? 0.533 : 0.488); else mb.position.copy(this.petSeat); mb.visible = atHome && this.rackU < 0.6; mb.scale.setScalar(Math.max(0.001, (this.trayU * 2 - 1) * (atHome && paw ? paw.k : t ? 0.46 : 1))); } // the paw is on the start screen too, beside the small tiles
    const turn = this.text?.turn === 'me' ? (this.text.hurry && !this.still ? 0.42 + 0.34 * Math.sin(performance.now() / 130) : 0.26) : 0; this.glow += (turn - this.glow) * (1 - Math.exp(-dt * 7)); for (const m of this.turnMats) m.emissiveIntensity = OWN + this.glow;
    // the buttons over their things
    for (const [id, p] of this.at) {
      const e = this.spots[id]; if (!e) continue; this.press(id, p, e, dt); const start = HOMELY.has(id), on = this.off.has(id) ? false : start ? home && this.rackOn && this.rackU < 0.6 && view.pet < 0.3 : (view.kind === 'match' ? this.trayU < 0.05 : id === 'pet' && home && this.trayU > 0.95 && this.rackOn && this.rackU < 0.6) && view.pet < 0.3; if (e.hidden === on) e.hidden = !on; if (!on) continue;
      p.o.updateWorldMatrix(true, false); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const steps = p.hx === p.hz ? 12 : 4;
      for (let i = 0; i < steps; i++) { const t = steps === 4 ? 0 : (i / steps) * Math.PI * 2; this.a.set(steps === 4 ? (i & 1 ? p.hx : -p.hx) : Math.cos(t) * p.r, 0.01, steps === 4 ? (i & 2 ? p.hz : -p.hz) : Math.sin(t) * p.r).applyMatrix4(p.o.matrixWorld); const q = view.project(this.a.x, this.a.y, this.a.z); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      if (!start && (x1 < 0 || y1 < 0 || x0 > w || y0 > h)) { e.hidden = true; continue; } // out of the picture: no button at its edge that nobody can see
      const W = Math.max(46, x1 - x0), H = Math.max(46, y1 - y0), cx = Math.min(w - W / 2 - 2, Math.max(W / 2 + 2, (x0 + x1) / 2)), cy = Math.min(h - H / 2 - 2, Math.max(H / 2 + 2, (y0 + y1) / 2)), css = `${(cx - W / 2).toFixed(1)}px,${(cy - H / 2).toFixed(1)}px,${W.toFixed(1)},${H.toFixed(1)}`;
      if (e.dataset.at !== css) { e.dataset.at = css; e.style.transform = `translate(${(cx - W / 2).toFixed(1)}px,${(cy - H / 2).toFixed(1)}px)`; e.style.width = `${W.toFixed(1)}px`; e.style.height = `${H.toFixed(1)}px`; }
    }
  }
  /** Down at once under a finger, the mouse or a key (ui/press.ts), a little darker, and back with a spring; up a little and lit while it is pointed at. It goes on while the thing is being put away: a tap is often over before it could be seen. */
  private press(id: SpotId, p: { o: THREE.Object3D; y0: number; press: number; v: number }, e: HTMLElement, dt: number) {
    const down = e.classList.contains('down'), to = down ? -1.6 : !e.hidden && e.matches(':hover, :focus-visible') ? 1 : 0;
    if (this.still || down) { p.press += (to - p.press) * (this.still ? 1 : 1 - Math.exp(-dt * 60)); p.v = 0; } else for (let i = 0; i < 4; i++) { const h = Math.min(dt, 0.05) / 4; p.v += (520 * (to - p.press) - 24 * p.v) * h; p.press += p.v * h; }
    const face = this.rings.get(id)!, start = HOMELY.has(id), base = (face.userData.base ??= face.color.clone()) as THREE.Color; face.color.copy(base).multiplyScalar(1 + 0.2 * Math.min(0, p.press)); face.emissiveIntensity = Math.max(0, p.press) * (start ? 0.3 : 0.35) + (id === 'quick' ? 0.07 * (1 + Math.min(0, p.press)) : 0); p.o.position.y = p.y0 + p.press * (id === 'heap' ? 0 : 0.0045);
  }
  dispose() { this.probe?.remove(); this.root.removeFromParent(); this.keep.forEach((k) => k.dispose()); this.powder.dispose(); }
}
