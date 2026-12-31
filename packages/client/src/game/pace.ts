/**
 * How finely and how often the game is drawn. Evenness comes first: 60 pictures a second where the machine holds them, else a steady 30, never to and fro between the two.
 * Inside either, sharpness and effects go down one small step at a time, the least visible first. No screen needed here: scene.ts tells how long each picture took.
 */
export interface Level { /** share of the full width */ scale: number; /** samples of the soft room */ taps: number; ao: boolean; /** the picture pipeline of post.ts */ post: boolean }
export const FULL: Level = { scale: 1, taps: 30, ao: true, post: true };
const on = (scale: number, taps = 16, ao = true): Level => ({ scale, taps, ao, post: true }), off = (scale: number): Level => ({ scale, taps: 0, ao: false, post: false });

/** last60: the lowest step that is still worth having at 60 a second; below it 30 even ones look better. dense: more than one real pixel to a CSS pixel, where a smaller picture shows least. */
export function ladder(high: boolean, dense: boolean): { levels: Level[]; last60: number } {
  if (!high) return { levels: [1, 0.92, 0.84, 0.76, 0.68, 0.6].map(off), last60: 3 };
  const top = dense ? [FULL, on(0.9, 30), on(0.9), on(0.82), on(0.75), on(0.67)] : [FULL, on(1), on(0.9), on(0.82), on(0.77)], levels = [...top, on(top[top.length - 1]!.scale, 12, false), off(0.86), off(0.74), off(0.64), off(0.6)];
  return { levels, last60: dense ? top.length - 1 : top.length + 1 };
}

/** A phone draws no more pixels than this, however it is held: a folding phone on its side has two fifths more of them than upright, and could not keep up. The answer is the share of the width. */
export const PIXELS = 1.1e6;
export const budget = (w: number, h: number) => Math.min(1, Math.sqrt(PIXELS / Math.max(1, w * h)));

const RATES = [60, 72, 90, 120, 144, 165, 240], S60 = 1000 / 60, S30 = 1000 / 30;
/** Milliseconds between two pictures of the display, from what the browser's clock said. A slow machine never shows it: then 60 is assumed. */
export function beatOf(gaps: readonly number[]): number {
  if (gaps.length < 20) return S60; const s = [...gaps].sort((a, b) => a - b), g = s[Math.floor(s.length * 0.2)]!; if (g > 15) return S60;
  return 1000 / RATES.reduce((a, b) => (Math.abs(1000 / b - g) < Math.abs(1000 / a - g) ? b : a));
}

/** Milliseconds looked at before anything is decided, and how many good looks in a row it takes to try one step better. */
const LOOK = 1000, GOOD = 8;
export class Pace {
  level: number; /** 30 a second, for good */ half = false; beat = S60;
  private gaps: number[] = []; private prev = -1; private drawn = -1; private t = 0; private n = 0; private late = 0; private slow = 0; private good = 0; private rest = 1; private best = 0; private raised = false; private back = 0;
  /** save: no more than 60 a second even where the display could (phones, a laptop on its battery). */
  constructor(readonly levels: readonly Level[], private last60: number, start: number, public save: boolean) { this.level = Math.min(start, levels.length - 1); }
  get now(): Level { return this.levels[this.level]!; }
  /** Milliseconds a picture may take. */
  get goal(): number { return this.half ? S30 : S60; }
  /** Every how many pictures of the display one of ours comes. 90 a second divides into neither, so there it is all of them or a third. */
  get every(): number { return this.half ? Math.max(1, Math.round(S30 / this.beat)) : this.save ? Math.max(1, Math.floor((S60 * 1.03) / this.beat)) : 1; }
  /** Called for every picture of the display: is it time for one of ours? By the clock and not by counting, so a late one is not followed by another gap. */
  due(at: number): boolean {
    if (this.prev >= 0) { const g = at - this.prev; if (g > 2 && g < 100) { this.gaps.push(g); if (this.gaps.length >= 60) { this.beat = beatOf(this.gaps); this.gaps.length = 0; } } } this.prev = at;
    if (this.drawn >= 0 && at - this.drawn < (this.every - 0.5) * this.beat) return false; this.drawn = at; return true;
  }
  /** One picture took this long. held: a disc is in somebody's hand or on its way, nothing may change now. True: there is a new level. */
  note(ms: number, held: boolean): boolean {
    if (held) { this.t = this.n = this.late = 0; return false; }
    this.t += ms; this.n++; if (ms > this.goal * 1.35) this.late++; if (this.t < LOOK) return false;
    const share = this.late / this.n; this.t = this.n = this.late = 0; if (this.rest > 0) { this.rest--; return false; } // the pictures right after a change are never even
    this.slow = share > 0.15 ? this.slow + (share > 0.4 ? 2 : 1) : 0; this.good = share < 0.03 ? this.good + 1 : 0;
    if (this.slow >= 2) return this.down();
    if (this.good >= GOOD && this.level > this.best) return this.up(); return false;
  }
  private set(level: number): boolean { const was = this.level; this.level = level; this.slow = this.good = 0; this.rest = 1; return was !== level; }
  private down(): boolean {
    if (this.raised) { this.raised = false; this.best = this.level + 1; } // that was too much for it: not again and again
    if (!this.half && this.level >= this.last60) { this.half = true; this.best = 0; this.set(Math.ceil(this.last60 / 3)); return true; }
    return this.set(Math.min(this.levels.length - 1, this.level + 1));
  }
  private up(): boolean { const to = this.levels[this.level - 1]!; if (to.post && !this.now.post && this.back++) { this.best = this.level; return false; } this.raised = true; return this.set(this.level - 1); }
  /** Far too slow: everything optional goes at once. */
  shed(): void { this.set(this.levels.length - 1); }
}
