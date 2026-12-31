/**
 * The Shoot button: a turned wooden disc in the corner by the player's thumb. Holding it gives power, letting go shoots, sliding off it takes the power back.
 * It is the only thing on a phone that shoots, so a finger on the board can never do it by accident.
 */
import type { Dial } from './meter.ts';
export interface ThumbHost { /** The thumb is down; false when nothing can be shot now. */ hold(t: number): boolean; /** It came up on the button. */ letGo(t: number): void; /** It slid off, or was taken away. */ takeBack(): void }
export interface Spot { x: number; y: number; r: number }
/** How far beyond its edge the thumb may roll before that counts as sliding off, pixels, and how much farther out than the edge the curve of the power runs. */
export const THUMB = { slack: 30, out: 21, rim: 12 } as const;
/** Where it stands: the lower corner on the side of the shooting hand. On a rather square screen held upright the tray lies right across the foot of it, so there it goes above that. */
export function thumbSpot(w: number, h: number, e: { l: number; r: number; b: number }, leftHanded = false): Spot {
  const r = Math.min(54, Math.max(42, Math.min(w, h) * 0.09)), in_ = r + THUMB.out - 2 + THUMB.rim + (leftHanded ? e.l : e.r), foot = w < h * 1.15 && h < w * 1.5 ? h * 0.115 : 0;
  return { x: leftHanded ? in_ : w - in_, y: h - r - 14 - Math.max(e.b, foot), r };
}
/** The curve of the power stands round its upper side, where the thumb does not lie on it; the number on the side of the board. */
export function thumbDial(b: Spot, leftHanded = false): Dial {
  const s = leftHanded ? 1 : -1, RAD = Math.PI / 180, r = b.r + THUMB.out, A = -Math.PI / 2 + s * 112 * RAD, B = -Math.PI / 2 - s * 40 * RAD, n = -Math.PI / 2 + s * 52 * RAD, out = r + 27;
  return { x: b.x, y: b.y, r, from: A, to: B, tx: b.x + Math.cos(n) * out, ty: b.y + Math.sin(n) * out };
}

export class ThumbButton {
  readonly el = document.createElement('button'); private id = -1; private on = false; private key = ''; private probe = document.createElement('i'); spot: Spot = { x: 0, y: 0, r: 42 };
  constructor(parent: HTMLElement, wood: string, private h: ThumbHost) {
    const b = this.el; b.type = 'button'; b.className = 'crok-shoot'; b.tabIndex = -1; b.textContent = 'Shoot'; b.setAttribute('aria-label', 'Hold to shoot');
    b.style.cssText = `position:absolute;left:0;top:0;z-index:3;box-sizing:border-box;margin:0;padding:0;border-radius:50%;border:5px solid #6d4122;color:#3a1c0b;font-family:"Young Serif",Georgia,serif;font-weight:400;text-shadow:0 1px 0 #ffe9c480;background:radial-gradient(circle at 36% 26%,#fff6dc99,#fff0 46%),radial-gradient(circle at 50% 50%,#0000 62%,#5a2f1470 100%),#dfae6c url("${wood}") center/220%;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;outline:none;opacity:0;visibility:hidden;transition:opacity .18s,visibility .18s,transform .07s,box-shadow .07s`;
    this.probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;padding:0 env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'; this.sink(false);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.id >= 0 || e.button !== 0 || !this.on || !this.h.hold(e.timeStamp)) return; this.id = e.pointerId; try { b.setPointerCapture(e.pointerId); } catch { /* gone already */ } this.sink(true); });
    b.addEventListener('pointermove', (e) => { if (e.pointerId === this.id && this.off(e)) this.drop(); });
    b.addEventListener('pointerup', (e) => { if (e.pointerId !== this.id) return; if (this.off(e)) { this.drop(); return; } this.id = -1; this.sink(false); this.h.letGo(e.timeStamp); });
    for (const k of ['pointercancel', 'lostpointercapture'] as const) b.addEventListener(k, (e) => { if (e.pointerId === this.id) this.drop(); });
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); }); // a long press asks for one, and elsewhere that means the player has left
    parent.append(this.probe, b);
  }
  private off(e: PointerEvent) { const r = this.el.getBoundingClientRect(); return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) > this.spot.r + THUMB.slack; }
  private drop() { this.id = -1; this.sink(false); this.h.takeBack(); }
  private sink(d: boolean) { const { x, y, r } = this.spot, s = this.el.style; s.transform = `translate(${x - r}px,${y - r + (d ? 4 : 0)}px)`; s.boxShadow = d ? 'inset 0 2px 7px #3a1c0b90,0 1px 0 #4a2812,0 2px 5px #000a' : 'inset 0 0 0 1px #ffe2ae70,0 5px 0 #4a2812,0 10px 14px #000a'; }
  /** Every picture: shown or not, and where. */
  show(on: boolean, w: number, h: number, leftHanded: boolean): void {
    if (on !== this.on) { this.on = on; const s = this.el.style; s.opacity = on ? '1' : '0'; s.visibility = on ? 'visible' : 'hidden'; if (!on && this.id >= 0) { this.id = -1; } if (!on) this.sink(false); }
    const key = `${w},${h},${leftHanded}`; if (key === this.key) return; this.key = key; const c = getComputedStyle(this.probe), n = (v: string) => parseFloat(v) || 0;
    this.spot = thumbSpot(w, h, { l: n(c.paddingLeft), r: n(c.paddingRight), b: n(c.paddingBottom) }, leftHanded); const s = this.el.style; s.width = s.height = `${this.spot.r * 2}px`; s.fontSize = `${Math.round(this.spot.r * 0.5)}px`; this.sink(this.id >= 0);
  }
  dispose() { this.el.remove(); this.probe.remove(); }
}
