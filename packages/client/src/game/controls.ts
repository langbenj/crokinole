/**
 * Pointer, touch, wheel and keyboard. A turn has three steps:
 *   float  the disc hangs over the line and follows the mouse; a click sets it down
 *   set    the disc stays where it is; a click on it puts the hand on it, a right-click (or a long press) picks it up again
 *   armed  the hand is on the disc. Moving the mouse away from it gives direction and power, a click shoots, a right-click takes the hand off.
 *          Holding the button (or a finger) from the disc, pulling back and letting go does the same.
 * The keyboard has the same steps: Enter goes on and shoots, the arrows aim and pull, Escape goes back.
 * All through my turn the mouse also moves the head, so the camera leans with it; on the other player's turn a drag leans.
 * The camera can only be reached through Lean and Peer.
 */
import { BOARD, DISC, clampPlace, nearestFreePlace, placePosition, type Disc, type Pose, type Seat, type Shot } from './core.ts';
import { FEEL, PullAim, SwipeAim, type Vec2 } from './aim.ts';
import type { Lean } from './lean.ts';
import { BENT, Peer, WARN } from './peer.ts';
import type { View } from './view.ts';

export interface ControlHost {
  canvas: HTMLCanvasElement; view: View; lean: Lean;
  seat(): Seat; board(): Disc[];
  /** My turn, nothing moving, match view. */
  ready(): boolean;
  options(): { realFlick: boolean; sensitivity: number; leftHanded: boolean };
  shoot(s: Shot): void;
  /** The disc went down on the wood. */
  setDown?(): void;
  /** A click that could not shoot because there is no power yet. */
  nothing?(): void;
}
export type Stage = 'float' | 'set' | 'armed';
/** press: down, but not yet known to be a click or a drag. A drag that starts off the disc leans. */
type Drag = { id: number; kind: 'aim' | 'place' | 'lean' | 'thumb' | 'press'; x: number; y: number; touch: boolean; look: boolean; disc?: boolean; t?: number };
const HOLD_MS = 450, FREE = WARN - 0.03;
/** A press that moves less than this is a click. Pixels. */
const CLICK = { mouse: 5, touch: 11 } as const;
/** A press on the disc that is over this soon (ms) and went no farther than this (px) was a click, however shaky, and not a shot. */
const QUICK_CLICK = { ms: 260, px: 34 } as const;
/** Keyboard: radians and share of full power per second while an arrow is held. */
const KEYS = { aim: 0.42, power: 0.55 } as const;
/** Board metres per screen pixel at the disc, frozen when it is grabbed. */
interface Grab { a: number; b: number; c: number; d: number; m: number; ox: number; oy: number }

const TYPING = 'input,textarea,select,[contenteditable=""],[contenteditable=true]';
/** Lean per screen: a drag across this share of the screen reaches the end of the free part and starts to feel heavy. */
const LEAN_SPAN = 0.55;
/** On my turn a finger that looks around needs about three quarters of the screen to go off the chair. */
const TOUCH_LOOK = 0.55;

export class Controls {
  place = 0; aim = 0;
  readonly pull = new PullAim(); readonly swipe = new SwipeAim();
  private drags = new Map<number, Drag>(); private grab: Grab | null = null; private keys = new Set<string>();
  private shown = 0; private off: Array<() => void> = []; private wheelEl: HTMLDivElement; private wheelPos = 0;
  hover: 'disc' | 'arc' | null = null; onDisc = false; stage: Stage = 'float'; touch = false;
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
    on(c, 'dragstart', (e: Event) => e.preventDefault());
    on(c, 'wheel', (e: WheelEvent) => { e.preventDefault(); if (this.aiming) this.nudge(-Math.sign(e.deltaY || e.deltaX) * Math.max(1, Math.min(5, Math.round(Math.abs(e.deltaY || e.deltaX) / 100))) * FEEL.notch);  }, { passive: false });
    on(c, 'pointerleave', () => { if (!this.drags.size) this.peer.settle(); });
    for (const k of ['gesturestart', 'gesturechange']) on(c, k, (e: Event) => e.preventDefault(), { passive: false });
    on(window, 'keydown', (e: KeyboardEvent) => this.key(e, true));
    on(window, 'keyup', (e: KeyboardEvent) => this.key(e, false));
    on(window, 'blur', () => this.dropAll());
    on(document, 'visibilitychange', () => { if (document.hidden) this.dropAll(); });

    const w = this.wheelEl = document.createElement('div'); w.setAttribute('role', 'slider'); w.setAttribute('aria-label', 'Fine aim'); w.className = 'crok-thumb';
    w.style.cssText = 'position:absolute;width:168px;height:54px;border-radius:27px;touch-action:none;opacity:0;pointer-events:none;transition:opacity .15s;z-index:5;'
      + 'background:linear-gradient(90deg,rgba(0,0,0,.75),rgba(0,0,0,0) 28%,rgba(0,0,0,0) 72%,rgba(0,0,0,.75)),repeating-linear-gradient(90deg,#6b4a2c 0 2px,#c49a66 2px 5px,#8c6238 5px 9px);box-shadow:0 2px 10px rgba(0,0,0,.6),inset 0 0 0 1px rgba(255,220,170,.35)';
    (c.parentElement ?? document.body).appendChild(w);
    on(w, 'pointerdown', (e: PointerEvent) => { if (!this.aiming || !Number.isFinite(e.clientX)) return; e.preventDefault(); try { w.setPointerCapture(e.pointerId); } catch { /* synthetic */ } this.drags.set(e.pointerId, { id: e.pointerId, kind: 'thumb', x: e.clientX, y: e.clientY, touch: true, look: false }); });
    on(w, 'pointermove', (e: PointerEvent) => { const d = this.drags.get(e.pointerId); if (d?.kind !== 'thumb' || !Number.isFinite(e.clientX)) return; const dx = e.clientX - d.x; d.x = e.clientX; this.wheelPos += dx; w.style.backgroundPosition = `0 0,${this.wheelPos}px 0`; this.nudge(dx * (FEEL.notch / 4)); });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) on(w, k, (e: PointerEvent) => { if (this.drags.get(e.pointerId)?.kind === 'thumb') this.drags.delete(e.pointerId); });
  }

  /** My turn: bent over the board. The mouse moves the disc while it floats and the head all the time. */
  get close() { return this.h.view.kind === 'match' && this.h.view.closeTo > 0; }
  engage(on: boolean) {
    const v = this.h.view, to = on && v.kind === 'match' && !this.peer.fallen ? 1 : 0; if (to === v.closeTo) return; v.closeTo = to;
    if (to) { this.releaseDrag('lean'); this.h.lean.hold(false); this.peer.begin(); if (this.mouse && !this.touch) this.peerAt(this.mouse); } else this.h.lean.recentre();
  }
  private peerAt(p: { x: number; y: number }) {
    const c = this.h.canvas, w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight), x = (p.x / w) * 2 - 1, y = (p.y / h) * 2 - 1;
    // Wherever the line ends on this window, bringing a disc to its end never costs the balance: the free part reaches at least that far.
    const v = this.h.view, end = Math.min(0.9, v.lineEnd({ side: 0, forward: BENT, rise: 0, yaw: 0 }, { x: 0, z: 0.15 }) + 0.05), a = Math.abs(x), u = end <= FREE ? a : a <= end ? (a / end) * FREE : FREE + ((a - end) / (1 - end)) * (1 - FREE);
    this.peer.to(Math.sign(x) * u, y);
    if (p.x > w - Math.max(150, w * 0.1) && p.y < Math.max(130, h * 0.2)) this.peer.settle(); // on the way to the buttons in the corner
  }
  get aiming() { return this.pull.active || this.swipe.active; }
  /** The hand is on the disc with no button held: the mouse, or the keyboard, aims. */
  led: 'mouse' | 'keys' | null = null;
  /** What the player is using, for the words on the screen. A held button lets go to shoot, as a finger does. */
  get by(): 'mouse' | 'touch' | 'keys' { return this.led === 'keys' || (this.keyed && !this.led) ? 'keys' : this.touch || (this.aiming && !this.led) ? 'touch' : 'mouse'; }
  get power() { return this.pull.active ? this.pull.power : null; }
  get pressing() { for (const d of this.drags.values()) if (d.kind === 'press') return true; return false; }
  get placing() { for (const d of this.drags.values()) if (d.kind === 'place') return true; return false; }
  get leaning() { for (const d of this.drags.values()) if (d.kind === 'lean') return true; return false; }
  /** Where the disc is drawn: follows the finger exactly, and takes a few frames only when it hops over a blocked place. */
  get shownPlace() { return this.shown; }

  /** A new turn: disc back to the middle of the quadrant, or as near as the discs allow. */
  reset() {
    this.cancel(); this.stage = 'float'; this.releaseDrag('place'); this.releaseDrag('press'); this.place = nearestFreePlace(this.h.board(), this.h.seat(), 0); this.aim = 0;
    if (this.mouse && !this.touch) this.floatTo(this.mouse.x); this.shown = this.place;
  }
  /** While it floats the disc keeps under the mouse, left to right, wherever on the screen the mouse is. */
  private floatTo(x: number) {
    const v = this.h.view, seat = this.h.seat(), at = (a: number) => { const p = placePosition(seat, a); return v.project(p.x, DISC.h / 2, p.z).x; };
    let lo = clampPlace(-9), hi = clampPlace(9); for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (at(m) < x) lo = m; else hi = m; } this.setPlace((lo + hi) / 2);
  }
  private setDown() { if (this.stage !== 'float') return; this.stage = 'set'; this.h.setDown?.(); }
  /** The disc is in the hand again and goes where the pointer goes. False if it was not down. */
  pickUp(): boolean {
    if (!this.h.ready() || this.aiming || this.stage === 'float') return false;
    this.stage = 'float'; this.hover = null; this.keyed = false; if (this.mouse && !this.touch) this.floatTo(this.mouse.x); return true;
  }
  private holdTimer = 0; private keyed = false; private heldFor = 0; private finger = 0;
  /** One step on, for the keyboard; false when there is nothing to do. */
  private next(): boolean { if (!this.h.ready() || this.aiming) return false; if (this.stage === 'float') this.setDown(); else if (this.stage === 'set') this.handOn(); else return false; return true; }
  private back(): boolean { if (!this.h.ready()) return false; if (this.stage === 'armed') this.handOff(); else return this.pickUp(); return true; }
  /** Keyboard: straight at the middle hole, no power yet. With the real flick on, only the arrow. */
  private handOn() { this.stage = 'armed'; if (this.h.options().realFlick) return; this.pull.begin(this.place, false, FEEL.fullMax, performance.now()); this.aim = 0; this.led = 'keys'; }
  /** The mouse may be anywhere by now, so it has to come back to the middle before it can cost the balance. */
  private handOff() { this.cancel(); this.stage = 'set'; this.peer.park(); }
  private shootNow(t: number) {
    if (!this.h.ready()) return; if (this.pull.power === null) { this.h.nothing?.(); return; }
    const s = this.pull.release(t); if (s) this.fire(s);
  }
  cancel() { this.led = null; this.pull.cancel(); this.swipe.cancel(); this.aim = 0; this.grab = null; this.releaseDrag('aim'); this.releaseDrag('thumb'); this.thumb(false); }
  private releaseDrag(kind: Drag['kind']) { for (const [id, d] of this.drags) if (d.kind === kind) this.drags.delete(id); }
  /** The window lost the keyboard or went out of sight. A hand that is on the disc stays there; nothing is ever shot by this. */
  private dropAll() { if (!this.led) this.cancel(); this.drags.clear(); this.keys.clear(); this.h.lean.hold(false); }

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
    if (e.button === 2 && this.stage === 'armed' && this.h.ready()) { this.handOff(); this.h.canvas.style.cursor = 'default'; return; }
    if (this.led && e.button === 0) {
      if (this.led === 'mouse' && !touch) { this.shootNow(e.timeStamp); return; }
      this.cancel(); if (this.pick(p.x, p.y, touch) === 'disc') { this.take(e, p, touch); return; } // another hand takes over
    }
    if (e.button === 2 && this.pickUp()) { this.h.canvas.style.cursor = 'grabbing'; return; }
    const free = e.button === 0 && !this.aiming && !this.placing && !this.pressing && this.h.ready(), what = free ? this.pick(p.x, p.y, touch) : null;
    if (free && this.stage === 'armed' && (what === 'disc' || (what === null && this.h.options().realFlick && this.behindDisc(p)))) { this.take(e, p, touch); return; }
    if (free && this.stage === 'set' && what === 'disc' && !touch && !this.h.options().realFlick) { this.stage = 'armed'; this.take(e, p, touch); return; }
    if (free && this.stage === 'float' && touch && what) { this.finger = p.x; this.drags.set(e.pointerId, { id: e.pointerId, kind: 'place', ...p, touch, look: false }); this.floatTo(p.x); return; }
    if (free) { this.drags.set(e.pointerId, { id: e.pointerId, kind: 'press', ...p, touch, look: false, disc: this.stage === 'set' && what === 'disc' });
      clearTimeout(this.holdTimer); const id = e.pointerId, held = this.drags.get(id)!;
      if (touch && held.disc) this.holdTimer = window.setTimeout(() => { if (this.drags.get(id) === held && held.kind === 'press' && this.pickUp()) { held.kind = 'place'; this.finger = held.x; } }, HOLD_MS);
      return;
    }
    if (this.h.view.kind !== 'match' || this.peer.fallen || (this.close && !touch)) return;
    this.drags.set(e.pointerId, { id: e.pointerId, kind: 'lean', ...p, touch, look: e.button === 2 }); this.h.lean.hold(true);
  }

  private behindDisc(p: { x: number; y: number }) {
    if (!this.h.ready()) return false;
    const g = this.h.view.hit(p.x, p.y), d = placePosition(this.h.seat(), this.place), k = this.h.seat() === 0 ? 1 : -1; if (!g) return false;
    const u = (g.x - d.x) * k, v = (g.z - d.z) * k; return v > 0 && Math.hypot(u, v) < 0.12 && Math.abs(u) < v + 0.02;
  }

  private take(e: PointerEvent, p: { x: number; y: number }, touch: boolean) {
    const { view } = this.h, seat = this.h.seat(), d = placePosition(seat, this.place), y = DISC.h / 2, o = view.project(d.x, y, d.z), k = seat === 0 ? 1 : -1, h = 0.002;
    // How a small move on the board shows on the screen, turned round to read the pointer in board terms.
    const X = view.project(d.x + h * k, y, d.z), Z = view.project(d.x, y, d.z + h * k);
    const xu = (X.x - o.x) / h, yu = (X.y - o.y) / h, xv = (Z.x - o.x) / h, yv = (Z.y - o.y) / h, det = xu * yv - xv * yu; if (!(Math.abs(det) > 1)) return;
    const real = this.h.options().realFlick, m = 1 / Math.sqrt(Math.abs(det));
    this.grab = { a: yv / det, b: -xv / det, c: -yu / det, d: xu / det, m, ox: real ? o.x : p.x, oy: real ? o.y : p.y };
    this.drags.set(e.pointerId, { id: e.pointerId, kind: 'aim', ...p, touch, look: false, t: e.timeStamp });
    const t = e.timeStamp;
    if (real) this.swipe.begin(this.place, this.toPull(p, 1), t, this.aim);
    else {
      const under = Math.max(40, this.h.canvas.clientHeight - p.y - 12), reach = Math.hypot(this.grab.b, this.grab.d) * under / m;
      const s = Math.min(3, Math.max(0.3, this.h.options().sensitivity || 1));
      this.pull.begin(this.place, touch, Math.min(FEEL.fullMax, Math.max(FEEL.fullMin * 0.75, reach * 0.94)) / s, t);
      if (touch) this.thumb(true, p.x);
    }
    this.aim = this.pull.active ? this.pull.aim : this.aim;
  }
  private toPull(p: { x: number; y: number }, scale: number): Vec2 { const g = this.grab!, dx = p.x - g.ox, dy = p.y - g.oy; return { u: (g.a * dx + g.b * dy) * scale, v: (g.c * dx + g.d * dy) * scale }; }

  private move(e: PointerEvent) {
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    const d = this.drags.get(e.pointerId), p = this.at(e);
    if (e.pointerType === 'mouse') { this.mouse = p; this.touch = false; this.keyed = false; }
    if (!d) {
      if (e.pointerType !== 'mouse' || this.drags.size) return; const on = this.h.ready();
      if (this.led) { if (this.led === 'mouse' && on) this.follow(e); return; }
      if (this.close) this.peerAt(p);
      if (on && this.stage === 'float') { this.floatTo(p.x); this.hover = null; this.h.canvas.style.cursor = 'grabbing'; return; }
      this.hover = this.pick(p.x, p.y, false); this.h.canvas.style.cursor = this.hover === 'disc' ? (this.stage === 'armed' ? 'grab' : 'pointer') : 'default'; return;
    }
    if (d.kind === 'press') {
      if (Math.hypot(p.x - d.x, p.y - d.y) < (d.touch ? CLICK.touch : CLICK.mouse)) return;
      if (d.disc && d.touch && !this.h.options().realFlick && this.h.ready()) { clearTimeout(this.holdTimer); this.stage = 'armed'; this.take(e, { x: d.x, y: d.y }, true); if (this.grab) this.follow(e); return; }
      if (d.disc) { d.look = true; return; } // it is down and stays down; look: no longer a click
      if (!d.touch) { if (this.close) this.peerAt(p); return; }
      d.kind = 'lean'; d.x = p.x; d.y = p.y; this.h.lean.hold(true); return;
    }
    if (d.kind === 'place') { this.finger = p.x; const w = Math.max(1, this.h.canvas.clientWidth); this.peer.to(((p.x / w) * 2 - 1) * 0.5, 0); return; }
    if (d.kind === 'lean') {
      const c = this.h.canvas, s = Math.min(3, Math.max(0.3, this.h.options().sensitivity || 1)), dx = (p.x - d.x) / (c.clientWidth * LEAN_SPAN) * s, dy = (p.y - d.y) / (c.clientHeight * LEAN_SPAN) * s; d.x = p.x; d.y = p.y;
      if (this.close) { this.peer.to(this.peer.x - dx * TOUCH_LOOK, this.peer.y - dy); return; }
      this.leanBy(-dx, dy, d.look); return;
    }
    if (d.kind === 'aim') this.follow(e);
  }
  /** The pointer aims. */
  private follow(e: PointerEvent) {
    if (!this.grab) return;
    // Every sample the mouse or screen took since the last frame, not only the newest.
    const list = e.getCoalescedEvents?.() ?? []; const rect = this.h.canvas.getBoundingClientRect();
    for (const q of list.length ? list : [e]) {
      const pt = { x: q.clientX - rect.left, y: q.clientY - rect.top }, t = q.timeStamp || e.timeStamp;
      if (this.swipe.active) { const shot = this.swipe.move(this.toPull(pt, 1), t, 1 / this.grab.m); this.aim = this.swipe.aim; if (shot) { this.fire(shot); return; } }
      else this.pull.move(this.toPull(pt, 1 / this.grab.m), t);
    }
    if (this.pull.active) this.aim = this.pull.aim;
    this.lag = performance.now() - e.timeStamp; this.h.canvas.style.cursor = 'grabbing';
  }

  private up(e: PointerEvent) {
    const d = this.drags.get(e.pointerId); if (!d) return;
    // With a mouse, letting go of some other button changes nothing.
    if (d.kind === 'aim') {
      this.move(e); if (!this.drags.has(e.pointerId)) return;
      // No pull yet, or only a shaky click: the hand is on the disc now and the mouse leads it without the button.
      if (!d.touch && this.pull.active) { const p = this.at(e), far = Math.hypot(p.x - d.x, p.y - d.y); if (this.pull.power === null || (e.timeStamp - (d.t ?? 0) < QUICK_CLICK.ms && far < QUICK_CLICK.px)) { this.drags.delete(e.pointerId); this.led = 'mouse'; return; } }
      const shot = this.pull.active && this.h.ready() ? this.pull.release(e.timeStamp) : null;
      if (shot) this.fire(shot); else this.cancel(); // back on the disc: still ready to shoot
    } else if (d.kind === 'place') this.setDown();
    else if (d.kind === 'press' && this.h.ready()) {
      if (this.stage === 'float') { this.floatTo(d.x); this.setDown(); } else if (d.disc) { if (!d.look) this.stage = 'armed'; } else if (this.stage === 'armed') this.stage = 'set';
    }
    this.lost(e.pointerId);
  }
  private lost(id: number) {
    const d = this.drags.get(id); if (!d) return;
    if (d.kind === 'aim') { if (!d.touch && this.pull.active) this.led = 'mouse'; else this.cancel(); } // a lost mouse keeps its last aim
    this.drags.delete(id); if (!this.leaning && !this.leanKeys()) this.h.lean.hold(false);
  }
  private fire(s: Shot) { this.cancel(); this.h.shoot(s); }
  private nudge(r: number) { if (this.pull.active) { this.pull.nudge(r); this.aim = this.pull.aim; } else if (this.swipe.active) { this.swipe.nudge(r); this.aim = this.swipe.aim; } }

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
    if (!on) { this.keys.delete(k); if (!this.leaning && !this.leanKeys()) this.h.lean.hold(false); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.matches?.(TYPING)) return;
    if (k === 'Escape') { if (this.back()) e.preventDefault(); return; }
    if ((k === 'Enter' || k === ' ') && !e.repeat && (e.target === document.body || e.target === this.h.canvas)) { if (this.led) { this.shootNow(e.timeStamp); e.preventDefault(); } else if (this.next()) { this.keyed = true; e.preventDefault(); } return; }
    if (this.led === 'keys' && k.startsWith('Arrow')) { e.preventDefault(); if (!e.repeat) { this.keys.add(k); this.heldFor = 0; if (k === 'ArrowLeft' || k === 'ArrowRight') this.nudge((k === 'ArrowLeft' ? -1 : 1) * FEEL.notch); else { this.pull.wind((k === 'ArrowDown' ? 1 : -1) * 0.02, e.timeStamp); this.aim = this.pull.aim; } } return; }
    if (this.aiming && k.startsWith('Arrow')) { e.preventDefault(); this.nudge((k === 'ArrowLeft' || k === 'ArrowDown' ? -1 : 1) * FEEL.notch); return; }
    if (this.h.view.kind !== 'match') return;
    if (k.startsWith('Arrow')) { e.preventDefault(); this.keys.add(k); this.h.lean.hold(true); }
    else if (k === 'a' || k === 'd') this.keys.add(k);
    else if (k === 'c' || k === 'Home') this.h.lean.recentre();
  }

  update(dt: number) {
    const r = 1.3 * dt, L = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0), U = (this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0);
    if (this.led === 'keys' && (L || U)) { this.heldFor += dt; const g = Math.min(1, Math.max(0, this.heldFor - 0.22) / 0.5); if (g) { if (L) this.nudge(L * KEYS.aim * g * dt); if (U) this.pull.wind(U * KEYS.power * Math.max(0.5, g) * dt, performance.now()); } }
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

  private thumb(on: boolean, x = 0) {
    const w = this.wheelEl; w.style.opacity = on ? '1' : '0'; w.style.pointerEvents = on ? 'auto' : 'none';
    if (on) { const left = x > this.h.canvas.clientWidth * 0.62 || (x > this.h.canvas.clientWidth * 0.38 && !this.h.options().leftHanded); w.style.left = left ? '14px' : 'auto'; w.style.right = left ? 'auto' : '14px'; w.style.bottom = left ? '132px' : '162px'; } // above the score card, or above the power card
  }
  dispose() { for (const f of this.off) f(); this.wheelEl.remove(); }
}
export { BOARD };
