/**
 * Browsers that cannot build graphics programs side by side (Firefox on Windows has no KHR_parallel_shader_compile). There every question about a program
 * stands still until all the programs handed over before it are built: the page froze for many seconds, and Firefox showed no loading screen meanwhile.
 * So here compileShader and linkProgram only note what is to be done. drain() does it, one program at a time, and asks about it only when the browser has said
 * that it is through. Whoever cannot wait (a picture that needs the program now) gets it built on the spot, and only that one.
 */
type GL = WebGL2RenderingContext;
const nap = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export class OneLine {
  private wait = new Map<WebGLProgram, () => void>(); private job: Promise<void> | null = null;
  /** Programs built, and those somebody could not wait for. */ built = 0; forced = 0;
  private link: GL['getProgramParameter'];

  constructor(private gl: GL) {
    const compile = gl.compileShader.bind(gl), link = gl.linkProgram.bind(gl), noted = new WeakSet<WebGLShader>(), g = gl as unknown as Record<string, (...a: unknown[]) => unknown>;
    gl.compileShader = (s) => { noted.add(s); };
    gl.linkProgram = (p) => { const shaders = gl.getAttachedShaders(p) ?? []; this.wait.set(p, () => { for (const s of shaders) if (noted.delete(s)) compile(s); link(p); this.built++; }); };
    this.link = gl.getProgramParameter.bind(gl);
    for (const k of ['getProgramParameter', 'getProgramInfoLog', 'useProgram', 'getUniformLocation', 'getAttribLocation', 'getActiveUniform', 'getActiveAttrib', 'getUniformBlockIndex', 'validateProgram']) {
      const f = g[k]!.bind(gl); g[k] = (p, ...a) => { if (p && this.wait.has(p as WebGLProgram)) { this.forced++; this.build(p as WebGLProgram); } return f(p, ...a); };
    }
    const about = gl.getShaderParameter.bind(gl); gl.getShaderParameter = (s, k) => { if (noted.delete(s)) compile(s); return about(s, k); };
    const drop = gl.deleteProgram.bind(gl); gl.deleteProgram = (p) => { if (p) this.wait.delete(p); drop(p); };
  }
  private build(p: WebGLProgram): void { const f = this.wait.get(p); this.wait.delete(p); f?.(); }
  get left(): number { return this.wait.size; }

  /** Resolves when the graphics card has done all it was given; the page goes on meanwhile. */
  async through(most = 90_000): Promise<void> {
    const gl = this.gl, s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!s) return; gl.flush();
    for (const t = performance.now(); performance.now() - t < most && !gl.isContextLost();) { await nap(4); if (gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED) break; }
    gl.deleteSync(s);
  }
  /** Builds whatever is noted, strictly one after the other. */
  drain(): Promise<void> {
    return (this.job ??= (async () => {
      try { while (this.wait.size && !this.gl.isContextLost()) { const p = this.wait.keys().next().value!; this.build(p); await this.through(); this.link(p, this.gl.LINK_STATUS); } }
      finally { this.job = null; }
    })());
  }
}

/** null where programs are built side by side: nothing is changed there. ?oneline tries it out anywhere. */
export function oneLine(gl: GL): OneLine | null { return !gl.getExtension('KHR_parallel_shader_compile') || /[?&]oneline\b/.test(globalThis.location?.search ?? '') ? new OneLine(gl) : null; }
