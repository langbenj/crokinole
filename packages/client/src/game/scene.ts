import * as THREE from 'three';
import { BOARD, DISC, RULES, clampPose, gradeShot, placePosition, powerToSpeed, type AimPreview, type Disc, type DiscId, type EnvironmentId, type GameState, type Pose, type Reaction, type RoundScore, type Ruling, type Seat, type ShotGrade, type SimResult, type SkinId } from './core.ts';
import { type WhoId } from '../people/who.ts';
import type { BoardView, HandView, Mood, PersonView, RoomView, SceneApi, SceneEvents, SceneOptions } from '../contracts.ts';
import { Controls } from './controls.ts';
import { Hint } from './hint.ts';
import { Meter, dial } from './meter.ts';
import { fresh } from '../files.ts';
import { ThumbButton, thumbDial } from './thumb.ts';
import { Speed, wanted } from './speed.ts';
import { filmStarts } from '../rooms/film.plan.ts';
import { pullFor, shotDir } from './aim.ts';
import { Marks } from './marks.ts';
import { Guides } from './guides.ts';
import { ArmShade } from './armshade.ts';
import { PetFilm } from '../people/petfilm.ts';
import { judgeShot, type Moment } from '../people/moments.ts';
import type { Seen } from '../people/gaze.ts';
import { oneLine } from './oneline.ts';
import { Lights } from './lights.ts';
import { Lean } from './lean.ts';
import { loadBoard, loadHand, loadOpponent, loadRoom, partStatus, safely } from './parts.ts';
import { HEAP } from './powder.ts';
import { Playback, inDitch, type DiscPose } from './playback.ts';
import { glassLight } from '../board/glass.ts';
import { Post } from './post.ts';
import './standing.ts';
import { Pace, budget, ladder } from './pace.ts';
import { Shade, smoothShadows } from './shade.ts';
import { seated, type Drawn } from './seated.ts';
import { TwentyGlow } from './twenty.ts';
import { Fountain } from './fountain.ts';
import { Tabletop, type TabletopApi } from './tabletop.ts';
import { View } from './view.ts';

/** SceneApi plus what main.ts needs for the tray and the spare discs. Additive to contracts.ts. */
export interface GameScene extends SceneApi {
  /** Sunk discs in each player's tray, and discs still to be shot. */
  setTally(twenties: [number, number], left: [number, number]): void;
  /** How much of the screen a menu covers, so the board can move clear of it. */
  setCovered(left: number, bottom: number): void;
  /** Reach over and pet the dog beside the chair; again while petting: a little longer. */
  pet(): void;
  /** A pinch of powder from the dish into the gutter; then rub the disc of this turn in it, so that it slides further. */
  pour(): void;
  rub(): void;
  /** The end of a game: the room may join in. */
  celebrate(): void;
  /** One graphics program at a time (Firefox, see oneline.ts): loading takes longer there, and no wait may be cut short. */
  readonly patient: boolean;
  /** The loading screen stands before everything, or is gone again. */
  veiled(on: boolean): void;
  /** Resolves when pictures come evenly, or after five seconds. */
  steady(): Promise<void>;
  /** Which discs each seat plays with; 'board' = the ones made for the board. */
  setDiscs(ids: [DiscId, DiscId]): void;
  /** Who sits across the table; resolves when he is there. The chair is empty until then. */
  seatPerson(who: WhoId): Promise<void>;
  /** Whose arm I look down on: the character I play as, or null for nobody's in particular. */
  wearArm(who: WhoId | null): Promise<void>;
  /** Something lies over the game: the first look at the room waits until it can be seen. */
  waiting(on: boolean): void;
  /** Resolves when the player's own hand is there: it is fetched while the start screen is already up. */
  readonly hand: Promise<void>;
  /** Resolves when the board, room and people are in place. */
  readonly ready: Promise<void>;
  /** Resolves when there is a board to play on. */
  readonly board: Promise<void>;
  /** Slate, tray, brass buttons and the start screen's rack: the interface that lies on the table. */
  readonly tabletop: TabletopApi;
  /** Test hooks. */
  readonly debug: SceneDebug;
}
/** A room that has been built, or is being built. urgent: somebody is waiting for it. */
interface Kept { made: Promise<RoomView>; view: RoomView | null; urgent: boolean; used: number; stale: boolean }
/** target, avg: milliseconds a picture. level of levels: 0 is the best. every: one picture for so many of the display. room: how the room got into the last picture; reused: pictures that needed no new one. */
export interface HowDrawn { fps: number; target: number; avg: number; busy: number; scale: number; level: number; levels: number; every: number; display: number; half: boolean; pinned: boolean; chip: string; battery: boolean; shown: number[]; drawn: number[]; calls: number; triangles: number; parts: { post: boolean; blur: number; ao: boolean; glow: boolean; upscale: boolean; room: string; still: number; scenes: number; screens: number; reused: number } }
export interface SceneDebug { readonly person: PersonView | null; view: View; lean: Lean; controls: Controls; renderer: THREE.WebGLRenderer; scene: THREE.Scene; readonly post: Post | null; readonly shade: Shade; stats(): Record<string, number>; /** How it is drawn at this moment, for a readout. */ readonly speed: HowDrawn; pause(on: boolean): void; step(dt: number): void; draw(): void; discPose(id: number): THREE.Vector3 | null }


/** software: no graphics chip at all. weak: old or entry-level ones. Unknown names count as strong; the frame timer corrects a wrong guess. */
function gpuClass(r: THREE.WebGLRenderer): 'software' | 'weak' | 'strong' {
  try {
    const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(n)) return 'software';
    if (/intel.*(hd graphics|uhd graphics|gma)|mali-(4|t|g[35]\d\b)|adreno.*\b[2-5]\d\d\b|powervr|videocore|geforce (gt )?[2-7]\d\dm?\b|radeon (hd|r[2-5])\b/i.test(n)) return 'weak';
  } catch { /* some browsers hide it */ }
  return 'strong';
}

const DEFAULTS: SceneOptions = { quality: 'high', pathLine: false, realFlick: false, gags: 'full', reducedMotion: false, sensitivity: 1, leftHanded: false, control: 'point', clearPieces: false, briefHints: false };
const TOP = DISC.h / 2, TABLE = -0.052, DITCH_Y = -BOARD.ditchDepth + DISC.h / 2, DITCH_R = BOARD.surfaceR + BOARD.ditchWidth / 2;
const smooth = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

interface Piece { id: number; owner: Seat; mesh: THREE.Object3D }
/** A disc being carried by hand from one place to another. */
interface Carry { mesh: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; q0: THREE.Quaternion; t: number; delay: number; dur: number; lift: number; done?: () => void }
interface Run { play: Playback; ids: number[]; t: number; ev: number; slide: number; ruling: Ruling; seat: Seat; shooter: number; sim: SimResult; done: () => void; finish: () => void; settled: boolean; grade: ShotGrade; moment: Moment; told: number; moving: Map<number, { v: number; d: number }> }

export async function createScene(canvas: HTMLCanvasElement, opts: Partial<SceneOptions> = {}): Promise<GameScene> {
  const o: SceneOptions = { ...DEFAULTS, ...opts };
  const small = Math.min(screen.width || 9999, screen.height || 9999) < 600, coarse = matchMedia?.('(pointer: coarse)').matches ?? false;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: o.quality === 'low', powerPreference: 'high-performance', stencil: false });
  const one = oneLine(renderer.getContext() as WebGL2RenderingContext); if (!import.meta.env.DEV) renderer.debug.checkShaderErrors = false; // each of these questions makes the game stand still until the chip has answered
  /** Behind the loading screen nothing is drawn there and the canvas is off the page: Firefox shows nothing at all, no text and no bar, while a canvas has unfinished work. */
  let blind = false; const hide = (on: boolean) => { if (!one || blind === on) return; blind = on; canvas.style.display = on ? 'none' : ''; }; hide(true);
  /** What the player asked for; a graphics chip that cannot keep up starts on the light path anyway. */
  const pinned = /[?&]picture=high\b/.test(location.search), chip = pinned ? 'strong' : gpuClass(renderer); // ?picture=high: for screenshots, never steps down
  if (chip !== 'strong' && o.quality === 'high') o.quality = 'low';
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  smoothShadows(o.quality === 'low' ? 'low' : small ? 'phone' : 'fine'); renderer.shadowMap.autoUpdate = false; const shade = new Shade(Math.min(4096, renderer.capabilities.maxTextureSize)); // the shadow map is drawn when shade.ts says so
  const scene = new THREE.Scene(), view = new View(), lean = new Lean(), guides = new Guides(), marks = new Marks(guides.gain), lights = new Lights(guides.gain), twenty = new TwentyGlow(), fountain = new Fountain(guides.gain), tabletop = new Tabletop(); scene.add(guides.root, marks.root, lights.root, fountain.root, tabletop.root);
  view.reduced = o.reducedMotion;
  let post: Post | null = null;
  const subs: { [K in keyof SceneEvents]: Set<SceneEvents[K]> } = { shot: new Set(), pose: new Set(), sound: new Set() };
  const emit = <K extends keyof SceneEvents>(k: K, ...a: Parameters<SceneEvents[K]>) => { for (const f of subs[k]) safely(`listener:${k}`, () => (f as (...x: unknown[]) => void)(...a)); };

  let seat: Seat = 0, mine = false, nextId: number | null = null, boardNow: Disc[] = [], run: Run | null = null, spent = false /* the disc of this turn has been shot or lost, and the next turn has not come yet */, disposed = false, paused = false;
  let board: BoardView | null = null, room: RoomView | null = null, person: PersonView | null = null, hand: HandView | null = null;
  let oppAim: AimPreview | null = null, oppShown: AimPreview | null = null, tally: [number, number] = [0, 0], left: [number, number] = [8, 8], trayShown: [number, number] = [0, 0];
  const pieces = new Map<number, Piece>(), carries: Carry[] = [], ditch: Array<{ mesh: THREE.Object3D; ang: number }> = [];
  const tray: [THREE.Object3D[], THREE.Object3D[]] = [[], []], spare: [THREE.Object3D[], THREE.Object3D[]] = [[], []];
  let shooter: { mesh: THREE.Object3D; owner: Seat } | null = null;
  const discs = new THREE.Group(); scene.add(discs);
  /** Left or right, as this player hears it: -1 to 1. */
  const panOf = (x: number) => Math.max(-1, Math.min(1, (x * turn(seat)) / BOARD.surfaceR));
  const turn = (s: Seat) => (s === 0 ? 1 : -1);

  // --- discs ---------------------------------------------------------------------------------------------------------------
  const make = (owner: Seat) => { const m = board!.makeDisc(owner); m.traverse((c) => { c.castShadow = true; c.receiveShadow = true; }); discs.add(m); return m; };
  const drop = (m: THREE.Object3D) => { discs.remove(m); marks.off(m); const i = carries.findIndex((c) => c.mesh === m); if (i >= 0) carries.splice(i, 1); };
  const spinOf = (id: number) => (id * 2.399) % 6.283;
  function carry(mesh: THREE.Object3D, to: THREE.Vector3, delay = 0, dur = 0.55, lift = 0.05, done?: () => void) {
    const i = carries.findIndex((c) => c.mesh === mesh); if (i >= 0) carries.splice(i, 1);
    if (o.reducedMotion && delay) { dur = 0.01; lift = 0; } // marked first, then simply elsewhere
    else if (o.reducedMotion) { mesh.position.copy(to); mesh.quaternion.identity(); done?.(); return; }
    carries.push({ mesh, from: mesh.position.clone(), to, q0: mesh.quaternion.clone(), t: 0, delay, dur, lift, done });
  }

  /** Tray to the player's right, spare discs to the left, both turned to face the player. */
  const spot = (s: Seat, x: number, z: number, y: number) => new THREE.Vector3(x * turn(s), y, z * turn(s));
  const A = 0.86; // the tray follows the rim of the board
  const along = (i: number, side: 1 | -1, row = 0) => { const d = 0.0345, r = 0.455 + row * d, a = side * (A + (i - 1.5) * (d / r)); return [Math.sin(a) * r, Math.cos(a) * r] as const; };
  const traySpot = (s: Seat, i: number) => { const [x, z] = along(3 - (i % 4), 1, Math.floor(i / 4) % 2); return spot(s, x, z, TABLE + 0.0065 + TOP + Math.floor(i / 8) * DISC.h); };
  const spareSpot = (s: Seat, i: number) => { const [x, z] = along(1 + (i >> 2), -1); return spot(s, x, z, TABLE + TOP + (i % 4) * DISC.h); };
  const trays = new THREE.Group(); scene.add(trays); const armShade = new ArmShade(); scene.add(armShade.mesh);
  function buildTrays() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x3b2112, roughness: 0.42 }), felt = new THREE.MeshStandardMaterial({ color: 0x1d2a22, roughness: 1 });
    for (const s of [0, 1] as Seat[]) {
      const shape = (r0: number, r1: number, a0: number, a1: number) => { const sh = new THREE.Shape(); sh.absarc(0, 0, r1, a0, a1, false); sh.absarc(0, 0, r0, a1, a0, true); sh.closePath(); return sh; };
      const mid = -Math.PI / 2 + A, w = 0.158, r0 = 0.434, r1 = 0.511, outer = shape(r0, r1, mid - w, mid + w), inset = 0.0045, inner = shape(r0 + inset, r1 - inset, mid - w + 0.009, mid + w - 0.009);
      outer.holes.push(inner as unknown as THREE.Path);
      const g = new THREE.Group(), wall = new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: 0.011, bevelEnabled: true, bevelSize: 0.0009, bevelThickness: 0.0009, bevelSegments: 2, curveSegments: 40 }).rotateX(-Math.PI / 2), mat), base = new THREE.Mesh(new THREE.ExtrudeGeometry(inner, { depth: 0.0062, bevelEnabled: false, curveSegments: 40 }).rotateX(-Math.PI / 2), felt);
      for (const m of [wall, base]) { m.castShadow = m.receiveShadow = true; g.add(m); }
      g.position.y = TABLE; g.rotation.y = s === 0 ? 0 : Math.PI; g.visible = false; trays.add(g);
    }
  }
  /** An empty tray says nothing, so it waits under the board and slides out when its player's first twenty of the round comes. */
  const trayOut: [number, number] = [0, 0];
  function slideTrays(dt: number) {
    trays.children.forEach((g, s) => { const to = tray[s as Seat].length ? 1 : 0, u = (trayOut[s as Seat] = o.reducedMotion ? to : trayOut[s as Seat] + Math.sign(to - trayOut[s as Seat]) * Math.min(Math.abs(to - trayOut[s as Seat]), dt / 0.45)), in_ = -0.1 * (1 - smooth(u)) * turn(s as Seat); g.visible = u > 0; g.position.x = Math.sin(A) * in_; g.position.z = Math.cos(A) * in_; });
  }
  const slotAt = new THREE.Vector3(), UPRIGHT = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, 1), tiltQ = new THREE.Quaternion(), turnQ = new THREE.Quaternion();
  /** My own discs lie fanned out in my tray; his stay stacked beside the board. */
  function setSpare(s: Seat, i: number, m: THREE.Object3D) {
    if (s !== seat) { m.scale.setScalar(1); m.position.copy(spareSpot(s, i)); m.rotation.set(0, i * 1.7 + s, 0); m.visible = true; return; }
    const t = tabletop.slot(i, slotAt), k = turn(s), y = tabletop.trayTurn + (s === 0 ? 0 : Math.PI); if (i === 0) slotAt.y = tabletop.trayFloor + 0.0004 + TOP; tabletop.carry(slotAt); m.scale.setScalar(tabletop.carried); m.position.set(slotAt.x * k, slotAt.y, (slotAt.z + tabletop.traySlide) * k); m.visible = !tabletop.trayAway;
    m.quaternion.setFromAxisAngle(UPRIGHT, y).multiply(tiltQ.setFromAxisAngle(AHEAD, i === 0 ? 0 : t)).multiply(turnQ.setFromAxisAngle(UPRIGHT, i * 1.7));
  }
  tabletop.moved = () => spare[seat].forEach((m, i) => setSpare(seat, i, m));
  function syncTally(animate = false) {
    if (!board) return;
    for (const s of [0, 1] as Seat[]) {
      while (tray[s].length > tally[s]) drop(tray[s].pop()!);
      while (tray[s].length < tally[s]) { const m = make(s); m.position.copy(traySpot(s, tray[s].length)); tray[s].push(m); }
      const want = Math.max(0, left[s] - (shooter?.owner === s ? 1 : 0));
      while (spare[s].length > want) drop(spare[s].pop()!);
      while (spare[s].length < want) { const i = spare[s].length, m = make(s); setSpare(s, i, m); spare[s].push(m); }
    }
    trayShown = [...tally]; void animate; void trayShown;
  }
  function clearPieces() { for (const p of pieces.values()) drop(p.mesh); pieces.clear(); }
  function layOut(list: Disc[]) {
    if (!board) return;
    const keep = new Set(list.map((d) => d.id));
    for (const p of [...pieces.values()]) if (!keep.has(p.id)) { drop(p.mesh); pieces.delete(p.id); }
    for (const d of list) {
      let p = pieces.get(d.id); if (!p) { p = { id: d.id, owner: d.owner, mesh: make(d.owner) }; p.mesh.rotation.set(0, spinOf(d.id), 0); pieces.set(d.id, p); }
      p.mesh.position.set(d.x, TOP, d.z); const y = new THREE.Euler().setFromQuaternion(p.mesh.quaternion, 'YXZ').y; p.mesh.rotation.set(0, y, 0);
    }
  }
  function setShooter() {
    if (shooter) { drop(shooter.mesh); shooter = null; }
    if (!board || nextId === null || run) { syncTally(); return; }
    const owner: Seat = mine ? seat : seat === 0 ? 1 : 0; shooter = { mesh: make(owner), owner }; shooter.mesh.rotation.y = spinOf(nextId); takeT = mine ? 0 : -Math.min(1.2, person?.pause?.() ?? 0); hover = holding() ? FLOAT : 0; syncTally(); placeShooter();
  }
  /** Until it is set down a disc is in its player's hand, a little above the line. It gets there from beside the board, where the hand rests. */
  const FLOAT = 0.026, FROM = { x: 0.3, y: -0.012, z: 0.455 }, TAKE = 0.5; let hover = 0, hoverT = 0, landed = true, takeT = 0; const inHand = { x: 0, y: 0, z: 0 };
  const powder = tabletop.powder; let waxed = false, busyWas = false; const holding = () => nextId !== null && !run && !spent && (mine ? controls.stage === 'float' && !powder.job : (!oppAim || !!oppAim.hold));
  function floatDisc(dt: number) {
    const up = holding(); hoverT += dt; takeT += dt; if (takeT < 0 && (mine || !up)) takeT = 0; // his hands may still be busy with what I did; the turn itself waits for nobody
    if (up) { hover += (FLOAT + (o.reducedMotion ? 0 : Math.sin(hoverT * 2.6) * 0.0016) - hover) * (1 - Math.exp(-dt * 11)); landed = false; }
    else if (hover > 0) { hover = Math.max(0, hover - dt * (0.12 + (FLOAT - Math.min(FLOAT, hover)) * 9)); if (!hover && !landed) { landed = true; if (!run) emit('sound', { kind: 'down', speed: 0.3, pan: shooter ? panOf(shooter.mesh.position.x) : 0, feel: mine }); } }
  }
  function placeShooter() {
    if (!shooter) return;
    const pl = mine ? controls.shownPlace : oppShown?.place ?? 0, p = placePosition(shooter.owner, pl), k = turn(shooter.owner), u = o.reducedMotion ? 1 : smooth(takeT / TAKE) /* 0 below 0 */, h = mine && o.leftHanded ? -1 : 1;
    shooter.mesh.visible = takeT >= 0; inHand.x = FROM.x * h + (p.x * k - FROM.x * h) * u; inHand.z = FROM.z + (p.z * k - FROM.z) * u; inHand.y = FROM.y + (TOP + hover - FROM.y) * u + 0.035 * Math.sin(Math.PI * u); shooter.mesh.position.set(inHand.x * k, inHand.y, inHand.z * k); if (mine && powder.job === 'rub') { const q = powder.at; shooter.mesh.position.set(q.x * k * h, q.y, q.z * k); }
  }
  /** The dish and the heap are on the hand's other side; for a left-hander everything about the powder is mirrored with him. */
  const side = () => (o.leftHanded ? -1 : 1);
  function powdering(dt: number) {
    const f = side(), was = powder.job; const d = powder.dish.position, home = shooter && mine ? { x: inHand.x * f, y: inHand.y, z: inHand.z } : { x: 0.16, y: 0.03, z: 0.42 }; void d;
    const done = powder.update(dt, home); powder.heap.position.x = HEAP.x * f; powder.heap.scale.x = f; powder.dust.scale.x = f; if (done === 'rub' && shooter && mine) { waxed = true; }
    if (was === 'rub' && shooter && mine && powder.left < rubFrom) powder.coat(shooter.mesh);
    const free = view.kind === 'match' && !powder.job && !controls.loading && !controls.placing && view.pet < 0.2, set = (id: 'powder' | 'heap', on: boolean) => { if (on) tabletop.off.delete(id); else tabletop.off.add(id); };
    set('powder', free && powder.left < 3); set('heap', free && powder.left > 0 && !waxed && mine && nextId !== null && !run && !spent && !!shooter);
    const busy = !!powder.job && powder.scraping; if (busy) emit('sound', { kind: 'slide', speed: powder.job === 'rub' ? 0.22 : 0.05, pan: -0.5 * f }); else if (busyWas) emit('sound', { kind: 'slide', speed: 0, pan: 0 }); busyWas = busy;
  }
  let rubFrom = 0;
  const powderSay = () => (powder.job ? null : waxed ? 'powder.ready' : powder.left > 0 ? 'powder.rub' : null);
  /** Discs out of play lie in the ditch until the round is over, spaced so none overlap. */
  function toDitch(mesh: THREE.Object3D, ang: number, from: 'edge' | 'hand', delay = 0) {
    const gap = (2 * DISC.r + 0.002) / DITCH_R; let a = ang;
    for (let i = 0; i < 80; i++) { const t = ang + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * gap * 0.5; if (ditch.every((d) => Math.abs(Math.atan2(Math.sin(d.ang - t), Math.cos(d.ang - t))) >= gap)) { a = t; break; } }
    ditch.push({ mesh, ang: a }); const to = new THREE.Vector3(Math.sin(a) * DITCH_R, DITCH_Y, Math.cos(a) * DITCH_R);
    if (from === 'hand') carry(mesh, to, delay, 0.6, 0.06); else carry(mesh, to, 0, 0.18, 0);
  }

  // --- controls ------------------------------------------------------------------------------------------------------------
  const hint = new Hint(canvas.parentElement ?? document.body), meter = new Meter(canvas.parentElement ?? document.body);
  /** The power, curving round the disc where the screen shows it. */
  /** On a phone it curves round the Shoot button instead, with a mark where the last shot was let go. */
  let lastPull: number | null = null, felt = 0;
  function gauge(place: number, aim: number, power: number | null) {
    if (power === null) { meter.show(null); felt = 0; return; }
    if (controls.touch && !controls.byKeys) {
      const q = Math.floor(power * 4 + 1e-6); if (q > felt && controls.held) emit('sound', { kind: 'notch', speed: q / 4, pan: 0, feel: true }); felt = q; // each quarter can be felt
      meter.show(power, thumbDial(thumb.spot, o.leftHanded), lastPull); return;
    }
    const p = placePosition(seat, place), d = shotDir(seat, place, aim), c = view.project(p.x, DISC.h / 2, p.z), t = view.project(p.x + d.x * 0.03, DISC.h / 2, p.z + d.z * 0.03), e = view.project(p.x + DISC.r, DISC.h / 2, p.z);
    meter.show(power, dial(c.x, c.y, { x: t.x - c.x, y: t.y - c.y }, Math.abs(e.x - c.x), canvas.clientWidth, o.leftHanded));
  }
  const controls: Controls = new Controls({ canvas, view, lean, seat: () => seat, board: () => boardNow, options: () => o, nothing: () => hint.bump(),
    ready: () => !powder.job && mine && nextId !== null && !run && !spent && !!board && view.kind === 'match' && !view.scripted,
    shoot: (s) => { const f = side(); guides.aim(seat, s.place, s.aim); gauge(s.place, s.aim, pullFor(s.power)); lastPull = pullFor(s.power); // what fades out, and where the finger goes, is the shot itself
      safely('hand.flick', () => { hand?.setAim({ place: s.place * f, aim: s.aim * f, drag: pullFor(s.power) }); hand?.flick(); }); emit('sound', { kind: 'flick', speed: powerToSpeed(s.power), pan: shooter ? panOf(shooter.mesh.position.x) : 0, feel: true }); sendPose(true, null); emit('shot', waxed ? { ...s, wax: true } : s); } });
  const thumb = new ThumbButton(canvas.parentElement ?? document.body, fresh(`${import.meta.env.BASE_URL}textures/board/maple-surface.lo.webp`), { hold: (t) => { view.hurry(); return controls.hold(t); }, letGo: (t) => controls.letUp(t), takeBack: () => controls.takeBack() });

  let poseAt = 0, poseKey = '', handKey = '';
  const myAim = (): AimPreview | null => (mine && nextId !== null && !run && !spent ? { place: controls.place, aim: controls.aim, drag: controls.power ?? 0, ...(controls.stage === 'float' ? { hold: true } : {}) } : null);
  function sendPose(force = false, a = myAim()) {
    const now = performance.now(); if (!force && now - poseAt < 1000 / 15) return;
    const p = lean.pose, key = [p.side, p.forward, p.rise, p.yaw, a?.place ?? 9, a?.aim ?? 9, a?.drag ?? 9, a?.hold ? 1 : 0].map((v) => v.toFixed(3)).join(); if (!force && key === poseKey) return;
    poseKey = key; poseAt = now; emit('pose', { ...p }, a);
  }

  // --- playback ------------------------------------------------------------------------------------------------------------
  const dp: DiscPose = { x: 0, y: 0, z: 0, spin: 0, sx: 0, sz: 0 }, qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ax = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  /** When the outcome is plain: a disc dropping in the hole says it at once, anything else has to come to rest first. */
  const tellAt = (sim: SimResult, ruling: Ruling) => { if (!ruling.valid || !(ruling.twenties[0] + ruling.twenties[1])) return Infinity; const h = sim.events.filter((e) => e.kind === 'hole').pop(); return h ? h.t + 0.22 : Infinity; };
  function tell(r: Run) {
    if (r.told === -1) return; r.told = -1; if (r.ruling.twenties[0] + r.ruling.twenties[1]) { const won = r.ruling.twenties[seat] > 0 && !o.reducedMotion; twenty.start(won); if (won) fountain.start(); } // the ruling's count, so a disc sunk on a bad shot gets no light. The fountain is for your own twenties only
    safely('person.feel', () => (person?.feel ? person.feel(r.moment) : person?.reactToShot?.(r.grade, r.seat !== seat)));
    if (r.grade.twenty) safely('room.cue', () => room?.cue('twenty')); else if (r.grade.label === 'blunder' || r.grade.nearMiss) safely('room.cue', () => room?.cue('miss'));
    const mineWas = r.seat === seat; if (r.grade.twenty || r.grade.takeouts > 1) film?.react(mineWas ? 'happy' : 'sad'); else if (mineWas && r.grade.label === 'blunder') film?.react('sad');
  }
  /** 0..1: a slow disc creeping at the hole, or one about to stop across a line. */
  let tension = 0;
  function suspense(r: Run | null, dt: number) {
    let want = 0;
    if (r) for (const id of r.ids) {
      const p = pieces.get(id); if (!p || p.mesh.position.y < TOP - 0.001) continue; const d = Math.hypot(p.mesh.position.x, p.mesh.position.z), was = r.moving.get(id);
      const v = was && dt > 0 ? Math.hypot(p.mesh.position.x - was.v, p.mesh.position.z - was.d) / dt : 0; r.moving.set(id, { v: p.mesh.position.x, d: p.mesh.position.z }); if (v < 0.004) continue;
      const before = was ? Math.hypot(was.v, was.d) : d, near = Math.exp(-((d / 0.075) ** 2)), slow = 1 - smooth((v - 0.12) / 0.75);
      if (d < before) want = Math.max(want, near * (0.35 + 0.65 * slow));
      const line = Math.min(...[BOARD.line15R, BOARD.line10R, BOARD.outerLineR].map((l) => Math.abs(d + DISC.r - l))); want = Math.max(want, 0.7 * (1 - smooth(line / 0.012)) * (1 - smooth((v - 0.03) / 0.22)));
    }
    tension += (want - tension) * (1 - Math.exp(-dt * (want > tension ? 12 : 3))); if (tension < 0.003 && !want) tension = 0;
    safely('person.anticipate', () => person?.anticipate?.(tension));
  }
  function pump(r: Run, dt: number) {
    // The first picture after release follows whatever time the calculation took; the disc must not leap because of it.
    r.t += r.t <= 0 ? Math.min(dt, 1 / 60) : dt; const t = Math.min(r.t, r.play.length); let top = 0, tx = 0;
    for (const id of r.ids) {
      const p = pieces.get(id); if (!p || !r.play.pose(id, t, dp)) continue;
      const v = Math.hypot(dp.x - p.mesh.position.x, dp.z - p.mesh.position.z) / Math.max(dt, 1e-3); if (v > top && v < 8) { top = v; tx = dp.x; }
      ax.set(-dp.sx, 1, -dp.sz).normalize(); p.mesh.position.set(dp.x, dp.y, dp.z).addScaledVector(ax, TOP); qa.setFromUnitVectors(UP, ax); qb.setFromAxisAngle(UP, spinOf(id) + dp.spin); p.mesh.quaternion.multiplyQuaternions(qa, qb);
    }
    const pan = panOf, felt = r.seat === seat && r.ruling.valid && r.ruling.twenties[seat] > 0, first = r.sim.events[r.ev]?.t ?? 0;
    for (const e = r.sim.events; r.ev < e.length && e[r.ev]!.t <= t; r.ev++) { const q = e[r.ev]!; emit('sound', { kind: q.kind, speed: q.speed, pan: pan(q.x), after: Math.min(0.04, q.t - first), feel: felt && q.kind === 'hole' }); }
    r.slide += dt; if (r.slide > 0.05) { r.slide = 0; emit('sound', { kind: 'slide', speed: t < r.play.length - 0.2 && top > 0.02 ? top : 0, pan: pan(tx) }); }
    suspense(r, dt); if (r.told !== -1 && r.t >= r.told) tell(r);
    if (r.t >= r.play.length) settle(r, true);
  }
  /** Seconds for which the discs that a ruling takes off are marked where they lie. */
  const MARK = 0.85;
  function settle(r: Run, animate: boolean) {
    if (r.settled) return; r.settled = true; run = null; if (animate) tell(r);
    emit('sound', { kind: 'slide', speed: 0, pan: 0 });
    const keep = new Set(r.ruling.board.map((d) => d.id)); let wait = 0; const credit: [number, number] = [...r.ruling.twenties];
    for (const id of r.ids) { const p = pieces.get(id); if (p) powder.wipe(p.mesh); }
    for (const id of r.ids) {
      const p = pieces.get(id); if (!p || keep.has(id)) continue; pieces.delete(id);
      if (!animate) { drop(p.mesh); continue; }
      const pos = p.mesh.position, ang = Math.atan2(pos.x, pos.z);
      if (r.sim.sunk.includes(id) && credit[p.owner] > 0) { credit[p.owner]--; const i = tray[p.owner].length; tray[p.owner].push(p.mesh); carry(p.mesh, traySpot(p.owner, i), 0.35 + wait, 0.8, 0.09); tally[p.owner] = Math.max(tally[p.owner], i + 1); wait += 0.15; }
      else if (inDitch(pos.x, pos.z)) toDitch(p.mesh, ang, 'edge');
      // Taken off by the ruling: first it is shown which ones, then they go.
      else { marks.on(p.mesh); toDitch(p.mesh, ang, 'hand', MARK + Math.min(0.24, wait)); wait += 0.12; }
    }
    layOut(r.ruling.board); boardNow = r.ruling.board; guides.setBlocks(boardNow, seat);
    const pause = animate && wait > 0 && r.ruling.valid ? 620 : 0; /* after a bad shot game/table.ts says who has to wait */ if (pause) setTimeout(r.done, pause); else r.done();
  }

  // --- resize and resolution -----------------------------------------------------------------------------------------------
  let avg = 1000 / 60, cw = 0, ch = 0; const phone = small || coarse;
  /** What is drawn, and how often: pace.ts decides, this carries it out. */
  let pace = plan();
  function plan() { const l = ladder(o.quality === 'high', Math.min(devicePixelRatio || 1, 2) > 1.3); return new Pace(l.levels, l.last60, phone && o.quality === 'high' && !pinned ? 2 : 0, phone); }
  // A laptop on its battery draws no more often than 60 times a second.
  void (navigator as { getBattery?(): Promise<{ charging: boolean; onchargingchange: (() => void) | null }> }).getBattery?.().then((b) => { const f = () => { onBattery = !b.charging; pace.save = phone || onBattery; }; b.onchargingchange = f; f(); }, () => {}); let onBattery = false;
  function resize(force = false) {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; if (!force && w === cw && h === ch) return; cw = w; ch = h; const scale = pace.now.scale;
    const cap = o.quality === 'low' ? (small ? 1.75 : 1.25) : small ? 2 : 1.75, full = Math.min(devicePixelRatio || 1, cap), least = Math.min(full, chip === 'software' ? 0.6 : 0.8), pr = Math.max(least, full * scale);
    view.resize(w, h); fit = post ? { w, h, pr: full, share: (pr / full) * (phone && !pinned ? budget(w * full, h * full) : 1) } : { w, h, pr, share: 1 };
  }
  /** A canvas that changes its size goes black until something is drawn: so it is only ever done right before a picture, never after one. */
  let fit: { w: number; h: number; pr: number; share: number } | null = null;
  function refit() { if (!fit) return; const { w, h, pr, share } = fit; fit = null; if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr) || renderer.getPixelRatio() !== pr) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); } post?.setSize(Math.floor(w * pr), Math.floor(h * pr), share); }
  /** Even pictures first, sharpness second. Never changes while a disc is held or on its way, so a flick is never interrupted by it. */
  function tune(ms: number) {
    if (pinned || document.hidden || ms > 5000 || [...kept.values()].some((k) => !k.view)) return; // building a room says nothing about how fast this machine draws
    // Long gaps with next to no work in them: the browser is holding a covered or background window back. That is not a slow machine.
    if (chip !== 'software' && busy < 100 && (ms > 400 || (ms > 40 && !document.hasFocus()))) { stalls = 0; return; } // covered or in the background: the browser holds the frames back, not the machine
    // Far too slow is dealt with at once, not after a polite average: everything optional goes.
    if (ms > 250) { if (++stalls >= 3 && !controls.aiming) { stalls = 0; shed(); } return; } if (ms < 120) stalls = 0;
    avg += (ms - avg) * 0.05; if (pace.note(ms, controls.aiming || !!run || (view.kind === 'match' && view.moving))) use();
  }
  let stalls = 0;
  /** The step that pace.ts has chosen. */
  function use() { const l = pace.now; if (l.post && !post) post = new Post(renderer, phone); else if (!l.post && post) { post.dispose(); post = null; } if (post) post.parts = l; resize(true); }
  function shed() { if (!post) shade.slow = true; pace.shed(); use(); }
  function setQuality() { shade.slow = false; pace = plan(); pace.save = phone || onBattery; use(); }

  // --- frame ---------------------------------------------------------------------------------------------------------------
  const look = new THREE.Vector3(); /** time the one across has not lived yet */ let owed = 0; let away = false, frames = 0, busy = 0;
  function step(dt: number) {
    const peer = controls.peer; controls.engage(mine && nextId !== null && !!board); controls.update(dt);
    if (controls.close && !controls.aiming && !run) { lean.set(peer.pose()); view.look = peer.look(); }
    const p = lean.update(dt);
    view.play = { mine, id: nextId, running: !!run, spent, power: (oppAim?.drag ?? 0) > 0.01, loading: controls.loading, remark: !!run && (run.grade.twenty || run.grade.nearMiss || run.grade.label === 'brilliant' || run.moment.much >= 0.75) };
    view.update(dt, p);
    if (oppAim) { if (!oppShown) oppShown = { ...oppAim, ...(oppAim.hold ? { place: 0 } : {}) }; else { const k = 1 - Math.exp(-dt * 14); oppShown.place += (oppAim.place - oppShown.place) * k; oppShown.aim += (oppAim.aim - oppShown.aim) * k; oppShown.drag += (oppAim.drag - oppShown.drag) * k; } } else oppShown = null;
    powdering(dt); floatDisc(dt); placeShooter();
    const my = mine && nextId !== null && !run && !spent && !!board, show = my && view.kind === 'match';
    guides.show(show && controls.stage === 'float', show && (controls.stage === 'armed' || controls.aiming), controls.stage === 'float' || controls.hover === 'arc' || controls.placing);
    hint.show(show && !o.briefHints && view.pet < 0.2 ? (controls.loading || controls.placing ? null : powderSay()) ?? controls.say : null, o.leftHanded);
    thumb.show(show && controls.touch && !controls.byKeys && !o.realFlick && !powder.job && view.pet < 0.2, canvas.clientWidth, canvas.clientHeight, o.leftHanded);
    if (my) guides.aim(seat, controls.shownPlace, controls.aim); gauge(controls.shownPlace, controls.aim, show && controls.aiming && !controls.swipe.active ? controls.power ?? 0 : null);
    guides.gain.value = 1 / Math.max(0.05, room?.exposure ?? 1); guides.update(dt); marks.update(dt, o.reducedMotion); lights.update(dt, o.reducedMotion); fountain.update(dt, o.quality === 'low'); board?.setDull?.(view.overhead); { const l = room?.root.getObjectByName('over-board'), on = view.overhead < 0.001; if (l && l.visible !== on) l.visible = on; } /* the eyes go where the lamp hangs */ board?.setHand?.(palm); board?.setTwenty?.(twenty.update(dt, o.reducedMotion) * guides.gain.value); slideTrays(dt);
    const beat = run && run.seat === seat && run.t <= 0 ? Math.min(dt, 1 / 60) : dt; // finger and disc keep the same time until they meet
    if (run) pump(run, dt); else if (tension > 0) suspense(null, dt);
    for (const c of [...carries]) {
      c.t += dt; const u = smooth((c.t - c.delay) / c.dur); if (c.t < c.delay) continue; marks.off(c.mesh);
      c.mesh.position.lerpVectors(c.from, c.to, u); c.mesh.position.y += Math.sin(u * Math.PI) * c.lift; c.mesh.quaternion.copy(c.q0).slerp(qa.setFromAxisAngle(UP, new THREE.Euler().setFromQuaternion(c.q0, 'YXZ').y), u);
      if (c.t >= c.delay + c.dur) { carries.splice(carries.indexOf(c), 1); c.done?.(); }
    }
    // The hand carries the disc until it is down, rests while I look around, and comes back behind the disc to shoot.
    const hs = o.leftHanded ? -1 : 1, a = my && !powder.job && (controls.aiming || controls.stage === 'armed') ? { place: controls.shownPlace * hs, aim: controls.aim * hs, drag: controls.power ?? 0 } : null, hk = a ? `${a.place.toFixed(4)},${a.aim.toFixed(4)},${a.drag.toFixed(3)}` : '';
    if (hk !== handKey) { handKey = hk; safely('hand', () => hand?.setAim(a)); /* null lets a flick finish before the hand goes back */ }
    const carried = shooter && takeT >= 0 && (holding() || hover > 0) ? inHand : null; safely('hand.carry', () => { hand?.setPinch?.(powder.job === 'pour' ? powder.grip : null); hand?.setCarry(powder.job ? powder.at : mine && carried ? { x: carried.x * hs, y: carried.y, z: carried.z } : null); person?.setCarry(!mine ? carried : null); });
    safely('dog', () => petting(dt));
    safely('hand.update', () => {
      if (!hand) return; if (view.apart !== away) { away = view.apart; hand.root.visible = !away; } const m = o.leftHanded ? -1 : 1; if (hand.root.scale.x !== m) { hand.root.scale.x = m; handKey = '?'; }
      if (away && !a && !carried && !powder.job && !run) return; /* nobody sees it */ const h = hand as HandView & { setLean?(p: Pose): void; }, p = lean.pose; h.setLean?.(m < 0 ? { ...p, side: -p.side, yaw: -p.yaw } : p); h.update(beat); });
    safely('person', () => { if (!person) return; person.setAim(!mine && nextId !== null && !run && !carried && takeT >= 0 && oppAim ? oppShown : null); person.lookAt(!run && shooter && !mine && takeT >= 0 ? look.copy(shooter.mesh.position) : null); const idle = phone && (mine || nextId === null) && !carried; if (idle && !owed) { owed = dt; return; } /* on a phone somebody who only sits there is worked out for every other picture */ const due = dt + owed; owed = 0;
      person.setStill?.(o.reducedMotion); person.watch?.(allDiscs(), view.kind === 'match' && view.overhead < 0.05 && view.pet < 0.05 ? view.cam.position : null); person.update(due); });
    safely('room', () => room?.update(dt, { calm: controls.aiming, gags: o.gags, still: o.reducedMotion, soon: !!run || spent }));
    if (view.kind === 'match') sendPose(); safely('tabletop', () => { tabletop.still = o.reducedMotion; tabletop.update(dt, view, cw || innerWidth, ch || innerHeight, o.leftHanded); });
  }
  const seen: Seen[] = [];
  /** What he can follow: the discs on the board, and mine while I set it down. */
  function allDiscs() { let n = 0; const add = (id: number, m: THREE.Vector3) => { const q = (seen[n++] ??= { id: 0, x: 0, y: 0, z: 0 }); q.id = id; q.x = m.x; q.y = m.y; q.z = m.z; }; for (const p of pieces.values()) add(p.id, p.mesh.position); if (!run && mine && shooter && nextId !== null) add(nextId, shooter.mesh.position); seen.length = n; return seen; }
  function draw() { refit(); scene.updateMatrixWorld(); armShade.update(); if (shade.look(scene, renderer.shadowMap.needsUpdate)) renderer.shadowMap.needsUpdate = true; scene.matrixWorldAutoUpdate = false; /* once is enough */ renderer.info.reset(); renderer.toneMappingExposure = room?.exposure ?? 1; if (post) post.glow = (glassLight.uGlass.value as THREE.Vector4).x * 0.09; if (post) post.render(scene, view.cam, o.reducedMotion, room?.root ?? null); else { renderer.setRenderTarget(null); renderer.render(scene, view.cam); } scene.matrixWorldAutoUpdate = true; frames++; }
  /** For the readout: what pace.ts has chosen, in a few words. */
  function how() { const l = pace.now, d = post?.did; return `scale ${l.scale.toFixed(2)}, step ${pace.level}, aim ${Math.round(1000 / pace.goal)} of ${Math.round(1000 / pace.beat)}${d ? `, room ${d.way}` : ''}`; }
  const speed = wanted(location.search) ? new Speed(canvas.parentElement ?? document.body, renderer, () => filmStarts.n, () => `${o.quality}${post ? '' : ' light'}, ${how()}`) : null;
  let last = performance.now(), raf = 0, restUntil = 0, drew = false, was = false;
  function tick(now: number) {
    if (disposed) return; raf = requestAnimationFrame(tick); if (paused) { last = now; return; } if (!pace.due(now)) return;
    const ms = Math.max(0, now - last); last = now; const t0 = performance.now(); resize(); step(Math.min(0.1, ms / 1000));
    // A machine that needs a quarter of a second for a picture gets as long again for clicks and keys before the next one.
    if (!document.hidden && now >= restUntil && !blind) { speed?.begin(); draw(); speed?.end(now, performance.now() - t0, view.kind === 'match' && view.moving); liftVeil(); drew = true; } else drew = false;
    busy = performance.now() - t0; if (was && ms > 120) restUntil = now + Math.min(ms, 700); if (was) tune(ms); was = drew;
  }
  // A hidden tab gets no animation frames; the game must still move on so an online match never stalls behind it.
  const idle = setInterval(() => { if (document.hidden && !paused && !disposed) { const now = performance.now(), dt = (now - last) / 1000; last = now; for (let left = Math.min(dt, 3); left > 0; left -= 0.1) step(Math.min(0.1, left)); } }, 400);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), TABLE_TOP = -0.052, TABLE_EDGE = 0.585; let hoverAt = 0;
  /** Is this spot of the screen on the dog? */
  function onDog(e: PointerEvent): boolean {
    if (!film || view.kind === 'boards' || view.overTo || controls.loading || controls.placing) return false; const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(ndc, view.cam); const O = ray.ray.origin, Dn = ray.ray.direction, tt = (TABLE_TOP - O.y) / Dn.y; if (tt > 0 && Math.max(Math.abs(O.x + Dn.x * tt), Math.abs(O.z + Dn.z * tt)) < TABLE_EDGE) return false; // the table hides that part of him
    return film.covers(ndc.x, ndc.y, view.cam);
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (film?.active) { // on him: keep going. Anywhere else: enough
      e.stopImmediatePropagation(); const r = canvas.getBoundingClientRect(), on = film.covers(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, view.cam); if (on) api.pet(); else { petWish = 0; film.stop(); } return;
    }
    if (e.button === 0 && onDog(e)) { e.stopImmediatePropagation(); api.pet(); } else view.hurry(); }, { capture: true });
  const hurried = (e: KeyboardEvent) => { if (/^( |Enter|Arrow.*|[adAD])$/.test(e.key) && (e.target === document.body || e.target === canvas)) view.hurry(); }; addEventListener('keydown', hurried, { capture: true });
  // At the table the disc, the arrow and the hand show where the mouse is: no pointer over the game, except on the dog, who can be petted. The things to press have their own.
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons || e.timeStamp - hoverAt <= 70) return; hoverAt = e.timeStamp; const dog = onDog(e); canvas.classList.toggle('bare', view.kind === 'match' && !dog); if (dog || !mine || view.kind !== 'match') canvas.style.cursor = dog ? 'pointer' : 'default'; });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());

  // --- parts ---------------------------------------------------------------------------------------------------------------
  const kept = new Map<EnvironmentId, Kept>();
  let roomIn = () => {}; const firstRoom = new Promise<void>((ok) => { roomIn = ok; });
  let roomAsk = 0, wantSkin: SkinId = 'pond';
  let discWish: [DiscId, DiscId] = ['board', 'board']; let discTurn = false;
  async function putBoard(skin: SkinId) { const b = await loadBoard(skin, o.quality); if (disposed) { b.dispose(); return; } board = b; b.setDiscs?.(discWish, seat, discTurn); b.setClear?.(o.clearPieces); scene.add(b.root); buildTrays(); layOut(boardNow); guides.setBlocks(boardNow, seat); syncTally(); setShooter(); performance.mark?.('crok:board'); }
  /** The man and the player's hand carry their own soft light: match it to the room and to the side of the table they sit on. */
  let roomEnv: EnvironmentId = 'bar';
  function lightPeople(): void {
    type Lit = { light?: { room?(env: string, far: boolean): void } };
    safely('person.light', () => (person as Lit | null)?.light?.room?.(roomEnv, seat === 0));
    safely('hand.light', () => (hand as Lit | null)?.light?.room?.(roomEnv, seat === 1));
  }
  /**
   * Rooms stay in memory once built, so changing between them is a cross-fade and not a wait. A machine with a real graphics chip builds the
   * others in the quiet moments on the menu; a phone keeps the last two.
   */
  const roomy = chip === 'strong' && !small && !coarse && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) >= 8, KEEP = roomy ? 5 : 2;
  function prepare(env: EnvironmentId, urgent: boolean): Kept {
    const old = kept.get(env); if (old && !old.stale) { old.urgent ||= urgent; return old; }
    const k: Kept = { made: null!, view: null, urgent, used: performance.now(), stale: false };
    k.made = (async () => {
      const r = await loadRoom(env, o.quality, renderer); if (disposed) return r; performance.mark?.(`crok:${env}:built`);
      if ((r as { standIn?: boolean }).standIn) k.stale = true; // try again next time
      await Promise.race([(r as RoomView & { complete?(): Promise<void> }).complete?.(), nap(60_000)]); if (disposed) return r; /* nobody walks into a room that is already on screen */ performance.mark?.(`crok:${env}:whole`);
      await warm(r.root, r, () => k.urgent); await warm(fountain.root, r, () => k.urgent); k.view = r; performance.mark?.(`crok:${env}:warm`); return r;
    })();
    k.made.catch(() => { if (kept.get(env) === k) kept.delete(env); }); kept.set(env, k); return k;
  }
  function trim() {
    const spareRooms = [...kept].filter(([, k]) => k.view && k.view !== room).sort((a, b) => a[1].used - b[1].used);
    for (const [e, k] of spareRooms) if (k.stale || kept.size > KEEP) { kept.delete(e); safely('room.dispose', () => k.view!.dispose()); }
  }
  const nap = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)), quiet = () => view.kind !== 'match' && !document.hidden;
  async function putRoom(env: EnvironmentId) {
    const ask = ++roomAsk; let r: RoomView | null = null;
    const k = prepare(env, true); r = await k.made;
    if (ask !== roomAsk || disposed) return; // still kept, for when it is wanted
    k.used = performance.now(); useRoom(r); roomEnv = env; film?.light(env); lightPeople(); roomIn(); trim();
  }
  /**
   * Shaders are built ahead of time, one material per turn of the event loop, for the same target they will be drawn to: a tap or a click never waits
   * behind the whole room. One thing at a time, so the room and the man do not pile up.
   */
  let line: Promise<void> = Promise.resolve();
  const breathe = () => new Promise<void>((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => ok(); c.port2.postMessage(0); });
  function warm(root: THREE.Object3D, as?: RoomView, urgent: () => boolean = () => true, all = false): Promise<void> {
    const PATIENCE = one ? 240_000 : 25_000, job = async () => {
      const seen = new Set<unknown>(), list: THREE.Object3D[] = []; const gather = (g: THREE.Object3D | undefined) => g?.traverse((x) => { const m = (x as THREE.Mesh).material; if (!m) return; const g = (x as THREE.Mesh).geometry, k = `${[m].flat().map((q) => q.uuid).join()} ${(x as THREE.SkinnedMesh).isSkinnedMesh} ${(x as THREE.InstancedMesh).isInstancedMesh} ${!!g?.attributes.color} ${!!g?.attributes.tangent}`; /* a material that dresses both a limb and a stiff part has a program for each */ if (!seen.has(k)) { seen.add(k); list.push(x); } });
      gather(root); if (as) for (const g of [board?.root, trays, discs, tabletop.root, person?.root, hand?.root]) gather(g); // the table set is lit by the new room's lamps too
      let until = performance.now() + PATIENCE;
      for (const x of list) {
        while (!urgent() && !disposed && !quiet()) { await nap(300); until = performance.now() + PATIENCE; }
        if (disposed || performance.now() > until) return;
        // Three wants a tree; it gets the lights of the whole newcomer and one mesh of it.
        const part = { traverseVisible: (f: (q: THREE.Object3D) => void) => { if (!all) root.traverseVisible(f); }, traverse: (f: (q: THREE.Object3D) => void) => f(x) } as unknown as THREE.Object3D;
        // As it will be once the newcomer stands alone: the present room's lamps would give every shader the wrong count of lights.
        const now = as && room && room !== as ? room.root : null, env = scene.environment; if (now) now.visible = false; if (as) scene.environment = as.environment;
        const tm = renderer.toneMapping; if (post) { renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(post.hdr); }
        try { renderer.compile(part, view.cam, scene); } catch (e) { console.warn('[game] warm-up', e); return; } finally { renderer.toneMapping = tm; renderer.setRenderTarget(null); if (now) now.visible = true; scene.environment = env; }
        if (one?.left) await one.drain(); if (urgent()) await breathe(); else await nap(24);
      }
      // The pictures go up one at a time as well. Left to the first picture with the newcomer in it, all of them at once made the game stand still for half a second.
      for (const x of list) for (const t of [...[(x as THREE.Mesh).material].flat().flatMap((m) => Object.values(m)), ...((root.userData['textures'] as unknown[] | undefined) ?? [])]) if ((t as THREE.Texture | null)?.isTexture && (t as THREE.Texture).image && !(t as THREE.Texture).isRenderTargetTexture && !seen.has(t)) {
        if (disposed) return; seen.add(t); try { renderer.initTexture(t as THREE.Texture); } catch { /* it goes up with the first picture instead */ } if (urgent()) await breathe(); else await nap(24);
      }
    };
    if (!urgent()) return job(); // in the background, beside whatever is wanted now
    return (line = line.then(job, job));
  }
  function useRoom(r: RoomView) {
    if (room === r) return;
    if (room) { const old = room; if (frames && !paused && !blind) crossFade(); scene.remove(old.root); if (![...kept.values()].some((k) => k.view === old)) safely('room.dispose', () => old.dispose()); }
    room = r; scene.add(r.root); scene.environment = r.environment; scene.environmentIntensity = (r as { reflect?: number }).reflect ?? 1; scene.background = r.background;
  }
  /** The last picture of the old room lies over the new one and fades away. */
  let veil: HTMLCanvasElement | null = null, veilWait = 0;
  function crossFade() {
    veil?.remove(); const v = document.createElement('canvas'), c = renderer.domElement; v.width = c.width; v.height = c.height;
    v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transition:opacity .7s ease;opacity:1;z-index:0'; v.setAttribute('aria-hidden', 'true');
    draw(); v.getContext('2d')?.drawImage(c, 0, 0); canvas.after(v); veil = v; veilWait = 2;
  }
  function liftVeil() { if (!veil || --veilWait > 0) return; const v = veil; veil = null; v.style.opacity = '0'; setTimeout(() => v.remove(), 800); }
  /** Is anybody sitting there? Remembered for when he is not loaded yet. */
  let here = false;
  /** What of my hand shades the board: bones and sizes. */
  const PALM = [['hand_r', 0.026], ['middle_01_r', 0.028], ['index_04_r', 0.009], ['thumb_04_r', 0.01]] as const; let palm: { o: THREE.Object3D; r: number }[] = [];
  let who: WhoId = o.who ?? 'ray', sitting: WhoId | null = null, asLast: { pose?: Pose; mood?: Mood } = {};
  /** Everybody is fetched once and kept: whoever gets up may be asked back. */
  const crew = new Map<WhoId, Promise<PersonView>>();
  function meet(id: WhoId): Promise<PersonView> { let p = crew.get(id); if (!p) { p = loadOpponent(o.quality, id); crew.set(id, p); void p.then((x) => { if (disposed) x.dispose(); else if (partStatus['people.createOpponent'] !== 'real') crew.delete(id); }); } return p; }
  interface Coming { id: WhoId; done: Promise<void> }
  let coming = null as Coming | null;
  function seatPerson(id: WhoId): Promise<void> {
    who = id; if (coming?.id === id) return coming.done; if (sitting === id) { coming = null; return Promise.resolve(); }
    const mine: Coming = { id, done: Promise.resolve() }; coming = mine; mine.done = (async () => {
      const p = await meet(id); if (!disposed && coming === mine) await warm(p.root); if (disposed || coming !== mine) return;
      coming = null; if (person && person !== p) scene.remove(person.root); person = p; sitting = id; view.tall = (p as PersonView & { crown?: number }).crown ?? 0.6; if (asLast.pose) p.setPose(clampPose(asLast.pose)); if (asLast.mood) p.setMood(asLast.mood); p.root.visible = here; scene.add(p.root); armShade.set('his', p.root); facing(); renderer.shadowMap.needsUpdate = true;
    })(); return mine.done;
  }
  /** Only the player's own hand. The chair across stays empty until somebody has been chosen: seatPerson. */
  async function putHand() {
    await Promise.race([firstRoom, nap(60_000)]);
    const h = await loadHand(o.quality); if (disposed) { h.dispose(); return; } arms.set('', Promise.resolve(h));
    await warm(h.root); if (disposed || (hand && armOf)) return; takeArm(h);
  }
  /** Arms are kept like the people are. '' is the one in the sweatshirt. */
  const arms = new Map<WhoId | '', Promise<HandView>>(); let armOf: WhoId | '' = '';
  /** Whose arm the player looks down on: the character he plays as, or null for the plain one. */
  async function wearArm(id: WhoId | null): Promise<void> {
    const key = armOf = id ?? ''; let p = arms.get(key); if (!p) { if (!key) return; /* it is on its way */ p = loadHand(o.quality, key); arms.set(key, p); }
    const h = await p; if (disposed) { h.dispose(); return; } if (partStatus['people.createHand'] !== 'real') { arms.delete(key); return; } if (h === hand) return;
    await warm(h.root); if (!disposed && armOf === key) takeArm(h);
  }
  function takeArm(h: HandView): void {
    if (hand && hand !== h) { hand.setAim(null); hand.setCarry(null); scene.remove(hand.root); h.root.visible = hand.root.visible; } hand = h; palm = PALM.flatMap(([n, r]) => { const b = h.root.getObjectByName(n); return b ? [{ o: b, r }] : []; }); scene.add(h.root); armShade.set('mine', h.root, ['r']); handKey = '?'; facing();
  }
  /** Exactly half a turn apart about the centre hole. Nothing else ever turns or moves a chair, a person or the camera's seat. */
  function facing() { view.seat = seat; tabletop.seat = seat; for (const s of [0, 1] as Seat[]) spare[s].forEach((m, i) => setSpare(s, i, m)); guides.setSeat(seat); if (hand) hand.root.rotation.y = seat === 0 ? 0 : Math.PI; if (person) person.root.rotation.y = seat === 0 ? Math.PI : 0; lightPeople(); }

  // --- the dog -------------------------------------------------------------------------------------------------------------
  /** Filmed, always: people/petfilm.ts. petWish: seconds for which somebody still waits to pet him, while the film is on its way. */
  let film: PetFilm | null = null, petWas = false, petWish = 0; const petAnchor = new THREE.Matrix4();
  async function putDog() {
    await Promise.race([firstRoom, nap(60_000)]); if (disposed) return; const f = new PetFilm(import.meta.env.BASE_URL); f.light(roomEnv ?? 'bar'); await Promise.race([f.still, nap(8000)]);
    if (disposed) { f.dispose(); return; } film = f; scene.add(f.root, f.shade); void Promise.resolve().then(() => api.hand).then(() => nap(8000)).then(() => { if (!disposed) f.fetch(); }); /* the rest of his film: not before the game itself has all it needs, or as soon as somebody wants to pet him */ await warm(f.root);
  }
  /** How far the eyes have turned when the hand comes. */
  const PET_IN = 0.9;
  /** Where the eyes rest meanwhile: the film was made from exactly there. */
  const PET_AIM = { x: 0.85, y: -0.0874, z: 0.4587 };
  function petting(dt: number) {
    if (!film) return; const m = o.leftHanded ? -1 : 1; view.petOut = roomEnv === 'cottage' ? 0.08 : 0; view.petAt = { x: (PET_AIM.x + view.petOut) * m, y: PET_AIM.y, z: PET_AIM.z };
    if (view.kind === 'boards') { petWish = 0; film.end(); }
    if (petWish > 0 && !powder.job) { if (film.active || film.able) { petWish = 0; film.light(roomEnv ?? 'bar'); film.start(); } else petWish -= dt; } // the hand is busy: first the powder, then the dog
    const on = film.active || petWish > 0; view.petTo = on && !(film.closing && film.mix < 0.3) ? 1 : 0; if (petWas !== on) { petWas = on; document.documentElement.classList.toggle('petting', on); }
    if (on && hand && view.pet > 0.35) hand.root.visible = false;
    if (film.active) { if (view.pet > PET_IN || film.closing) film.update(dt, view.pet); else film.wait(); }
    const a = view.petAt; film.place(view.cam, view.petPose(petAnchor), Math.hypot(a.x - (0.36 + view.petOut) * m, a.y - 0.55, a.z - 0.6), o.leftHanded, o.reducedMotion, view.petOut);
  }

  setQuality(); raf = requestAnimationFrame(tick);

  const api: Drawn = {
    ready: Promise.resolve(), board: Promise.resolve(), hand: Promise.resolve(), tabletop,
    setSeat(s) { if (s !== seat) { seat = s; lean.recentre(); controls.reset(); setShooter(); } facing(); guides.setBlocks(boardNow, seat); },
    async setSkin(k) { if (k === wantSkin && board) return; wantSkin = k; await ready.catch(() => {}); if (wantSkin === k && board) try { await board.setSkin(k); } catch (e) { console.warn('[game] skin', e); } },
    setDiscs(ids, turned = false) { discWish = [...ids]; discTurn = turned; board?.setDiscs?.(discWish, seat, discTurn); },
    patient: !!one, veiled: hide, waiting(on) { view.hold = on; }, async setRoom(env) { await putRoom(env); }, seatPerson, wearArm,
    async steady() { // the first pictures are the slow ones: wait until they come evenly
      const passes = () => { if (post && !disposed) { refit(); post.rehearse(scene, view.cam); draw(); } }; if (!one) passes(); const till = performance.now() + 3000; /* no longer than this: a turn may be running */
      if (!one) for (const p of [...(renderer.info.programs ?? [])] as unknown as { isReady?(): boolean; getUniforms(): unknown; getAttributes(): unknown }[]) { while (p.isReady?.() === false && performance.now() < till && !disposed) await nap(16); if (disposed) return; if (performance.now() > till) break; p.getUniforms(); p.getAttributes(); await breathe(); } // asked now, not when its first owner comes into the picture
      if (one && blind) { // first everything that can ever be seen, then a few pictures nobody sees, and only then the canvas comes back, still behind the loading screen
        await warm(scene, undefined, () => true, true); for (let k = 0, good = 0; k < 10 && good < 2 && !disposed; k++) { const t = performance.now(); renderer.shadowMap.needsUpdate = true; const h = hand?.root, v = h?.visible; if (h) h.visible = true; /* its shadow has programs of its own */ draw(); if (h) h.visible = v!; await one.through(); await one.drain(); good = performance.now() - t < 140 ? good + 1 : 0; } passes(); await one.through(); await one.drain();
        hide(false);
      }
const t0 = performance.now(), f0 = frames; let even = 0, was = t0, seen = frames; while (!disposed && !paused) { await new Promise((ok) => { requestAnimationFrame(ok); setTimeout(ok, 1000); }); const t = performance.now(); if (frames !== seen) { even = t - was < 70 ? even + 1 : 0; was = t; seen = frames; } if (t - t0 > 12_000 || (frames - f0 >= 4 && (even >= 6 || t - t0 > 2500))) return; }
    },
    setBoard(d) {
      if (run) { const r = run; settle(r, false); }
      boardNow = d.map((x) => ({ ...x })); layOut(boardNow); guides.setBlocks(boardNow, seat);
      if (!d.length && left[0] + left[1] >= 2 * RULES.discsPerPlayer) { for (const x of ditch) drop(x.mesh); ditch.length = 0; } // a new round; a bad shot can empty the board in the middle of one
      if (!d.length) { powder.clear(); if (view.kind !== 'match') fountain.stop(); }
      if (!controls.aiming) controls.setPlace(controls.place);
    },
    play(before, s, discId, sim, ruling, wax) {
      if (run) settle(run, false);
      return new Promise<void>((done) => {
        if (!board) { boardNow = ruling.board; done(); return; }
        for (const c of carries) c.delay = Math.min(c.delay, c.t); // whatever was still to be taken off goes now
        layOut(before); spent = true;
        let mesh: THREE.Object3D; if (shooter && shooter.owner === s) { mesh = shooter.mesh; mesh.visible = true; shooter = null; } else { if (shooter) { drop(shooter.mesh); shooter = null; } mesh = make(s); mesh.rotation.y = spinOf(discId); }
        if (wax) powder.coat(mesh); waxed = false; const old = pieces.get(discId); if (old) drop(old.mesh); pieces.set(discId, { id: discId, owner: s, mesh });
        const ids = [...new Set([...before.map((d) => d.id), discId])];
        const grade = gradeShot(before, s, ruling, sim); run = { play: new Playback(sim, ids, o.reducedMotion), ids, t: -(s === seat && !o.reducedMotion ? (hand as unknown as { strikeAt?(): number } | null)?.strikeAt?.() ?? 0.045 : 0.045) /* the finger needs this long to reach the disc */, ev: 0, slide: 0, ruling, seat: s, shooter: discId, sim, done, finish: done, settled: false, grade, moment: judgeShot(before, s, discId, ruling, sim, grade, s !== seat), told: tellAt(sim, ruling), moving: new Map() };
        controls.cancel(); if (s !== seat) { safely('person.flick', () => person?.flick()); const k = sim.trajectory.discs[discId]; emit('sound', { kind: 'flick', speed: k && k.length > 5 ? Math.hypot(k[3]! - k[0]!, k[4]! - k[1]!) * sim.trajectory.fps : 1.5, pan: panOf(mesh.position.x) }); }
      });
    },
    setTurn(m, id) { const fresh = spent || m !== mine || id !== nextId; spent = false; mine = m; nextId = id; if (fresh) { waxed = false; if (powder.job === 'rub') powder.stop(); controls.reset(); oppAim = oppShown = null; setShooter(); } },
    setTally(t, l) { tally = [...t]; left = [...l]; syncTally(); },
    setOpponent(x) {
      if (x.pose) asLast.pose = x.pose; if (x.mood) asLast.mood = x.mood;
      if (x.pose) safely('person.pose', () => person?.setPose(clampPose(x.pose!)));
      if (x.aim !== undefined) oppAim = x.aim; if (x.mood) safely('person.mood', () => person?.setMood(x.mood!)); if (x.reaction) safely('person.react', () => person?.react(x.reaction!)); if (x.moment) safely('person.feel', () => person?.feel?.(x.moment!)); if (x.present !== undefined) { here = x.present; if (person) person.root.visible = here; }
    },
    showScoring() { if (view.kind === 'match' && !view.upright) view.overTo = 1; },
    endScoring() { view.overTo = 0; lights.set([]); },
    light(l) { lights.set(!l ? [] : [...l.ids.flatMap((id) => pieces.get(id)?.mesh ?? []), ...([0, 1] as const).flatMap((s) => tray[s].slice(0, l.trays[s]))]); },
    setCovered(left, bottom) { view.covered = { left, bottom }; },
    pour() { if (view.kind !== 'match' || powder.job || view.pet > 0.2 || powder.left > 2) return; controls.cancel(); powder.start('pour', shooter && mine ? { x: inHand.x * side(), y: inHand.y, z: inHand.z } : { x: 0.16, y: 0.03, z: 0.42 }, o.reducedMotion); },
    rub() { if (powder.job || !powder.left || waxed || !(mine && nextId !== null && !run && !spent && shooter)) return; controls.cancel(); rubFrom = powder.left; powder.start('rub', { x: inHand.x * side(), y: inHand.y, z: inHand.z }, o.reducedMotion); },
    pet() { if (!film || view.kind === 'boards') return; controls.cancel(); film.fetch(); petWish = 12; },
    celebrate() { safely('room.cue', () => room?.cue('win')); },
    setView(k) { view.kind = k; canvas.classList.toggle('bare', k === 'match'); if (k !== 'match') { controls.peer.begin(); controls.cancel(); lean.recentre(); view.overTo = 0; lights.set([]); } },
    setOptions(n) { const q = o.quality; Object.assign(o, n); board?.setClear?.(o.clearPieces); view.reduced = o.reducedMotion; if (o.quality !== q) { for (const k of kept.values()) k.stale = true; trim(); setQuality(); } },
    on(k, fn) { subs[k].add(fn); return () => { subs[k].delete(fn); }; },
    dispose() { disposed = true; armShade.dispose(); cancelAnimationFrame(raf); clearInterval(idle); removeEventListener('keydown', hurried, { capture: true }); controls.dispose(); hint.dispose(); meter.dispose(); thumb.dispose(); speed?.dispose(); guides.dispose(); marks.dispose(); lights.dispose(); fountain.dispose(); film?.dispose(); tabletop.dispose(); post?.dispose(); veil?.remove(); for (const p of crew.values()) void p.then((x) => safely('dispose', () => x.dispose())); for (const p of new Set([board, room, hand, ...[...kept.values()].map((k) => k.view)])) safely('dispose', () => p?.dispose()); renderer.dispose(); },
    debug: { get person() { return person; },
      get speed(): HowDrawn {
        const l = pace.now, z = post?.size, c = [canvas.width, canvas.height], d = post?.did, i = renderer.info.render;
        return { fps: Math.round(1000 / avg), target: pace.goal, avg, busy, scale: z ? z.drawn[0]! / z.shown[0]! : l.scale, level: pace.level, levels: pace.levels.length, every: pace.every, display: Math.round(1000 / pace.beat), half: pace.half, pinned, chip, battery: onBattery, shown: z?.shown ?? c, drawn: z?.drawn ?? c, calls: i.calls, triangles: i.triangles,
          parts: { post: !!post, blur: post?.taps ?? 0, ao: !!post?.aoOn, glow: !!post && post.glow > 0, upscale: !!z && z.drawn[0]! < z.shown[0]!, room: d?.way ?? 'whole', still: d?.fixed ?? 0, scenes: d?.scenes ?? 1, screens: d?.screens ?? 0, reused: d?.reused ?? 0 } };
      },
      view, lean, controls, renderer, scene, get post() { return post; }, shade, pause(on) { paused = on; }, step, draw, discPose: (id) => pieces.get(id)?.mesh.position.clone() ?? null,
      stats: () => ({ frames, avg, scale: pace.now.scale, busy, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, post: post ? 1 : 0, playing: run ? 1 : 0, inputLag: controls.lag }) },
  };
  const boardIn = putBoard(wantSkin), ready = Promise.all([boardIn, putDog().catch((e) => console.warn('[game] dog', e))]).then(() => {}); Object.assign(api, { ready, board: boardIn, hand: Promise.all([ready, firstRoom]).then(() => nap(1500)).then(putHand) });
  return seated(api);
}
export type { Pose, Reaction, RoundScore, GameState, Mood };
