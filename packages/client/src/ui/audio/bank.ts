/** Every hit rendered ahead of time, several of each kind at several speeds, so that a hit on the board costs nothing but playing it. */
import { renderHit, renderTick, strength, type HitKind, type TickKind } from './dsp.ts';

export type BankKind = HitKind | TickKind;
interface Take { buffer: AudioBuffer; peak: number }
/** The speeds rendered, m/s, and how many of each. What lies between two is the nearer one, turned up or down. */
const PLAN: Record<BankKind, { speeds: number[]; takes: number }> = {
  tap: { speeds: [1], takes: 4 }, down: { speeds: [0.3], takes: 4 }, flick: { speeds: [0.4, 1.1, 2.6], takes: 3 }, disc: { speeds: [0.1, 0.35, 1, 2.2, 4.2], takes: 4 }, hole: { speeds: [0.35, 1.5], takes: 3 },
  peg: { speeds: [0.1, 0.35, 1, 2.2, 4.2], takes: 3 }, rail: { speeds: [0.35, 1, 2.5], takes: 3 }, rim: { speeds: [0.15, 0.6, 2], takes: 3 }, ditch: { speeds: [0.3, 1, 2.8], takes: 3 }, count: { speeds: [1], takes: 4 },
};
const KINDS = Object.keys(PLAN) as BankKind[];
export class Bank {
  private takes = new Map<string, Take[]>(); private last = new Map<string, number>();
  constructor(private ctx: BaseAudioContext) {}
  private render(kind: BankKind, speed: number): Take {
    const sr = this.ctx.sampleRate, all = kind === 'tap' || kind === 'count' ? renderTick(kind, sr) : renderHit(kind, speed, sr); let peak = 0; for (const x of all) peak = Math.max(peak, Math.abs(x));
    let end = all.length; while (end > 64 && Math.abs(all[end - 1]!) < peak * 0.0012) end--; // nothing to hear in the rest
    const data = all.subarray(0, end), f = Math.min(end, Math.round(sr * 0.003)); for (let i = 0; i < f; i++) data[end - 1 - i]! *= i / f;
    const buffer = this.ctx.createBuffer(1, end, sr); buffer.getChannelData(0).set(data);
    const take = { buffer, peak }, key = `${kind}${speed}`, have = this.takes.get(key); if (have) have.push(take); else this.takes.set(key, [take]); return take;
  }
  /** Renders one more; false when there is no more to do. One of every kind and speed comes first. */
  next(): boolean {
    for (let n = 0; n < 4; n++) for (const k of KINDS) { const p = PLAN[k]; if (n < p.takes) for (const v of p.speeds) if ((this.takes.get(`${k}${v}`)?.length ?? 0) <= n) { this.render(k, v); return true; } }
    return false;
  }
  /** The one to play, never the same twice running. gain and tone (dB of brightness) make up for the difference in speed. */
  pick(kind: BankKind, speed: number): Take & { gain: number; tone: number } {
    const v = Math.min(5, Math.max(0.02, Number.isFinite(speed) ? speed : 0)), far = (s: number) => Math.abs(Math.log(s / v)), near = PLAN[kind].speeds.reduce((a, s) => (far(s) < far(a) ? s : a)), key = `${kind}${near}`;
    const list = this.takes.get(key) ?? [this.render(kind, near)], was = this.last.get(key) ?? -1; let i = Math.floor(Math.random() * list.length); if (i === was) i = (i + 1) % list.length; this.last.set(key, i);
    const hit = kind !== 'tap' && kind !== 'count'; return { ...list[i]!, gain: hit ? strength(kind, v) / strength(kind, near) : 1, tone: hit ? Math.max(-4, Math.min(4, Math.log2(v / near) * 2.2)) : 0 };
  }
}
