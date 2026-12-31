/**
 * Pointer, touch, wheel and keyboard. A turn has three steps:
 *   float  the disc hangs over the line and follows the mouse; a click sets it down
 *   set    the disc stays where it is; a click on it puts the hand on it, a right-click (or a long press) picks it up again
 *   armed  the hand is on the disc and the camera stands still. The line runs to the cursor; holding the button gives power, letting go shoots.
 *          Right-click goes back a step. (methods.ts still knows other ways; the game offers only this one.)
 * A finger, anywhere on the table: a tap sets the disc down there (sliding first moves it along the line). Then a finger held down gives power until it is let go, and that shoots.
 * It need not move. Held on the board ahead of the disc the line runs to it, and a tap there only aims; held on the disc or behind it the line stays, and turns with the finger if that moves:
 * back as with a slingshot, or forward. A quick push forward from the disc still flicks it. A slide along the line, or a tap on it, moves the disc again. A second finger takes the power back.
 * The keyboard: Enter goes on, left and right aim, holding Space gives power, Escape goes back.
 * All through my turn the mouse also moves the head, so the camera leans with it; on the other player's turn a drag leans.
 * The camera can only be reached through Lean and Peer.
 */
import { BOARD, DISC, clampPlace, nearestFreePlace, placePosition, type Disc, type Pose, type Seat, type Shot } from './core.ts';
import { FEEL, FlickAim, PullAim, SwipeAim, strength, type Vec2 } from './aim.ts';
import { HoldMethod, LockMethod, METHOD, TouchMethod, makeMethod, turnBy, type MethodId, type PointMethod } from './methods.ts';
import type { Lean } from './lean.ts';
import { BENT, Peer, WARN } from './peer.ts';
import type { View } from './view.ts';

export interface ControlHost {
  canvas: HTMLCanvasElement; view: View; lean: Lean;
  seat(): Seat; board(): Disc[];
  /** My turn, nothing moving, match view. */
  ready(): boolean;
  options(): { realFlick: boolean; sensitivity: number; leftHanded: boolean; control?: MethodId };
  shoot(s: Shot): void;
  /** The disc went down on the wood. */
  setDown?(): void;
  /** A click that could not shoot because there is no power yet. */
  nothing?(): void;
}
export type Stage = 'float' | 'set' | 'armed';
/** press: down, but not yet known to be a click or a drag. hand: the same for a finger once the disc is down. */
type Drag = { id: number; kind: 'aim' | 'place' | 'lean' | 'press' | 'hand' | 'power' | 'flick'; x: number; y: number; touch: boolean; look: boolean; disc?: boolean; t?: number; dx?: number; /** a finger on the board well ahead of the disc: it points */ ahead?: boolean; /** where it was last */ lx?: number; ly?: number };
/** A finger points when it is this far from the disc and this much farther up the screen, pixels. Nearer it would cover what it points at, and shake. */
const AHEAD = { far: 74, up: 46 } as const;
/** A push forward from the disc is a flick from this speed on, pixels a second. */
const FLICK_FROM = 420;
const FREE = WARN - 0.03;
/** A press that moves less than this is a click. Pixels. */
const CLICK = { mouse: 5, touch: 11 } as const;
/** A press on the disc that is over this soon (ms) and went no farther than this (px) was a click, however shaky, and not a shot. */
const QUICK_CLICK = { ms: 260, px: 34 } as const;
/** Keyboard: radians per second while an arrow is held. */
const KEYS = { aim: 0.42 } as const;
/** Board metres per screen pixel at the disc, frozen when it is grabbed. */
interface Grab { a: number; b: number; c: number; d: number; m: number; ox: number; oy: number }

const TYPING = 'input,textarea,select,[contenteditable=""],[contenteditable=true]';
/** Lean per screen: a drag across this share of the screen reaches the end of the free part and starts to feel heavy. */
const LEAN_SPAN = 0.55;
/** On my turn a finger that looks around needs about three quarters of the screen to lean all the way. */
const TOUCH_LOOK = 0.55;

const KIND = { lock: makeMethod('lock').constructor, point: makeMethod('point').constructor, meter: makeMethod('meter').constructor } as const;
const makeMethodKind = (id: MethodId | 'flick') => (id === 'pull' || id === 'flick' ? null : KIND[id]);

export class Controls {
  place = 0; aim = 0;
  /** Turns a finger's way into a line, when it holds the disc and moves. */
  private readonly rein = new PullAim(); private reined: 1 | -1 | 0 = 0;
  readonly pull = new PullAim(); readonly swipe = new SwipeAim(); readonly flick = new FlickAim();
  private drags = new Map<number, Drag>(); private grab: Grab | null = null; private keys = new Set<string>();
  private shown = 0; private off: Array<() => void> = [];
  hover: 'disc' | 'arc' | null = null; onDisc = false; stage: Stage = 'float'; touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; // a phone talks about fingers before the first tap too
  private mouse: { x: number; y: number } | null = null;
  readonly peer = new Peer();
  /** For tests and the feel report: time from the browser's event to the aim being updated. */
  lag = 0;

  constructor(private h: ControlHost) {
    const c = h.canvas, on = <K extends string>(t: EventTarget, k: K, f: (e: never) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f as EventListener, o); this.off.push(() => t.removeEventListener(k, f as EventListener, o)); };
    c.style.touchAction = 'none'; c.style.userSelect = 'none'; (c.style as unknown as Record<string, string>).webkitUserSelect = 'none';
    on(c, 'pointerdown', (e: PointerEvent) => this.down(e));
    on(c, 'pointermove', (e: PointerEvent) => this.move(e));
    on(c, 'pointerup', (e: PointerEvent) => this.up(e));
    on(c, 'pointercancel', (e: PointerEvent) => this.lost(e.pointerId));
    on(c, 'lostpointercapture', (e: PointerEvent) => this.lost(e.pointerId));
    on(c, 'contextmenu', (e: Event) => e.preventDefault());
    on(window, 'contextmenu', (e: Event) => { if (e.target !== c) this.dropAll(); }); // the menu key opens one over the page, and the key that comes up under it is never seen
    on(c, 'dragstart', (e: Event) => e.preventDefault());
    on(c, 'wheel', (e: WheelEvent) => { e.preventDefault(); if (this.aiming) this.nudge(-Math.sign(e.deltaY || e.deltaX) * Math.max(1, Math.min(5, Math.round(Math.abs(e.deltaY || e.deltaX) / 100))) * FEEL.notch);  }, { passive: false });
    on(c, 'pointerleave', () => { if (!this.drags.size) this.peer.settle(); });
    for (const k of ['gesturestart', 'gesturechange']) on(c, k, (e: Event) => e.preventDefault(), { passive: false });
    on(window, 'keydown', (e: KeyboardEvent) => this.key(e, true));
    on(window, 'keyup', (e: KeyboardEvent) => this.key(e, false));
    on(window, 'blur', () => this.dropAll());
    on(document, 'visibilitychange', () => { if (document.hidden) this.dropAll(); });
  }

  /** My turn: bent over the board. The mouse moves the disc while it floats and the head all the time. */
  get close() { return this.h.view.kind === 'match' && this.h.view.closeTo > 0; }
  engage(on: boolean) {
    const v = this.h.view, to = on && v.kind === 'match' ? 1 : 0; if (to === v.closeTo) return; v.closeTo = to;
    if (to) { this.releaseDrag('lean'); this.h.lean.hold(false); this.peer.begin(); if (this.mouse && !this.touch) this.peerAt(this.mouse); } else this.h.lean.recentre();
  }
  private peerAt(p: { x: number; y: number }) {
    const c = this.h.canvas, w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight), x = (p.x / w) * 2 - 1, y = (p.y / h) * 2 - 1;
    // Wherever the line ends on this window, bringing a disc to its end never costs the balance: the free part reaches at least that far.
    const v = this.h.view, end = Math.min(0.9, v.lineEnd({ side: 0, forward: BENT, rise: 0, yaw: 0 }, { x: 0, z: 0.15 }) + 0.05), a = Math.abs(x), u = end <= FREE ? a : a <= end ? (a / end) * FREE : FREE + ((a - end) / (1 - end)) * (1 - FREE);
    this.peer.to(Math.sign(x) * u, y);
    if (p.x > w - Math.max(150, w * 0.1) && p.y < Math.max(130, h * 0.2)) this.peer.settle(); // on the way to the buttons in the corner
  }
  /** Pointing methods, while the hand is on the disc. */
  private m: PointMethod | null = null; private by0 = -1;
  get method(): MethodId | 'flick' { const o = this.h.options(); return o.realFlick ? 'flick' : o.control ?? 'point'; }
  /** Where the cursor points on the board, while it does. */
  target: { x: number; z: number } | null = null;
  get aiming() { return this.pull.active || this.swipe.active || this.flick.active || !!this.m?.active; }
  /** The hand is on the disc with no button held: the mouse, or the keyboard, aims. */
  led: 'mouse' | 'keys' | 'touch' | null = null;
  /** What the player is using, for the words on the screen. A held button lets go to shoot, as a finger does. */
  get by(): 'mouse' | 'touch' | 'keys' { return this.led === 'keys' || (this.keyed && !this.led) ? 'keys' : this.touch || (this.aiming && !this.led) ? 'touch' : 'mouse'; }
  get power() { return this.m?.active ? this.m.power(performance.now()) : this.pull.active ? this.pull.power : this.flick.active ? this.flick.power : null; }
  /** The line stands and power is being given, even if there is none yet. */
  get loading() { return this.m?.phase === 'load' || this.pull.power !== null || this.flick.active; }
  get byKeys() { return this.led === 'keys'; }
  /** The finger that is on the table now, CSS pixels, once the disc is down. */
  under(): { x: number; y: number } | null { for (const d of this.drags.values()) if (d.touch && (d.kind === 'hand' || d.kind === 'power')) return { x: d.lx ?? d.x, y: d.ly ?? d.y }; return null; }
  /** What to say at the foot of the screen. */
  get say(): string {
    if (this.stage !== 'armed') return `${this.stage}.${this.by}`; if (this.swipe.active || this.flick.active) return 'pull.touch'; const load = this.power !== null || this.m?.phase === 'load';
    if (this.m) return this.led === 'keys' ? (load ? 'load.keys' : 'aim.keys') : this.led === 'touch' ? (load ? 'load.touch' : 'aim.touch') : `${load ? 'load' : 'aim'}.${this.method}`; return `${load ? 'pull' : 'armed'}.${this.method === 'flick' ? 'flick' : this.by}`;
  }
  get pressing() { for (const d of this.drags.values()) if (d.kind === 'press') return true; return false; }
  get placing() { for (const d of this.drags.values()) if (d.kind === 'place') return true; return false; }
  get leaning() { for (const d of this.drags.values()) if (d.kind === 'lean') return true; return false; }
  /** Where the disc is drawn: follows the finger exactly, and takes a few frames only when it hops over a blocked place. */
  get shownPlace() { return this.shown; }

  /** A new turn: disc back to the middle of the quadrant, or as near as the discs allow. */
  reset() {
    this.cancel(); this.stage = 'float'; this.releaseDrag('place'); this.releaseDrag('press'); this.releaseDrag('hand'); this.releaseDrag('power'); this.place = nearestFreePlace(this.h.board(), this.h.seat(), 0); this.aim = 0;
    if (this.mouse && !this.touch) this.floatTo(this.mouse.x); this.shown = this.place;
  }
  /** While it floats the disc keeps under the mouse, left to right, wherever on the screen the mouse is. */
  private floatTo(x: number) {
    const v = this.h.view, seat = this.h.seat(), at = (a: number) => { const p = placePosition(seat, a); return v.project(p.x, DISC.h / 2, p.z).x; };
    let lo = clampPlace(-9), hi = clampPlace(9); for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (at(m) < x) lo = m; else hi = m; } this.setPlace((lo + hi) / 2);
  }
  /** Once it is down the hand goes on it and the line stands at once. */
  private setDown(t = performance.now()) { if (this.stage !== 'float') return; this.stage = 'set'; this.h.setDown?.(); if (this.direct) this.begin(t); }
  /** Pointing needs nothing between setting down and aiming; pulling and flicking start from the disc. */
  private get direct() { return this.method !== 'pull' && this.method !== 'flick'; }
  private begin(t: number) { if (this.touch) this.start(new TouchMethod(), 'touch', t, this.aim); else if (this.keyed || !this.mouse) this.start(new HoldMethod(), 'keys', t); else { const k = this.method; if (k === 'pull' || k === 'flick') return; this.start(makeMethod(k), 'mouse', t); this.h.canvas.style.cursor = 'default'; } }
  /** The disc is in the hand again and goes where the pointer goes. False if it was not down. */
  pickUp(): boolean {
    if (!this.h.ready() || this.aiming || this.stage === 'float') return false;
    this.stage = 'float'; this.hover = null; this.keyed = false; if (this.mouse && !this.touch) this.floatTo(this.mouse.x); return true;
  }
  private keyed = false; private heldFor = 0; private finger = 0;
  /** One step on, for the keyboard; false when there is nothing to do. */
  private next(): boolean { if (!this.h.ready() || this.aiming) return false; if (this.stage === 'float') { this.keyed = true; this.touch = false; this.setDown(); } else if (this.stage === 'set') this.handOn(); else return false; return true; }
  private back(): boolean { if (!this.h.ready()) return false; if (this.stage === 'armed') { if (!this.m?.undo()) { this.handOff(); if (this.direct) this.pickUp(); } } else return this.pickUp(); return true; }
  /** Keyboard: straight at the middle hole, no power yet. With the real flick on, only the arrow. */
  private handOn() { this.stage = 'armed'; if (this.method !== 'flick') this.start(new HoldMethod(), 'keys', performance.now()); }
  private start(m: PointMethod, led: 'mouse' | 'keys' | 'touch', t: number, aim = 0) {
    this.cancel(); this.stage = 'armed'; m.begin(this.place, t, aim); this.m = m; this.led = led; this.aim = m.aim; if (led === 'mouse' && this.mouse) this.pointAt(this.mouse, t);
  }
  /** The arrow runs from the disc through the cursor. */
  private pointAt(p: { x: number; y: number }, t: number) {
    const m = this.m; if (!m || m.phase !== 'point') return; const seat = this.h.seat(), k = seat === 0 ? 1 : -1, d = placePosition(seat, this.place), g = this.h.view.aimAt(p.x, p.y, DISC.h / 2);
    m.point({ u: (g.x - d.x) * k, v: (g.z - d.z) * k }, t); this.aim = m.aim; this.target = Math.hypot(g.x, g.z) < BOARD.surfaceR && Math.hypot(g.x - d.x, g.z - d.z) > DISC.r * 1.5 ? g : null;
  }
  private press(t: number, y: number) {
    const m = this.m!, was = m.phase, h = this.h.canvas.clientHeight, s = m.press(t, y, LockMethod.travel(h, h - y - 10, Math.min(3, Math.max(0.3, this.h.options().sensitivity || 1)))); this.aim = m.aim;
    if (s) this.fire(s); else if (was === 'load' && m instanceof LockMethod) this.h.nothing?.();
  }
  private letGo(t: number) { const m = this.m; if (!m || m.phase !== 'load' || !(m instanceof HoldMethod)) return; const s = m.release(t); if (s) this.fire(s); else this.h.nothing?.(); }
  /** The mouse may be anywhere by now, so it has to come back to the middle before it can cost the balance. */
  private handOff() { this.cancel(); this.stage = 'set'; this.peer.settle(); }
  private shootNow(t: number) {
    if (!this.h.ready()) return; if (this.pull.power === null) { this.h.nothing?.(); return; }
    const s = this.pull.release(t); if (s) this.fire(s);
  }
  cancel() { this.led = null; this.m?.cancel(); this.m = null; this.target = null; this.by0 = -1; this.pull.cancel(); this.swipe.cancel(); this.flick.cancel(); this.trail = []; this.aim = 0; this.grab = null; this.releaseDrag('aim'); this.releaseDrag('flick'); }
  private releaseDrag(kind: Drag['kind']) { for (const [id, d] of this.drags) if (d.kind === kind) this.drags.delete(id); }
  /** The window lost the keyboard or went out of sight. A hand that is on the disc stays there; nothing is ever shot by this. */
  private dropAll() { if (!this.led) this.cancel(); else if (this.m instanceof HoldMethod) this.m.undo(); this.drags.clear(); this.keys.clear(); this.h.lean.hold(false); }

  private at(e: PointerEvent) { const r = this.h.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  /** What is under the pointer. The disc wins over the arc, and has a generous edge on touch. */
  pick(x: number, y: number, touch: boolean): 'disc' | 'arc' | null {
    if (!this.h.ready()) return null;
    const { view } = this.h, seat = this.h.seat(), p = placePosition(seat, this.place), s = view.project(p.x, DISC.h / 2, p.z), e = view.project(p.x + DISC.r, DISC.h / 2, p.z);
    const near = Math.hypot(x - s.x, y - s.y), r = Math.hypot(e.x - s.x, e.y - s.y);
    if (near <= Math.max(r * 1.25, touch ? 38 : 20)) return 'disc';
    const g = view.hit(x, y); if (!g) return null;
    const k = seat === 0 ? 1 : -1, th = Math.atan2(g.x * k, g.z * k), pl = clampPlace(th);
    if (Math.abs(th - pl) > 0.12) return null;
    const q = placePosition(seat, pl), a = view.project(q.x, 0, q.z);
    return Math.hypot(x - a.x, y - a.y) <= (touch ? 30 : 16) ? 'arc' : null;
  }

  private down(e: PointerEvent) {
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY) || this.drags.has(e.pointerId)) return;
    const p = this.at(e), touch = e.pointerType !== 'mouse'; e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur?.();
    try { this.h.canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone, or synthetic */ }
    this.touch = touch; if (!touch) this.mouse = p;
    if (touch && this.h.ready() && this.method !== 'flick') {
      if (e.button !== 0 || this.drags.size) { for (const [id, d] of this.drags) if (d.kind === 'power') { this.m?.undo(); this.drags.delete(id); this.grab = null; } return; } // one finger plays, a second one takes the power back
      const float = this.stage === 'float'; if (float) { this.finger = p.x; this.floatTo(p.x); }
      this.keyed = false; this.drags.set(e.pointerId, { id: e.pointerId, kind: float ? 'place' : 'hand', ...p, touch, look: false, t: e.timeStamp, ahead: !float && this.isAhead(p), lx: p.x, ly: p.y }); if (!float && this.isAhead(p)) this.pointAt(p, e.timeStamp); return;
    }
    if (e.button === 2 && this.stage === 'armed' && this.h.ready()) { if (this.m?.undo()) return; this.handOff(); this.h.canvas.style.cursor = 'default'; if (this.direct && this.pickUp()) this.h.canvas.style.cursor = 'grabbing'; return; }
    if (this.led && e.button === 0) {
      if (!this.h.ready()) return;
      if (this.led === 'mouse' && !touch) { if (this.m) { if (this.m.phase === 'load' && this.m instanceof HoldMethod) return; /* a held key is giving power */ this.by0 = e.pointerId; this.press(e.timeStamp, p.y); } else this.shootNow(e.timeStamp); return; }
            if (!touch && this.method !== 'pull' && this.method !== 'flick') { this.start(makeMethod(this.method), 'mouse', e.timeStamp, this.aim); return; }
      this.cancel(); if (this.pick(p.x, p.y, touch) === 'disc') { this.take(e, p, touch); return; } // another hand takes over
    }
    if (e.button === 2 && this.pickUp()) { this.h.canvas.style.cursor = 'grabbing'; return; }
    const free = e.button === 0 && !this.aiming && !this.placing && !this.pressing && this.h.ready(), what = free ? this.pick(p.x, p.y, touch) : null;
    if (free && this.stage === 'armed' && (what === 'disc' || (what === null && this.h.options().realFlick && this.behindDisc(p)))) { this.take(e, p, touch); return; }
    if (free && this.stage === 'set' && what === 'disc' && !touch && this.method !== 'flick') { if (this.method !== 'pull') { this.start(makeMethod(this.method), 'mouse', e.timeStamp); this.h.canvas.style.cursor = 'default'; } else { this.stage = 'armed'; this.take(e, p, touch); } return; }
    if (free) { this.drags.set(e.pointerId, { id: e.pointerId, kind: 'press', ...p, touch, look: false, disc: this.stage === 'set' && what === 'disc' });
      return;
    }
    if (this.h.view.kind !== 'match' || (this.close && !touch)) return;
    this.drags.set(e.pointerId, { id: e.pointerId, kind: 'lean', ...p, touch, look: e.button === 2 }); this.h.lean.hold(true);
  }

  private behindDisc(p: { x: number; y: number }) {
    if (!this.h.ready()) return false;
    const g = this.h.view.hit(p.x, p.y), d = placePosition(this.h.seat(), this.place), k = this.h.seat() === 0 ? 1 : -1; if (!g) return false;
    const u = (g.x - d.x) * k, v = (g.z - d.z) * k; return v > 0 && Math.hypot(u, v) < 0.12 && Math.abs(u) < v + 0.02;
  }

  /** How a finger's way on the screen reads on the board at the disc, frozen now: whatever the camera does next, a still finger is still. */
  private grip(p: { x: number; y: number }, real = false): Grab | null {
    const { view } = this.h, seat = this.h.seat(), d = placePosition(seat, this.place), y = DISC.h / 2, o = view.project(d.x, y, d.z), k = seat === 0 ? 1 : -1, h = 0.002;
    const X = view.project(d.x + h * k, y, d.z), Z = view.project(d.x, y, d.z + h * k);
    const xu = (X.x - o.x) / h, yu = (X.y - o.y) / h, xv = (Z.x - o.x) / h, yv = (Z.y - o.y) / h, det = xu * yv - xv * yu; if (!(Math.abs(det) > 1)) return null;
    return { a: yv / det, b: -xv / det, c: -yu / det, d: xu / det, m: 1 / Math.sqrt(Math.abs(det)), ox: real ? o.x : p.x, oy: real ? o.y : p.y };
  }
  private take(e: PointerEvent, p: { x: number; y: number }, touch: boolean, since = e.timeStamp) {
    const real = this.h.options().realFlick; this.grab = this.grip(p, real); if (!this.grab) return;
    this.drags.set(e.pointerId, { id: e.pointerId, kind: 'aim', ...p, touch, look: false, t: since });
    const t = since;
    if (real) this.swipe.begin(this.place, this.toPull(p, 1), t, this.aim);
    else {
      const under = Math.max(40, this.h.canvas.clientHeight - p.y - 12), reach = Math.hypot(this.grab.b, this.grab.d) * under / this.grab.m;
      const s = Math.min(3, Math.max(0.3, this.h.options().sensitivity || 1));
      this.pull.begin(this.place, touch, Math.min(FEEL.fullMax, Math.max(FEEL.fullMin * 0.75, reach * 0.94)) / s, t);
    }
    this.aim = this.pull.active ? this.pull.aim : this.aim;
  }
  private toPull(p: { x: number; y: number }, scale: number): Vec2 { const g = this.grab!, dx = p.x - g.ox, dy = p.y - g.oy; return { u: (g.a * dx + g.b * dy) * scale, v: (g.c * dx + g.d * dy) * scale }; }

  private move(e: PointerEvent) {
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    // The button came up where no event could tell us, outside the window: a mouse that moves with nothing pressed has let go long ago, and that is no shot.
    if (e.pointerType === 'mouse' && e.type === 'pointermove' && e.buttons === 0) this.lost(e.pointerId);
    const d = this.drags.get(e.pointerId), p = this.at(e);
    if (e.pointerType === 'mouse') { this.mouse = p; this.touch = false; this.keyed = false; }
    if (!d) {
      if (e.pointerType !== 'mouse' || this.drags.size) return; const on = this.h.ready();
      if (this.led) { if (this.led === 'mouse' && on) { if (this.m) this.steer(e, p); else this.follow(e); } return; }
      if (this.close) this.peerAt(p);
      if (on && this.stage === 'float') { this.floatTo(p.x); this.hover = null; this.h.canvas.style.cursor = 'grabbing'; return; }
      this.hover = this.pick(p.x, p.y, false); this.h.canvas.style.cursor = this.hover === 'disc' ? (this.stage === 'armed' ? 'grab' : 'pointer') : 'default'; return;
    }
    if (d.kind === 'press') {
      if (Math.hypot(p.x - d.x, p.y - d.y) < (d.touch ? CLICK.touch : CLICK.mouse)) return;
      if (d.disc) { d.look = true; return; } // it is down and stays down; look: no longer a click
      if (!d.touch) { if (this.close) this.peerAt(p); return; }
      d.kind = 'lean'; d.x = p.x; d.y = p.y; this.h.lean.hold(true); return;
    }
    if (d.kind === 'hand') { this.decide(e, d, p); return; }
    if (d.kind === 'power') { this.turnWith(d, p, e.timeStamp); return; }
    if (d.kind === 'place') { this.finger = p.x + (d.dx ?? 0); const w = Math.max(1, this.h.canvas.clientWidth); this.peer.to(((p.x / w) * 2 - 1) * 0.5, 0); return; }
    if (d.kind === 'lean') {
      const c = this.h.canvas, s = Math.min(3, Math.max(0.3, this.h.options().sensitivity || 1)), dx = (p.x - d.x) / (c.clientWidth * LEAN_SPAN) * s, dy = (p.y - d.y) / (c.clientHeight * LEAN_SPAN) * s; d.x = p.x; d.y = p.y;
      if (this.close) { this.peer.to(this.peer.x - dx * TOUCH_LOOK, this.peer.y - dy); return; }
      this.leanBy(-dx, dy, d.look); return;
    }
    if (d.kind === 'aim' || d.kind === 'flick') this.follow(e);
  }
  private isAhead(p: { x: number; y: number }) { const q = placePosition(this.h.seat(), this.place), o = this.h.view.project(q.x, DISC.h / 2, q.z); return o.y - p.y > AHEAD.up && Math.hypot(p.x - o.x, p.y - o.y) > AHEAD.far && this.pick(p.x, p.y, true) === null; }
  /** The finger has been down long enough: from here on it gives power. */
  private load(d: Drag, t: number) {
    if (!(this.m instanceof TouchMethod)) this.start(new TouchMethod(), 'touch', t, this.aim); const m = this.m!; if (m.phase === 'point') m.press(t, 0); this.aim = m.aim; d.kind = 'power'; this.reined = 0;
    this.grab = d.ahead ? null : this.grip(d); if (this.grab) this.rein.begin(this.place, true, 200, t, m.aim);
  }
  /** It moves while it gives power. */
  private turnWith(d: Drag, p: { x: number; y: number }, t: number) {
    const m = this.m; if (!m || m.phase !== 'load') return;
    if (d.ahead) { // by as much as the finger goes round the disc: the camera may have moved since it was put down
      const seat = this.h.seat(), k = seat === 0 ? 1 : -1, o = placePosition(seat, this.place), way = (x: number, y: number) => { const g = this.h.view.aimAt(x, y, DISC.h / 2); return Math.atan2((g.x - o.x) * k, -(g.z - o.z) * k); };
      const a = way(d.lx ?? d.x, d.ly ?? d.y), b = way(p.x, p.y), by = Math.atan2(Math.sin(b - a), Math.cos(b - a)); if (Math.abs(by) < 0.5) m.turn(m.aim + by, t);
    } else if (this.grab) { // back like a slingshot, or forward: the line lies along the way it went
      const q = this.toPull(p, 1 / this.grab.m); if (!this.reined && Math.hypot(q.u, q.v) >= FEEL.deadTouch) this.reined = q.v >= 0 ? 1 : -1;
      this.rein.move({ u: q.u * (this.reined || 1), v: q.v * (this.reined || 1) }, t); if (this.rein.power !== null) m.turn(this.rein.aim, t);
    }
    d.lx = p.x; d.ly = p.y; this.aim = m.aim;
  }
  /** A finger has moved with the disc down, before it gave power: along the line slides the disc, quickly forward flicks, anything else begins to give power. */
  private decide(e: PointerEvent, d: Drag, p: { x: number; y: number }) {
    if (!this.h.ready()) return; if (d.ahead) { this.pointAt(p, e.timeStamp); d.lx = p.x; d.ly = p.y; return; }
    const dx = p.x - d.x, dy = p.y - d.y; if (Math.hypot(dx, dy) < CLICK.touch) return;
    if (Math.abs(dy) < Math.abs(dx) * 0.45) {
      this.cancel(); this.stage = 'float'; const seat = this.h.seat(), q = placePosition(seat, this.place); d.dx = this.h.view.project(q.x, DISC.h / 2, q.z).x - d.x; d.kind = 'place'; this.finger = p.x + d.dx; return;
    }
    if (dy > 0 || (-dy / Math.max(16, e.timeStamp - (d.t ?? 0))) * 1000 < FLICK_FROM) { this.load(d, e.timeStamp); this.turnWith(d, p, e.timeStamp); return; }
    this.cancel(); this.stage = 'armed'; this.take(e, { x: d.x, y: d.y }, true, d.t); if (!this.grab) return;
    this.push(e.pointerId, [{ x: d.x, y: d.y, u: 0, v: 0, t: d.t ?? e.timeStamp }]); this.follow(e);
  }
  /** Where the finger has been, in case a pull turns into a flick. */
  private trail: Array<Vec2 & { x: number; y: number; t: number }> = [];
  private push(id: number, from: Array<Vec2 & { x: number; y: number; t: number }>) { this.pull.cancel(); this.flick.begin(this.place, from); const d = this.drags.get(id); if (d) d.kind = 'flick'; }
  /** The mouse with a pointing method. A second button pressed while the first is down arrives as a move. */
  private steer(e: PointerEvent, p: { x: number; y: number }) {
    const m = this.m!; if (m.phase === 'load') { if (e.button === 2 && (e.buttons & 2)) { m.undo(); this.by0 = -1; } else m.slide(p.y, e.timeStamp); return; }
    this.pointAt(p, e.timeStamp); this.h.canvas.style.cursor = 'default';
  }
  /** The pointer aims. */
  private follow(e: PointerEvent) {
    if (!this.grab) return;
    // Every sample the mouse or screen took since the last frame, not only the newest.
    const list = e.getCoalescedEvents?.() ?? []; const rect = this.h.canvas.getBoundingClientRect();
    for (const q of list.length ? list : [e]) {
      const pt = { x: q.clientX - rect.left, y: q.clientY - rect.top }, t = q.timeStamp || e.timeStamp;
      if (this.swipe.active) { const shot = this.swipe.move(this.toPull(pt, 1), t, 1 / this.grab.m); this.aim = this.swipe.aim; if (shot) { this.fire(shot); return; } }
      else if (this.flick.active) { const shot = this.flick.move({ ...pt, ...this.toPull(pt, 1), t }); this.aim = this.flick.aim; if (shot) { this.drags.delete(e.pointerId); if (this.h.ready()) this.fire(shot); else this.cancel(); return; } }
      else {
        this.pull.move(this.toPull(pt, 1 / this.grab.m), t); if (!this.drags.get(e.pointerId)?.touch) continue;
        // Drawn back and then thrown forward past where it began: that is a flick. Slowly back to the disc is not: it cancels.
        const q = { ...pt, ...this.toPull(pt, 1), t }; this.trail.push(q); while (this.trail.length > 2 && this.trail[1]!.t < t - 400) this.trail.shift();
        if (q.v * (1 / this.grab.m) < -CLICK.touch && FlickAim.speed(this.trail) > 500) { this.push(e.pointerId, this.trail); this.aim = this.flick.aim; }
      }
    }
    if (this.pull.active) this.aim = this.pull.aim;
    this.lag = performance.now() - e.timeStamp; this.h.canvas.style.cursor = 'grabbing';
  }

  private up(e: PointerEvent) {
    if (this.by0 === e.pointerId) { this.by0 = -1; this.letGo(e.timeStamp); return; }
    const d = this.drags.get(e.pointerId); if (!d) return;
    // With a mouse, letting go of some other button changes nothing.
    if (d.kind === 'aim') {
      this.move(e); if (!this.drags.has(e.pointerId)) return;
      // No pull yet, or only a shaky click: the hand is on the disc now and the mouse leads it without the button.
      if (!d.touch && this.pull.active) { const p = this.at(e), far = Math.hypot(p.x - d.x, p.y - d.y); if (this.pull.power === null || (e.timeStamp - (d.t ?? 0) < QUICK_CLICK.ms && far < QUICK_CLICK.px)) { this.drags.delete(e.pointerId); this.led = 'mouse'; return; } }
      const shot = this.pull.active && this.h.ready() ? this.pull.release(e.timeStamp) : null;
      if (shot) this.fire(shot); else this.cancel(); // back on the disc: still ready to shoot
    } else if (d.kind === 'flick') { this.move(e); if (!this.drags.has(e.pointerId)) return; const shot = this.flick.release(); this.drags.delete(e.pointerId); if (shot && this.h.ready()) this.fire(shot); else this.cancel(); }
    else if (d.kind === 'place') this.setDown(e.timeStamp);
    else if (d.kind === 'power') { this.move(e); this.drags.delete(e.pointerId); this.grab = null; if (this.h.ready()) this.letGo(e.timeStamp); else this.cancel(); }
    else if (d.kind === 'hand') { if (this.h.ready() && this.pick(d.x, d.y, true) === 'arc') { this.cancel(); this.stage = 'float'; this.floatTo(d.x); this.setDown(e.timeStamp); } else if (!d.ahead) this.h.nothing?.(); }
    else if (d.kind === 'press' && this.h.ready()) {
      if (this.stage === 'float') { this.floatTo(d.x); this.setDown(); } else if (d.disc) { if (!d.look) { this.stage = 'armed'; } } else if (this.stage === 'armed') this.stage = 'set';
    }
    this.lost(e.pointerId);
  }
  private lost(id: number) {
    if (this.by0 === id) { this.by0 = -1; if (this.m instanceof HoldMethod) this.m.undo(); } // the button was let go where we could not see it: nothing is shot
    const d = this.drags.get(id); if (!d) return;
    if (d.kind === 'power') { this.m?.undo(); this.grab = null; } if (d.kind === 'flick') this.cancel(); if (d.kind === 'aim') { if (!d.touch && this.pull.active) this.led = 'mouse'; else this.cancel(); } // a lost mouse keeps its last aim
    this.drags.delete(id); if (!this.leaning && !this.leanKeys()) this.h.lean.hold(false);
  }
  /** The clock may have run out, or a menu come up, between the pull and the letting go: then nothing is shot. */
  private fire(s: Shot) { const ok = this.h.ready(); this.cancel(); if (ok) this.h.shoot({ ...s, power: strength(s.power) }); }
  private nudge(r: number) { if (this.m?.active) { this.m.nudge(r, performance.now()); this.aim = this.m.aim; } else if (this.pull.active) { this.pull.nudge(r); this.aim = this.pull.aim; } else if (this.swipe.active) { this.swipe.nudge(r); this.aim = this.swipe.aim; } }

  setPlace(want: number) { const p = nearestFreePlace(this.h.board(), this.h.seat(), clampPlace(want)); if (Math.abs(p - this.place) < 0.05 && Math.abs(this.shown - this.place) < 0.002) this.shown = p; this.place = p; this.aim = 0; }

  /** Drag as if holding the table: it follows the hand, so the head goes the other way. Down pulls the board nearer, up sits taller. */
  private leanBy(side: number, dy: number, look: boolean) {
    const d: Partial<Pose> = {}, t = this.h.lean.target();
    if (look) { d.yaw = side; d.rise = -dy; }
    else {
      d.side = side; d.yaw = -side * 0.75; // eyes stay on the middle of the board
      if (dy > 0) { if (t.rise > 0.001) d.rise = -dy; else d.forward = dy; } else if (t.forward > 0.001) d.forward = dy; else d.rise = -dy;
    }
    this.h.lean.add(d);
  }

  private leanKeys() { for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) if (this.keys.has(k)) return true; return false; }
  private key(e: KeyboardEvent, on: boolean) {
    const k = e.key?.length === 1 ? e.key.toLowerCase() : e.key; if (!k) return;
    if (!on) { if ((k === 'Enter' || k === ' ') && this.keys.has(k) && this.by0 < 0) this.letGo(e.timeStamp); this.keys.delete(k); if (!this.leaning && !this.leanKeys()) this.h.lean.hold(false); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.matches?.(TYPING)) return;
    if (k === 'Escape') { if (this.back()) e.preventDefault(); return; }
    if ((k === 'Enter' || k === ' ') && !e.repeat && (e.target === document.body || e.target === this.h.canvas)) { if (this.stage === 'armed' && this.method !== 'flick') { e.preventDefault(); this.keyLoad(e.timeStamp); this.keys.add(k); } else if (this.next()) { this.keyed = true; e.preventDefault(); } return; }
    if (this.led === 'keys' && k.startsWith('Arrow')) { e.preventDefault(); if (!e.repeat && (k === 'ArrowLeft' || k === 'ArrowRight')) { this.keys.add(k); this.heldFor = 0; this.nudge((k === 'ArrowLeft' ? -1 : 1) * FEEL.notch); } return; }
    if (this.aiming && k.startsWith('Arrow')) { e.preventDefault(); this.nudge((k === 'ArrowLeft' || k === 'ArrowDown' ? -1 : 1) * FEEL.notch); return; }
    if (this.h.view.kind !== 'match') return;
    if (k.startsWith('Arrow')) { e.preventDefault(); this.keys.add(k); this.h.lean.hold(true); }
    else if (k === 'a' || k === 'd') this.keys.add(k);
    else if (k === 'c' || k === 'Home') this.h.lean.recentre();
  }

  /** Space or Enter with the hand on the disc: power for as long as it is held, whatever the method of the mouse is. */
  private keyLoad(t: number) { if (!this.h.ready() || this.by0 >= 0) return; if (!(this.m instanceof HoldMethod)) this.start(new HoldMethod(), 'keys', t, this.aim); if (this.m!.phase === 'point') { this.m!.press(t, 0); this.aim = this.m!.aim; } }

  update(dt: number) {
    for (const d of this.drags.values()) if (d.kind === 'power' && !this.h.ready()) { this.cancel(); this.releaseDrag('power'); } else if (d.kind === 'hand' && this.stage === 'armed' && this.h.ready() && performance.now() - (d.t ?? 0) >= METHOD.wait) this.load(d, performance.now());
    if (this.stage === 'armed' && !this.m && !this.aiming && !this.drags.size && this.direct && this.h.ready()) this.begin(performance.now()); // whatever interrupted it is over
    if (this.m && (this.method === 'flick' || (this.led === 'mouse' && this.method === 'pull') || (this.led === 'mouse' && this.m.constructor !== makeMethodKind(this.method)))) this.handOff(); // another method was chosen in the settings
    if (this.pull.active && this.led === 'mouse' && this.method !== 'pull') this.handOff();
    if (this.m && this.led === 'mouse' && this.m.phase === 'point' && this.mouse) this.pointAt(this.mouse, performance.now()); // the camera may still be settling
    const r = 1.3 * dt, L = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0), U = (this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0);
    if (this.led === 'keys' && L) { this.heldFor += dt; const g = Math.min(1, Math.max(0, this.heldFor - 0.22) / 0.5); if (g) this.nudge(L * KEYS.aim * g * dt); }
    if (!this.aiming && (L || U)) { if (this.close) this.peer.to(this.peer.x + L * r * 0.8, this.peer.y + U * r * 0.8); else this.leanBy(L * r, -U * r, false); }
    const s = (this.keys.has('d') ? 1 : 0) - (this.keys.has('a') ? 1 : 0);
    if (s && this.h.ready() && !this.aiming && !this.placing && this.stage === 'float') { this.keyed = true; this.step(s * 0.55 * dt); this.peer.to(this.place * 0.6, 0); }
    // The camera leans while the disc floats, so where the pointer points is worked out afresh for every picture.
    else if (this.stage === 'float' && !this.keyed && this.h.ready()) { if (this.placing) this.floatTo(this.finger); else if (this.mouse && !this.touch && !this.drags.size) this.floatTo(this.mouse.x); }
    this.shown += (this.place - this.shown) * (1 - Math.exp(-dt * 38)); if (Math.abs(this.place - this.shown) < 1e-5) this.shown = this.place;
  }
  /** Keys: move along the line; if that lands on a blocked stretch, go on to its far side instead of sticking to the near one. */
  private step(d: number) {
    const seat = this.h.seat(), b = this.h.board(), from = this.place;
    for (let i = 1; i < 60; i++) { const want = clampPlace(from + d * i), p = nearestFreePlace(b, seat, want); if ((p - from) * d > 0) { this.setPlace(p); return; } if (want === clampPlace(want + d)) return; }
  }

  dispose() { for (const f of this.off) f(); }
}
export { BOARD };
