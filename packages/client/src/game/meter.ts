/** The power meter: a gauge that curves round the player's own disc and fills while he draws back. It is drawn over the picture, so neither the hand nor the rim covers it, and it is as easy to read on a phone as on a desk. */
export interface Dial { /** middle of the disc, and the radius of the curve, in screen pixels */ x: number; y: number; r: number; /** the angles where it begins (behind the disc) and ends (beside the arrow), radians, 0 = right, growing downward */ from: number; to: number; /** where the number stands */ tx: number; ty: number }
const RAD = Math.PI / 180;
/** Degrees from the way of the shot. The front stays open for the arrow; the empty end lies behind the disc. */
export const SWEEP = { from: 205, to: 38 } as const;
/** way: the way of the shot on the screen. disc: half the disc's width there. The curve is on the side where the hand is not. */
export function dial(x: number, y: number, way: { x: number; y: number }, disc: number, w: number, leftHanded = false): Dial {
  const a = Math.atan2(way.y, way.x), s = leftHanded ? 1 : -1, r = Math.min(74, Math.max(40, disc * 2.2)), from = a + s * SWEEP.from * RAD, to = a + s * SWEEP.to * RAD, mid = (from + to) / 2, out = r + 27;
  return { x, y, r, from, to, tx: Math.min(w - 22, Math.max(22, x + Math.cos(mid) * out)), ty: y + Math.sin(mid) * out };
}
const at = (d: Dial, u: number, r = d.r) => { const a = d.from + (d.to - d.from) * u; return `${(d.x + Math.cos(a) * r).toFixed(1)} ${(d.y + Math.sin(a) * r).toFixed(1)}`; };
/** The piece of the curve from its beginning to u (0..1). */
export const curve = (d: Dial, u: number) => `M${at(d, 0)}A${d.r} ${d.r} 0 ${Math.abs(d.to - d.from) * u > Math.PI ? 1 : 0} ${d.to > d.from ? 1 : 0} ${at(d, u)}`;
/** Ivory, amber, red: soft, middling, hard. */
export function tint(p: number): string {
  const S = [[255, 240, 205], [255, 176, 46], [240, 66, 24]] as const, k = Math.min(1, Math.max(0, p)) * 2, i = k < 1 ? 0 : 1, f = k - i;
  return `rgb(${S[i].map((v, n) => Math.round(v + (S[i + 1]![n]! - v) * f)).join(',')})`;
}

const NS = 'http://www.w3.org/2000/svg';
export class Meter {
  private el = document.createElementNS(NS, 'svg'); private bed = this.path('#1a0f08', 17, 0.82); private lane = this.path('#fff3da', 11, 0.2); private lit = this.path('#fff', 11, 1); private ticks = this.path('#1a0f08', 2, 0.75);
  private mark = this.path('#1a0f08', 2.5, 1); private num = document.createElementNS(NS, 'text'); private on = false; private was = '';
  constructor(parent: HTMLElement) {
    this.el.setAttribute('class', 'crok-meter'); this.el.setAttribute('aria-hidden', 'true');
    this.el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0;transition:opacity .16s;z-index:3;overflow:hidden';
    this.ticks.setAttribute('stroke-linecap', 'butt'); this.mark.setAttribute('fill', '#fff3da'); this.mark.setAttribute('stroke-linejoin', 'round'); this.mark.setAttribute('paint-order', 'stroke'); this.num.setAttribute('text-anchor', 'middle'); this.num.setAttribute('dominant-baseline', 'central');
    this.num.style.cssText = 'font:700 20px/1 Cabin,system-ui,sans-serif;font-variant-numeric:tabular-nums;fill:#fff3da;stroke:#1a0f08;stroke-width:5px;stroke-linejoin:round;paint-order:stroke';
    this.el.append(this.bed, this.lane, this.lit, this.ticks, this.mark, this.num); parent.appendChild(this.el);
  }
  private path(color: string, width: number, alpha: number) { const p = document.createElementNS(NS, 'path'); for (const [k, v] of Object.entries({ fill: 'none', stroke: color, 'stroke-width': width, 'stroke-opacity': alpha, 'stroke-linecap': 'round' })) p.setAttribute(k, String(v)); return p; }
  /** power: the very number the shot is made with; null hides it, still showing the last one while it fades. */
  show(power: number | null, d?: Dial, /** where the last shot was let go: a small mark on the outside */ last: number | null = null) {
    const on = power !== null; if (on !== this.on) { this.on = on; this.el.style.opacity = on ? '1' : '0'; }
    if (!on || !d) return;
    const p = Math.min(1, Math.max(0, power)), whole = curve(d, 1), key = `${whole}${p.toFixed(3)}${last ?? ''}`; if (key === this.was) return; this.was = key;
    this.bed.setAttribute('d', whole); this.lane.setAttribute('d', whole); this.lit.setAttribute('d', p > 0.004 ? curve(d, p) : ''); this.lit.setAttribute('stroke', tint(p));
    this.ticks.setAttribute('d', [0.25, 0.5, 0.75].map((u) => `M${at(d, u, d.r - 5.5)}L${at(d, u, d.r + 5.5)}`).join(''));
    if (last === null) this.mark.setAttribute('d', ''); else { const a = d.from + (d.to - d.from) * Math.min(1, Math.max(0, last)), pt = (q: number, r: number) => `${(d.x + Math.cos(q) * r).toFixed(1)} ${(d.y + Math.sin(q) * r).toFixed(1)}`; this.mark.setAttribute('d', `M${pt(a, d.r + 5)}L${pt(a - 0.085, d.r + 15)}L${pt(a + 0.085, d.r + 15)}Z`); }
    this.num.setAttribute('x', d.tx.toFixed(1)); this.num.setAttribute('y', d.ty.toFixed(1)); this.num.textContent = String(Math.round(p * 100));
  }
  dispose() { this.el.remove(); }
}
