/** ?speed in the address: a small readout of how fast this device draws, with a button that copies the numbers. Without it nothing here runs. */
import type * as THREE from 'three';
export interface Numbers { /** pictures a second */ fps: number; /** of every hundred pictures the slowest one, ms */ worst: number; /** of every hundred, how many came late (over one and a half times the usual) */ late: number }
/** From the times between pictures, in ms. */
export function numbers(gaps: readonly number[]): Numbers {
  if (!gaps.length) return { fps: 0, worst: 0, late: 0 };
  const s = [...gaps].sort((a, b) => a - b), mid = s[s.length >> 1]!, sum = s.reduce((a, b) => a + b, 0);
  return { fps: 1000 * s.length / sum, worst: s[Math.min(s.length - 1, Math.floor(s.length * 0.99))]!, late: 100 * s.filter((x) => x > mid * 1.5).length / s.length };
}
export const wanted = (search: string) => /[?&]speed\b/.test(search);
const mid = (l: number[]) => (l.length ? [...l].sort((a, b) => a - b)[l.length >> 1]! : NaN), ms = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : '?');

export class Speed {
  private el = document.createElement('div'); private text = document.createElement('pre'); private gaps: number[] = []; private all: number[] = []; private cpu: number[] = []; private pans: number[] = []; /** late pictures during a pan: gap/our own work, ms */ private bad: string[] = []; private usual = 16.7; /** longer stops: how long, when, and how many programs, pictures and shapes were new in the picture before it */ private stood: string[] = []; private had: readonly number[] = [0, 0, 0, 0]; private work = 0; private readonly from = performance.now(); private gpu: number[] = [];
  private last = 0; private shown = 0; private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null; private asked: WebGLQuery[] = []; private open: WebGLQuery | null = null; private gl: WebGL2RenderingContext; private chip = 'unknown';
  constructor(parent: HTMLElement, private r: THREE.WebGLRenderer, /** clips started so far */ private films: () => number, /** what the game has chosen for this device, one short line */ private about: () => string) {
    const gl = this.gl = r.getContext() as WebGL2RenderingContext; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    try { const x = gl.getExtension('WEBGL_debug_renderer_info'); this.chip = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/^ANGLE \(|, (Direct3D|OpenGL|Vulkan|D3D).*$/g, ''); } catch { /* some browsers hide it */ }
    this.el.style.cssText = 'position:absolute;left:max(6px,env(safe-area-inset-left));top:calc(92px + env(safe-area-inset-top));z-index:99;max-width:46vw;padding:6px 8px;background:#120b06d9;color:#fff3da;border-radius:8px;font:600 12px/1.35 ui-monospace,Menlo,Consolas,monospace';
    this.text.style.cssText = 'margin:0;font:inherit;white-space:pre-wrap;overflow-wrap:anywhere';
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Copy numbers'; b.style.cssText = 'margin-top:5px;min-height:32px;padding:4px 10px;border:0;border-radius:6px;background:#f0c070;color:#241408;font:700 13px/1 Cabin,system-ui,sans-serif';
    b.onclick = () => { const say = (t: string) => { b.textContent = t; setTimeout(() => { b.textContent = 'Copy numbers'; }, 1500); }; void Promise.resolve(navigator.clipboard?.writeText(this.report())).then(() => say(navigator.clipboard ? 'Copied' : 'Take a screenshot'), () => say('Take a screenshot')); };
    this.el.append(this.text, b); parent.appendChild(this.el);
  }
  /** Around the drawing of one picture. */
  begin() { if (!this.ext || this.asked.length > 6) return; const q = this.gl.createQuery(); if (!q) return; this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.open = q; }
  end(now: number, busy: number, /** the camera is on its way */ pan = false) {
    const gl = this.gl; if (this.open && this.ext) { gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.asked.push(this.open); this.open = null; }
    while (this.asked.length && gl.getQueryParameter(this.asked[0]!, gl.QUERY_RESULT_AVAILABLE)) { const q = this.asked.shift()!; if (!gl.getParameter(this.ext!.GPU_DISJOINT_EXT)) this.keep(this.gpu, Number(gl.getQueryParameter(q, gl.QUERY_RESULT)) / 1e6, 240); gl.deleteQuery(q); }
    const gap = now - this.last; this.last = now; if (gap > 0 && gap < 1000) { this.keep(this.gaps, gap, 240); this.keep(this.all, gap, 20000); this.keep(this.cpu, busy, 240); if (pan) { this.keep(this.pans, gap, 8000); }
      const i = this.r.info, n = [i.programs?.length ?? 0, i.memory.textures, i.memory.geometries, this.films()] as const; if (gap > 90) this.keep(this.stood, `${Math.round(gap)} ms at ${((now - this.from) / 1000).toFixed(0)} s${pan ? ' in a pan' : ''}, our work ${Math.round(this.work)}, new: ${n.map((x, k) => x - this.had[k]!).join('/')}`, 15); this.had = n; this.work = busy; if (pan && gap > this.usual * 1.6 && gap <= 90) this.keep(this.bad, `${Math.round(gap)}/${Math.round(busy)}`, 12); }
    if (now - this.shown > 500) { this.shown = now; this.usual = mid(this.gaps) || 16.7; this.text.textContent = this.lines(this.gaps); }
  }
  private keep<T>(l: T[], x: T, most: number) { l.push(x); if (l.length > most) l.shift(); }
  private lines(gaps: number[]): string {
    const n = numbers(gaps), i = this.r.info, c = this.r.domElement;
    return `${n.fps.toFixed(0)} per second\nslowest ${ms(n.worst)} ms, late ${n.late.toFixed(1)}%\ngraphics ${ms(mid(this.gpu))} ms, game ${ms(mid(this.cpu))} ms\n${c.width}x${c.height}, ${this.about()}\n${i.render.calls} draws, ${(i.render.triangles / 1000).toFixed(0)}k triangles, ${i.memory.textures} textures`;
  }
  /** Everything since the start, for the button. */
  report(): string { return `Crokinole speed\n${this.chip}\n${navigator.userAgent}\nscreen ${innerWidth}x${innerHeight} at ${devicePixelRatio}\nNOW\n${this.lines(this.gaps)}\nWHOLE TIME (${(this.all.reduce((a, b) => a + b, 0) / 1000).toFixed(0)} s)\n${this.lines(this.all).split('\n').slice(0, 2).join('\n')}\nCAMERA MOVING (${this.pans.length} pictures)\n${this.lines(this.pans).split('\n').slice(0, 2).join('\n')}\nlate ones, gap/work: ${this.bad.join(' ') || 'none'}\nSTOPS (new programs/textures/shapes/films)\n${this.stood.join('\n') || 'none'}`; }
  dispose() { this.el.remove(); for (const q of this.asked) this.gl.deleteQuery(q); }
}
