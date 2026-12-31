/** Where the eyes are and where they look. The head comes from the seat rules alone; this file only chooses the gaze. */
import * as THREE from 'three';
import { BOARD, HEAD_REST, clampPose, headTransform, type Pose, type Seat } from './core.ts';

const D = Math.PI / 180;
/**
 * Vertical field of view on a landscape screen. From the seated eye the near shooting line is 52 degrees below level and
 * the opponent's hairline about 4 above it; both have to be in the picture while aiming, with room under the disc to pull back.
 */
const FOV = 66 * D;
/** Gaze while watching: the opponent's whole head, the room behind him, most of the board. */
const WATCH = 14 * D, WATCH_TALL = 20 * D;
/** Half width of the board (with a little air) over its distance along the view: what a tall screen has to fit. */
const HALF_W = 0.6;
/** Half the height of the filmed petting at one metre (people/petfilm.ts). */
const PET_REEL = 0.348;
/** How much narrower the view gets on my turn. */
const ZOOM = 0.33, ZOOM_WIDE = 0.2; // on a wide screen the player's tray beside the board has to stay in the picture
/** Start screen: standing a little behind the chair, the rack of discs at the foot of the picture and the man at the top. */
const START = { y: 0.62, z: 0.8, low: 70.5 * D, lowWide: 67.5 * D };

/** The board view while he plays: sitting back at about my own eye height, the lowest from which the discs still read and the farthest the rooms allow, or his eyes would be out at the top; the board this share of a 16:9 picture's width and never more than most. */
const CLOSE = { y: 0.57, z: 1.06, share: 0.525, most: 0.62 }; // wider (0.61) is only to be had from lower down, with his eyes still in the picture, and then the discs hide behind each other

/** The same on an upright phone, through a longer lens from further back: that brings him and the board up together and leaves the room out. sign: the foot of the picture that sign and tray need, CSS pixels. air: how much of the board, from its middle to the outer line, has to be in half the width. */
const TALL = { y: 0.8, z: 1.7, near: 1.05, lift: 0.45, sign: 125, air: 1.025 };

/** place: standing back behind the chair, to see the whole room. Menus only. */
export type ViewKind = 'match' | 'home' | 'boards' | 'place';
/**
 * Where the eyes can be in a match, all on the line through the middle of my own chair:
 *   seat  my turn (and until my own disc has come to rest)
 *   room  the first look when a match begins: him and the room
 *   look  up at him before he plays, after something remarkable, and when the match is over: the same eyes as in play, so nothing zooms out and in again
 *   play  him and the board while he aims and the discs run. An upright phone sees him and the whole board at once, so look, room and play are one there.
 */
export type Station = 'seat' | 'room' | 'look' | 'play';
/** Seconds. hold: nobody looks away the moment a disc stops. look, more, room: how long before the eyes move on. The rest: how long a move takes. */
export const PACE = { hold: 0.45, look: 1.3, more: 0.6, room: 1.6, glance: 1.0, play: 1.0, power: 0.5, seat: 0.9, hurry: 0.25, last: 0.3 } as const;
/** What the match is doing, told by the scene for every picture. id: the disc whose turn it is, null between rounds. power: he draws back. loading: I do. remark: the shot that is running is worth a look at him. */
export interface Play { mine: boolean; id: number | null; running: boolean; spent: boolean; power: boolean; loading: boolean; remark: boolean }
/** Eyes and gaze in the seat's own frame; t: half the picture's height at one metre. */
interface Rig { x: number; y: number; z: number; pitch: number; yaw: number; t: number }
const RIG = ['x', 'y', 'z', 'pitch', 'yaw', 't'] as const;
/** The board with its rim and side, as far as it has to be in the picture: radius and height. */
export const EDGE = [[0.401, 0.022], [0.405, -0.05]] as const;
/** How much of the picture's height is seen where he sits, instead of the lens; and back. Carried along a move, he only ever grows or shrinks, however far the eyes travel meanwhile. */
const off = (r: Rig) => Math.max(0.3, (r.z + 0.55) * Math.cos(r.pitch) + (r.y - 0.3) * Math.sin(r.pitch)), seen = (r: Rig): Rig => ({ ...r, t: r.t * off(r) }), lens = (r: Rig): Rig => ({ ...r, t: r.t / off(r) });
const soft = (v: number) => v * v * v * (v * (v * 6 - 15) + 10);
const slide = (v: number, to: number, by: number) => v + Math.sign(to - v) * Math.min(Math.abs(to - v), by);
/** From these eyes: the gaze and the picture height that make the board this wide (share of the width) with its near side just above the foot of the picture. */
export function fit(y: number, z: number, aspect: number, share: number): { pitch: number; t: number } {
  let lo = 0, hi = 1.3, t = 0.4; const foot = 0.985;
  for (let i = 0; i < 30; i++) {
    const p = (lo + hi) / 2, c = Math.cos(p), s = Math.sin(p); let w = 0, low = 0;
    for (const [r, h] of EDGE) for (let a = 0; a <= 48; a++) { const n = (a / 48) * Math.PI, Z = z - r * Math.cos(n), d = Z * c + (y - h) * s; if (d < 0.05) continue; w = Math.max(w, (r * Math.sin(n)) / d); low = Math.min(low, ((h - y) * c + Z * s) / d); }
    t = w / (aspect * share); if (low < -foot * t) lo = p; else hi = p;
  }
  return { pitch: (lo + hi) / 2, t };
}

export interface Head { x: number; y: number; z: number; pitch: number; yaw: number }

const EU = new THREE.Euler();
export class View {
  readonly cam = new THREE.PerspectiveCamera(50, 1, 0.05, 60);
  private w = 1; private h = 1; private fov = FOV;
  private over = 0; overTo = 0; /** How far above the board the eyes have to be for all of it, trays too, to fit beside the count. */ private high = 0.75; private boards = 0; kind: ViewKind = 'match';
  private t = 0;
  /** Part of the screen covered by a menu, CSS pixels; the picture moves aside for it. In a match only between rounds and at the end: never while somebody plays. */
  covered = { left: 0, bottom: 0 }; private offX = 0; private offY = 0;
  reduced = false; seat: Seat = 0; /** The loading screen is over the picture: no look at the room begins or goes on behind it. */ hold = false;
  /** 0 = watching, 1 = my turn: bent over the board. look: the spot being looked at, seat frame. */
  close = 0; closeTo = 0; look = { x: 0, z: 0 }; private lookNow = { x: 0, z: 0 }; private wide = 0; private den = 1; private zoom = ZOOM;
  /** Turning to the dog beside the chair: 0..1, and where his head is, seat frame. */
  pet = 0; petTo = 0; petAt = { x: 0.5, y: -0.05, z: 0.75 }; /** He sits this much further out: a wide table. */ petOut = 0;

  /** What the scene says of the match. */
  play: Play = { mine: false, id: null, running: false, spent: false, power: false, loading: false, remark: false };
  /** Where the eyes are, or are going; every move runs along a fixed curve in a fixed time and ends exactly there. */
  station: Station = 'seat'; private from: Rig | null = null; private speed: Rig | null = null; private held: Rig | null = null; private still = false; private pose: Pose = { side: 0, forward: 0, rise: 0, yaw: 0 }; private u = 1; private span = 1; private now: Rig = { x: 0, y: HEAD_REST.y, z: HEAD_REST.z, pitch: 0, yaw: 0, t: 0.6 };
  private turnKey = ''; private turnFor = 0; private quiet = 9; private lookFor = 0; private begin = true; private told = false; private away0 = 0;
  private spots: Record<'room' | 'look' | 'play', Rig> = {} as Record<'room' | 'look' | 'play', Rig>;

  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h); const aspect = this.w / this.h;
    this.fov = 2 * Math.atan(Math.max(Math.tan(FOV / 2), HALF_W / aspect));
    this.zoom = aspect >= 1.5 ? ZOOM_WIDE : ZOOM + (0.13 - ZOOM) * Math.min(1, Math.max(0, (aspect - 0.6) / 0.2)) /* a tablet held upright: less, or there is no room before the board for the sign and the tray */; this.cam.fov = this.fov / D; this.cam.aspect = aspect; this.cam.updateProjectionMatrix();
    const tall = Math.min(1, Math.max(0, (1.5 - aspect) / 0.8)), half = Math.tan(this.fov / 2), mix = (a: number, b: number) => a + (b - a) * tall;
    // An upright phone looks from higher up, so that the table and not the floor fills the foot of the picture, and has him, the room and the board in one:
    // as near as the width of the board allows, and turned down so far that the picture ends just above his head. More was ceiling. Over the edge of the table, not behind it: from there the foot of the picture was floor.
    const phone = this.tallRig(aspect), at = (y: number, z: number, pitch: number, t: number): Rig => ({ x: 0, yaw: 0, y: mix(y, phone.y), z: mix(z, phone.z), pitch: mix(pitch, phone.pitch), t: mix(t, phone.t) });
    const up = Math.min(1, Math.max(0, (0.98 - aspect) / 0.2) /* a folding phone laid open is nearly square: it is held like an upright one */), y = mix(CLOSE.y, phone.y), z = mix(CLOSE.z, phone.z), f = fit(y, z, aspect, Math.min(CLOSE.most, CLOSE.share * (16 / 9) / aspect));
    // On a wide screen too the picture reaches over his head, also when he bends to the disc: from the near side of the board to there is the least it has to hold.
    { const foot = Math.max(...EDGE.map(([r, h]) => Math.atan2(y - h, z - r))), head = Math.atan2(y - this.crown - 0.01, z + 0.55), least = Math.tan((foot - head) / 2) / 0.975; if (this.h >= 500 /* on a phone on its side the sign has to stay readable */ && f.t < least) { f.t = least; f.pitch = (foot + head) / 2; } }
    const play: Rig = { x: 0, yaw: 0, y, z, pitch: f.pitch + (phone.pitch - f.pitch) * up, t: f.t + (phone.t - f.t) * up };
    // The look at him is where he is watched from while he plays: the eyes go up from my shot to him in one move. A wider look first, and then in on him, was a zoom out and in again at every turn.
    this.spots = { room: at(0.78, 1.5, 0.29, half), look: play, play };
  }

  /** How high the top of his head is, metres above the board; the scene knows who sits there. */
  private crown = 0.6; set tall(y: number) { if (Math.abs(y - this.crown) > 0.002) { this.crown = y; this.resize(this.w, this.h); } }
  /**
   * From these eyes on a narrow screen: he is as large as the picture takes him. The top of his head lies just under the buttons, the near side of the board just
   * above the sign and the tray, and what the width cannot hold of the rim is left out: everything inside the outer line stays.
   */
  private tallRig(aspect: number): { y: number; z: number; pitch: number; t: number } {
    // The longer the screen for its width, the nearer and higher the eyes: the board stands up and fills the height, where from further back floor would show.
    let near: number = TALL.near, far: number = TALL.z; const at = (z: number) => { const y = TALL.y + (TALL.z - z) * TALL.lift; return { y, z, ...this.under(y, z, aspect) }; };
    for (let i = 0; i < 24; i++) { const z = (near + far) / 2; if (at(z).tight) far = z; else near = z; } const { y, z, pitch, t } = at((near + far) / 2); return { y, z, pitch, t };
  }
  private under(y: number, z: number, aspect: number): { pitch: number; t: number; tight: boolean } {
    const top = 1 - 2 * Math.max(0.035, aspect < 0.8 ? 84 / this.h : 0), foot = 2 * (1 - Math.max(TALL.sign + Math.min(40, Math.max(0, this.h - 790)) /* a tall phone keeps a strip along the foot for itself */, this.w * 0.21) / Math.max(560, this.h)) - 1, head = Math.atan2(y - this.crown, z + 0.7), near = Math.atan2(y - EDGE[0][1], z - EDGE[0][0]);
    let lo = 0.1, hi = 1.6; for (let i = 0; i < 40; i++) { const t = (lo + hi) / 2; if (Math.atan(t * top) + Math.atan(t * foot) < near - head) lo = t; else hi = t; }
    const wide = BOARD.outerLineR * TALL.air / (aspect * Math.hypot(y, z)), t = Math.max(hi, wide); return { pitch: head + Math.atan(t * top), t, tight: wide > hi }; // 84 pixels: the buttons at the top right reach over the middle, his head begins under them
  }

  /** Seat-frame head and gaze. Pure: the fuzz test calls it too. */
  head(pose: Pose): Head {
    const p = headTransform(clampPose(pose)), tall = Math.min(1, Math.max(0, (this.fov - FOV) / (30 * D)));
    const watch = WATCH + (WATCH_TALL - WATCH) * tall, spot = HEAD_REST.z - HEAD_REST.y / Math.tan(watch); // leaning keeps the eyes on the same spot, so the gaze turns with the body
    return { x: p.x, y: p.y, z: p.z, pitch: Math.atan2(p.y, Math.max(0.05, p.z - spot)), yaw: p.yaw };
  }

  update(dt: number, pose: Pose) {
    this.t += dt;
    const go = (v: number, to: number, s: number) => slide(v, to, dt / s);
    this.over = go(this.over, this.overTo, this.reduced ? 0.01 : 1.1); this.boards = go(this.boards, this.kind === 'boards' ? 1 : 0, this.reduced ? 0.01 : 0.9);
    this.wide = go(this.wide, this.kind === 'place' ? 1 : 0, this.reduced ? 0.01 : 1.3); this.den = go(this.den, this.kind === 'home' ? 1 : 0, this.reduced ? 0.01 : 0.9); if (this.kind !== 'match') this.closeTo = 0;
    this.pet = go(this.pet, this.petTo, this.reduced ? 0.01 : 0.75); const cl = this.reduced || this.station !== 'seat' /* nobody sees it */ ? 1 : 1 - Math.exp(-dt * 8); this.close += (this.closeTo - this.close) * cl; if (Math.abs(this.closeTo - this.close) < 0.001) this.close = this.closeTo;
    this.lookNow.x += (this.look.x - this.lookNow.x) * cl; this.lookNow.z += (this.look.z - this.lookNow.z) * cl;
    this.pose = pose; this.direct(dt);
    const dn = this.denU(), ovr = 1 - (1 - soft(this.over)) * (1 - soft(this.boards)) * (1 - soft(this.wide)), half = Math.tan(this.fov / 2), petHalf = Math.min(half * 0.54, 0.6 / this.cam.aspect, this.cam.aspect < 1 ? 0.43 : 9), wideNow = (this.now.t + (half - this.now.t) * ovr) * (1 - dn) + this.startTan() * dn, f = (2 * Math.atan(wideNow + (petHalf - wideNow) * this.pet)) / D; /* from any view, the start screen too, to the dog */ if (Math.abs(f - this.cam.fov) > 1e-4) { this.cam.fov = f; this.cam.updateProjectionMatrix(); }
    const m = this.kind === 'match' || this.petTo > 0, k = this.reduced ? 1 : 1 - Math.exp(-dt * 7), busy = (this.play.id !== null && !this.overTo) || (this.upright && this.kind === 'match'), so = busy ? 0 : soft(this.over), low = this.covered.bottom / 2, wx = m && busy ? 0 : -this.covered.left / 2, wy = this.petTo > 0 ? -Math.max(0, (1 - PET_REEL / petHalf) / 2) * this.h /* the filmed hand reaches down to here: the foot of the picture goes no lower */ : m ? (busy ? 0 : low * so + Math.min(low, this.h * 0.17) * (1 - so)) : Math.min(low, this.h * (this.kind === 'boards' || this.kind === 'place' ? 0.3 : 0.17));
    this.offX = Math.abs(wx - this.offX) < 0.3 ? wx : this.offX + (wx - this.offX) * k; this.offY = Math.abs(wy - this.offY) < 0.3 ? wy : this.offY + (wy - this.offY) * k;
    if (this.offX || this.offY) this.cam.setViewOffset(this.w, this.h, this.offX, this.offY, this.w, this.h); else if (this.cam.view?.enabled) this.cam.clearViewOffset();
    if (this.overTo) { const to = (0.485 * this.h) / (half * Math.max(120, Math.min(this.h - this.covered.bottom, this.w - this.covered.left))); this.high = this.over > 0.02 ? this.high + (to - this.high) * k : to; }
    this.apply();
  }

  /** The view from my own chair as it is at this moment: bent over the board by as much as I am. */
  private seated(pose: Pose): Rig {
    const h = this.head(pose), c = this.close, dx = this.lookNow.x - h.x, dz = h.z - this.lookNow.z;
    return { x: h.x, y: h.y, z: h.z, yaw: h.yaw + (Math.atan2(dx, dz) - h.yaw) * c, pitch: h.pitch + (Math.atan2(h.y, Math.hypot(dx, dz)) - h.pitch) * c, t: Math.tan(this.fov / 2) * (1 - this.zoom * c) };
  }
  /** My own view follows my head only while I am free to move it: not while I give power, not while discs run, not once the turn is over. */
  private goal(to = this.station): Rig { if (to !== 'seat') return this.spots[to]; if (this.held && this.still) return this.held; return (this.held = this.seated(this.pose)); }
  /** Set off for another station, or for the same one faster, from wherever the eyes are and at the speed they have: a turn cut short never makes them jump. */
  private go(to: Station, span: number, again = false) {
    const u = this.u, f = this.from, V = this.speed, moving = u < 1 && !!f && !!V; if (to === this.station && !again && (!moving || (1 - u) * this.span <= span)) return;
    const w = this.weight(), was = seen(this.goal()), now = seen(moving ? this.along(this.goal()) : this.now), next = seen(this.goal(to)), T = this.reduced ? 0.001 : span, v = {} as Rig;
    for (const k of RIG) { // the speed now; what would carry the eyes past their end is taken off it
      const s = moving ? ((was[k] - f[k]) * 30 * u * u * (1 - u) ** 2 + V[k] * this.span * (1 - u) ** 2 * (1 + 2 * u - 15 * u * u)) / this.span : 0, most = (2.5 * Math.abs(next[k] - now[k])) / T; v[k] = s * (next[k] - now[k]) > 0 ? Math.sign(s) * Math.min(Math.abs(s), most) : s;
    }
    this.away0 = w; this.from = now; this.speed = v; this.station = to; this.span = T; this.u = 0;
  }
  /** On the way: the smoothest curve that starts with the speed there was and ends at rest. */
  private along(goal: Rig): Rig { const to = seen(goal), u = this.u, h = soft(u), q = u * (1 - u) ** 3 * (1 + 3 * u) * this.span, o = {} as Rig; for (const k of RIG) o[k] = this.from![k] + (to[k] - this.from![k]) * h + this.speed![k] * q; return lens(o); }
  /** 0 = in my own chair, 1 = away from it. */
  private weight() { const to = this.station === 'seat' ? 0 : 1; return this.u >= 1 ? to : this.away0 + (to - this.away0) * soft(this.u); }
  /** The player reaches for the disc or a key: he need not wait for the eyes. */
  hurry() { const p = this.play; if (this.kind === 'match' && p.mine && p.id !== null && !p.running && !p.spent) { this.begin = this.told = false; this.lookFor = 0; this.quiet = 9; this.turnKey = `me${p.id}`; this.go('seat', PACE.hurry); } }
  get moving() { return this.u < 1; }
  /** Time goes by in pieces that end where a move begins, so the picture is the same at any number of pictures a second. */
  private direct(dt: number) {
    const p = this.play, still = p.running || p.spent || p.loading || !p.mine; if (this.still && !still && this.station === 'seat' && this.u >= 1) { this.still = false; this.go('seat', PACE.hurry, true); } this.still = still;
    if (this.kind === 'home') { this.begin = true; this.turnKey = ''; this.station = 'room'; this.u = 1; }
    if (this.hold && this.kind === 'match' && this.begin) { const g = this.goal(); this.now = { ...g }; return; }
    let rest = this.kind === 'match' ? dt : 0; if (this.kind !== 'match') this.u = Math.min(1, this.u + dt / this.span);
    for (let i = 0; rest > 0 && i < 8; i++) {
      const wait = this.decide(p), left = (1 - this.u) * this.span, d = Math.min(rest, Math.max(1e-6, wait)); this.u = d >= left - 1e-9 ? 1 : this.u + d / this.span;
      this.turnFor += p.running || this.quiet < PACE.hold ? 0 : d; this.quiet = p.running ? 0 : Math.min(9, this.quiet + d); rest -= d;
    }
    const g = this.goal(); if (this.u >= 1 || !this.from) { this.from = this.speed = null; this.now = { ...g }; } else this.now = this.along(g);
  }
  /** Which way to look now; the answer is how long nothing else can happen. */
  private decide(p: Play): number {
    if (p.running) { if (p.remark) this.told = true; if (this.u < 1) this.go(this.station, PACE.last); return Infinity; } // the discs run: whatever still moves comes to rest at once, and stays
    if (this.quiet < PACE.hold) return PACE.hold - this.quiet;
    if (p.spent || p.loading) return Infinity;
    const key = p.id === null ? 'none' : `${p.mine ? 'me' : 'him'}${p.id}`;
    if (key !== this.turnKey) { // glance: at him first, unless that would be one cut more for somebody who wants no movement
      const more = this.told ? PACE.more : 0; this.turnKey = key; this.turnFor = 0; this.told = false;
      this.lookFor = this.begin ? PACE.room : this.reduced ? 0 : p.mine ? (more ? PACE.glance + more : 0) : PACE.look + more; if (p.id !== null && !this.begin && this.lookFor) this.go('look', PACE.glance);
    }
    if (p.id === null) { if (!this.begin) this.go('look', PACE.play); return Infinity; }
    if (!p.mine && p.power) { this.begin = false; this.go('play', PACE.power); return Infinity; } // he draws back: be there before he lets go
    if (this.turnFor < this.lookFor - 1e-9) return this.lookFor - this.turnFor;
    this.begin = false; this.go(p.mine ? 'seat' : 'play', p.mine ? PACE.seat : PACE.play); return Infinity;
  }

  private denU() { return soft(this.den); }
  /** Half the start screen's picture height at one metre: tall screens need more of it to fit the rack's width. */
  private startTan() { return Math.max(0.74, 0.425 / Math.max(0.3, (this.w - this.covered.left) / this.h)); }
  /** The start screen's eyes at rest, before they sway: what lies on the table there is laid out for them. */
  get start(): { y: number; z: number; pitch: number; t: number } { const t = this.startTan(); return { y: START.y, z: START.z, t, pitch: (this.w > this.h * 0.8 ? START.lowWide : START.low) - Math.atan(t) }; }
  private apply() {
    const s = this.seat === 0 ? 1 : -1, cam = this.cam, ss = soft;
    let { x, y, z, pitch, yaw } = this.now;
    if (this.kind === 'home' && !this.reduced) { yaw += 0.012 * Math.sin(this.t * 0.21); pitch += 0.006 * Math.sin(this.t * 0.17); }
    const free = this.kind === 'boards' ? (this.w - this.covered.left) / Math.max(1, this.h) : cam.aspect, far = Math.max(1, 0.47 / (Math.tan(this.fov / 2) * Math.min(1, free)));
    const b = ss(this.boards), o = ss(this.over), dn = this.denU(); if (dn > 0) { x *= 1 - dn; y += (START.y - y) * dn; z += (START.z - z) * dn; pitch += ((this.w > this.h * 0.8 ? START.lowWide : START.low) - Math.atan(this.startTan()) + (this.reduced ? 0 : 0.004 * Math.sin(this.t * 0.17)) - pitch) * dn; }
    if (b > 0) { x *= 1 - b; yaw *= 1 - b; y += (0.68 * Math.max(1, far * 0.9) - y) * b; z += (0.46 - z) * b; pitch += (Math.atan2(y, z - 0.02) - pitch) * b; }
    if (o > 0) { // straight over the board, all of it in the part of the picture that the score leaves free
      x *= 1 - o; yaw *= 1 - o; y += (this.high - y) * o; z += (0.05 - z) * o; pitch += (Math.atan2(y, z) - pitch) * o; }
    const w = ss(this.wide); let roll = 0;
    if (w > 0) { // a slow look from side to side; further back or aside than this the rooms show their edges
      const t = this.reduced ? 0 : this.t, px = 0.22 * Math.sin(t * 0.17), py = 0.9, pz = 1.55; x += (px - x) * w; y += (py - y) * w; z += (pz - z) * w; yaw += (0.16 * Math.sin(t * 0.23) - yaw) * w; pitch += (0.2 - pitch) * w;
    }
    if (this.pet > 0) { const p = ss(this.pet), t = this.petAt, sx = Math.sign(t.x); x += (sx * (0.36 + this.petOut) - x) * p; y += (0.55 - y) * p; z += (0.60 - z) * p; const dx = t.x - x, dz = z - t.z; yaw += (Math.atan2(dx, dz) - yaw) * p; pitch += (Math.atan2(y - t.y, Math.hypot(dx, dz)) - pitch) * p; }
    cam.position.set(x * s, y, z * s);
    cam.rotation.set(-pitch, (this.seat === 0 ? 0 : Math.PI) - yaw, roll, 'YXZ');
    cam.updateMatrixWorld();
  }
  /** Where the eyes will be once they are on the dog: the filmed dog hangs there from the start, so it does not swim while they turn. */
  petPose(out: THREE.Matrix4): THREE.Matrix4 {
    const s = this.seat === 0 ? 1 : -1, t = this.petAt, x = Math.sign(t.x) * (0.36 + this.petOut), y = 0.55, z = 0.60, dx = t.x - x, dz = z - t.z; EU.set(-Math.atan2(y - t.y, Math.hypot(dx, dz)), (this.seat === 0 ? 0 : Math.PI) - Math.atan2(dx, dz), 0, 'YXZ');
    return out.makeRotationFromEuler(EU).setPosition(x * s, y, z * s);
  }
  /** How far from the middle of the screen (0..1) the end of the shooting line lies while nobody leans. */
  lineEnd(pose: Pose, look: { x: number; z: number }): number {
    const p = headTransform(pose), a = Math.SQRT1_2 * BOARD.outerLineR, pitch = Math.atan2(p.y, p.z - look.z), z = p.z - a, depth = z * Math.cos(pitch) + p.y * Math.sin(pitch);
    return a / (depth * Math.tan(this.fov / 2) * (1 - this.zoom) * (this.w / this.h));
  }
  /** 0 in my own chair, 1 where he is watched from. */
  get away() { return this.weight(); }
  /** An upright phone: him, the room and the whole board are one picture already, so the count is shown right there and nothing moves. */
  get upright() { return this.w / this.h < 0.8; }
  /** How far the eyes are above the board for the count, 0 to 1. */
  get overhead() { return soft(this.over); }
  get scripted() { return this.over > 0 || this.boards > 0 || this.wide > 0 || this.den > 0 || this.pet > 0; }
  /** The room is being shown off, so the player's own arm stays out of it. */
  get apart() { return (this.wide > 0.01 || this.den > 0.01 || this.over > 0.1 || this.weight() > 0.015) && this.pet < 0.35; }

  /** Screen position (CSS pixels) of a board point. */
  project(x: number, y: number, z: number) { const v = new THREE.Vector3(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h }; }
  /** Like hit, but above the horizon it is a point very far off in that direction, so pointing works everywhere on the screen. */
  aimAt(px: number, py: number, y = 0): { x: number; z: number } {
    const g = this.hit(px, py, y), c = this.cam.position; if (g && Math.hypot(g.x - c.x, g.z - c.z) < 40) return g;
    const v = new THREE.Vector3((px / this.w) * 2 - 1, 1 - (py / this.h) * 2, 0.5).unproject(this.cam).sub(c), k = 40 / Math.max(1e-6, Math.hypot(v.x, v.z)); return { x: c.x + v.x * k, z: c.z + v.z * k };
  }
  /** Board point under a screen position, or null above the horizon. */
  hit(px: number, py: number, y = 0): { x: number; z: number } | null {
    const v = new THREE.Vector3((px / this.w) * 2 - 1, 1 - (py / this.h) * 2, 0.5).unproject(this.cam).sub(this.cam.position); if (v.y > -1e-4) return null;
    const t = (y - this.cam.position.y) / v.y; return { x: this.cam.position.x + v.x * t, z: this.cam.position.z + v.z * t };
  }
}
