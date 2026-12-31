/**
 * One small image pipeline instead of a stack of passes:
 *   scene (HDR, multisampled) -> half-size contact shading -> soft room -> tone map -> SMAA -> up to full size, sharpened -> grain.
 * While the eyes stand still the room is drawn at most 30 times a second into a picture of its own, soft focus and all, and only the table, the people and
 * the discs are drawn every time, over it (backdrop.ts). While they move, everything is drawn in one go.
 * On 'low' none of it runs: the scene is drawn straight to the canvas.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ALL, BEHIND, Backdrop, FILL, MOVES, NEAR, STAY, STILL, Sight, way, type Way } from './backdrop.ts';
import { SHARPEN, UPSCALE } from './upscale.ts';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = `uniform sampler2D tDepth; uniform vec2 nf; uniform mat4 invP;
  float viewZ(vec2 u){ float d=texture2D(tDepth,u).x; return nf.x*nf.y/((nf.y-nf.x)*d-nf.y); }
  vec3 viewPos(vec2 u){ float z=viewZ(u); vec4 h=invP*vec4(u*2.-1.,0.,1.); vec3 r=h.xyz/h.w; return r*(z/r.z); }`;

/** One broken number in the picture would spread through every blur as a black patch: it is dropped here. */
const SANE = `vec3 sane(vec3 c){ return vec3(c.r>=0.&&c.r<=6e4?c.r:0., c.g>=0.&&c.g<=6e4?c.g:0., c.b>=0.&&c.b<=6e4?c.b:0.); }`;

/** Lays a finished picture, color and depth, under what is drawn next. Part of the scene, so that it is one and the same pass: phones pay dearly for a second one. */
function under(from: THREE.WebGLRenderTarget, layer: number): THREE.Mesh {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'under', depthFunc: THREE.AlwaysDepth, toneMapped: false, uniforms: { tC: { value: from.texture }, tD: { value: from.depthTexture } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: 'uniform sampler2D tC; uniform highp sampler2D tD; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); gl_FragColor=vec4(texelFetch(tC,p,0).rgb,1.); gl_FragDepth=texelFetch(tD,p,0).x; }' }));
  m.name = 'under'; m.frustumCulled = false; m.renderOrder = -1e4; m.layers.mask = layer; m.matrixAutoUpdate = false; return m;
}

export class Post {
  readonly hdr: THREE.WebGLRenderTarget; private ao: THREE.WebGLRenderTarget; private aoB: THREE.WebGLRenderTarget; private blur: THREE.WebGLRenderTarget; private ldr: THREE.WebGLRenderTarget; private aa: THREE.WebGLRenderTarget; private big: THREE.WebGLRenderTarget; private haze: THREE.WebGLRenderTarget[] = [];
  /** The room as it was last drawn, softened; and what stands still in it, not softened. */
  private room: THREE.WebGLRenderTarget; private fixed: THREE.WebGLRenderTarget; private lay: THREE.Mesh; private fill: THREE.Mesh;
  private q = new FullScreenQuad(); private smaa = new SMAAPass();
  private mAo: THREE.ShaderMaterial; private mAoB: THREE.ShaderMaterial; private mDof: THREE.ShaderMaterial; private mSoft: THREE.ShaderMaterial; private mKeep: THREE.ShaderMaterial; private mTone: THREE.ShaderMaterial; private mUp: THREE.ShaderMaterial; private mOut: THREE.ShaderMaterial; private mPick: THREE.ShaderMaterial; private mWide: THREE.ShaderMaterial;
  /** Light hanging in the air over a board lit from underneath, 0 = none. Radius: how far from the middle the board is lit. */
  glow = 0; private camW = new THREE.Matrix4();
  private frame = 0; private invP = new THREE.Matrix4(); private nf = new THREE.Vector2();
  aoOn = true; dofOn = true; /** samples of the soft focus */ taps = 30; /** off: everything in one go, always */ keeps = true;
  /** How much the last pass sharpens at full size, 0 to 1; a picture that was drawn smaller gets more. */ crisp = 0;
  /** Distance from the eye where the room starts to go soft, and where it is fully soft. */
  focus = new THREE.Vector2(2, 7.2);
  private w = 4; private h = 4; private W = 4; private H = 4; private back: Backdrop; private last = new Sight(); private from = new Sight(); private fixedFrom = new Sight(); private calm = 0; private at = 0; private of: THREE.Object3D | null = null; private turns = 0;
  /** For the readout: how the last picture was made, and how many full-screen and scene passes it took. */
  readonly did = { way: 'whole' as Way, scenes: 0, screens: 0, fixed: 0, reused: 0 };

  /** lean: half the memory traffic for the big pictures, at a precision that the grain hides (phones). */
  constructor(private r: THREE.WebGLRenderer, lean = false) {
    const half = { type: THREE.HalfFloatType, depthBuffer: false } as const, slim = lean && !!r.getContext().getExtension('EXT_color_buffer_float'), color = slim ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } as const : { type: THREE.HalfFloatType } as const;
    const deep = (o: THREE.RenderTargetOptions) => { const t = new THREE.WebGLRenderTarget(4, 4, { ...color, ...o }); t.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); return t; };
    this.hdr = deep({ samples: lean ? 2 : 4 }); /* the pass after it smooths what two leave */ this.room = deep({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.fixed = deep({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.lay = under(this.room, BEHIND); this.fill = under(this.fixed, FILL); this.back = new Backdrop((m) => (r.properties.get(m) as { uniforms?: Record<string, unknown> }).uniforms);
    this.ao = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false }); this.aoB = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
    this.blur = new THREE.WebGLRenderTarget(2, 2, half);
    this.ldr = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.aa = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.big = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    const m = (fragmentShader: string, uniforms: Record<string, unknown>, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more,
      uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])) });
    const dep = { tDepth: this.hdr.depthTexture, nf: this.nf, invP: this.invP }, solid = { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth } as const;
    this.mAo = m(`varying vec2 vUv; ${DEPTH} uniform vec2 px; uniform float fy;
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){ vec3 p=viewPos(vUv); if(-p.z>4.){ gl_FragColor=vec4(1.); return; }
        vec3 a=viewPos(vUv+vec2(px.x,0.))-p, b=p-viewPos(vUv-vec2(px.x,0.)), c=viewPos(vUv+vec2(0.,px.y))-p, d=p-viewPos(vUv-vec2(0.,px.y));
        vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b, abs(c.z)<abs(d.z)?c:d));
        float R=.035, rot=ign(gl_FragCoord.xy)*6.2832, occ=0.; 
        for(int i=0;i<12;i++){ float f=(float(i)+.5)/12., an=rot+float(i)*2.39996; vec2 o=vec2(cos(an),sin(an))*sqrt(f)*R*fy/-p.z*.5; o.x*=px.x/px.y; 
          vec3 v=viewPos(vUv+o)-p; float l=length(v); occ+=max(0.,dot(n,v)/(l+1e-4)-.12)*smoothstep(R*1.6,R*.4,l); }
        gl_FragColor=vec4(vec3(clamp(1.-occ/12.*2.1,0.,1.)),1.); }`, { ...dep, px: new THREE.Vector2(), fy: 1 });
    this.mAoB = m(`varying vec2 vUv; ${DEPTH} uniform sampler2D tA; uniform vec2 px;
      void main(){ float z=viewZ(vUv),s=0.,w=0.; for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){ vec2 u=vUv+(vec2(x,y)+.5)*px; float k=exp(-abs(viewZ(u)-z)*70.); s+=texture2D(tA,u).x*k; w+=k; } gl_FragColor=vec4(vec3(w>0.?s/w:1.),1.); }`, { ...dep, tA: this.ao.texture, px: new THREE.Vector2() });
    const soft = (out: string) => `varying vec2 vUv; ${DEPTH} uniform sampler2D tC; uniform vec2 px,focus; uniform float rad; uniform int taps;
      ${SANE} float coc(vec2 u){ return smoothstep(focus.x,focus.y,-viewZ(u)); }
      void main(){ float c0=coc(vUv); vec3 own=sane(texture2D(tC,vUv).rgb), s=min(own,vec3(12.))*.6; float w=.6, n=float(taps);
        if(c0>.003){ for(int i=0;i<30;i++){ if(i>=taps) break; float f=(float(i)+.5)/n, an=float(i)*2.39996; vec2 u=vUv+vec2(cos(an),sin(an))*sqrt(f)*rad*c0*px; float c=coc(u);
          float k=smoothstep(sqrt(f)*c0-.18,sqrt(f)*c0+.05,c); vec3 q=min(sane(texture2D(tC,u).rgb),vec3(12.)); s+=q*k; w+=k; } }
        s/=w; ${out} }`, blurs = { ...dep, tC: this.hdr.texture, px: new THREE.Vector2(), focus: this.focus, rad: 9, taps: 30 };
    this.mDof = m(soft('gl_FragColor=vec4(s,c0);'), blurs);
    this.mSoft = m(soft('float k=smoothstep(0.,.02,c0); if(!(k>=0.)) k=0.; gl_FragColor=vec4(mix(own,s,k),1.); gl_FragDepth=texture2D(tDepth,vUv).x;'), blurs, solid);
    this.mKeep = m('varying vec2 vUv; uniform sampler2D tC; uniform highp sampler2D tDepth; void main(){ gl_FragColor=vec4(texture2D(tC,vUv).rgb,1.); gl_FragDepth=texture2D(tDepth,vUv).x; }', { tC: this.hdr.texture, tDepth: this.hdr.depthTexture }, solid);
    for (let i = 0; i < 2; i++) this.haze.push(new THREE.WebGLRenderTarget(2, 2, half));
    this.mTone = m(`#define toneMapping_x
      varying vec2 vUv; ${DEPTH} uniform sampler2D tC,tA,tB,tG; uniform vec2 focus; uniform float ao,dof,expo,glow,done;
      #include <common>
      ${THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;', '#define toneMappingExposure expo')}
      ${SANE}
      void main(){ vec3 c=sane(texture2D(tC,vUv).rgb); if(ao>0.) { float a=texture2D(tA,vUv).x, far=done>0.?smoothstep(0.,.02,smoothstep(focus.x,focus.y,-viewZ(vUv))):0.; /* what is soft has no contact shading */ c*=mix(vec3(1.),pow(vec3(a),vec3(.95,1.05,1.12)),ao*(1.-far)); }
        if(dof>0.){ vec4 b=texture2D(tB,vUv); float k=smoothstep(0.,.02,b.a); if(!(k>=0.)) k=0.; c=mix(c,b.rgb,k); }
        if(glow>0.) c+=texture2D(tG,vUv).rgb*glow;
        c=ACESFilmicToneMapping(max(c,vec3(0.)));
        c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(vec3(.0031308),c));
        gl_FragColor=vec4(c,1.); }`, { ...dep, tC: this.hdr.texture, tA: this.aoB.texture, tB: this.blur.texture, focus: this.focus, ao: 1, dof: 1, expo: 1, glow: 0, done: 0, tG: this.haze[0]!.texture });
    this.mPick = m(`varying vec2 vUv; ${DEPTH} uniform sampler2D tC; uniform mat4 camW; uniform vec2 px; ${SANE}
      void main(){ vec3 s=vec3(0.); for(int y=0;y<2;y++)for(int x=0;x<2;x++){ vec2 u=vUv+(vec2(x,y)-.5)*2.*px; vec3 w=(camW*vec4(viewPos(u),1.)).xyz; s+=min(sane(texture2D(tC,u).rgb),vec3(6.))*step(length(w.xz),.206)*step(abs(w.y),.004); } gl_FragColor=vec4(s*.25,1.); }`, { ...dep, tC: this.hdr.texture, camW: this.camW, px: new THREE.Vector2() });
    this.mWide = m(`varying vec2 vUv; uniform sampler2D tC; uniform vec2 dir; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-12;i<=12;i++){ float f=float(i)/12.,k=exp(-f*f*3.2)+.9*exp(-f*f*28.); s+=texture2D(tC,vUv+dir*f).rgb*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`, { tC: null, dir: new THREE.Vector2() });
    this.mUp = m(UPSCALE, { tC: this.aa.texture, size: new THREE.Vector2() });
    this.mOut = m(`varying vec2 vUv; uniform sampler2D tC; uniform float t,grain,crisp; ${SHARPEN}
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec3 c=sharp(tC,ivec2(gl_FragCoord.xy),crisp); vec2 d=vUv-.5; c*=1.-dot(d,d)*.42; float l=dot(c,vec3(.3,.6,.1));
        float g=h(gl_FragCoord.xy+t)+h(gl_FragCoord.xy+t+61.7)-1.; c+=g*grain*(.35+.65*smoothstep(0.,.35,l)*(1.-l*.6)); gl_FragColor=vec4(c,1.); }`, { tC: this.aa.texture, t: 0, grain: 0.022, crisp: 0 });
    this.smaa.renderToScreen = false;
  }

  /** The size on the screen, and what share of it is drawn. */
  setSize(W: number, H: number, scale = 1) {
    const w = Math.max(2, Math.round(W * scale)), h = Math.max(2, Math.round(H * scale)); this.w = w; this.h = h; this.W = W; this.H = H; this.from.set = this.fixedFrom.set = this.last.set = false; this.calm = 0; this.back.thaw();
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    this.hdr.setSize(w, h); this.room.setSize(w, h); this.fixed.setSize(w, h); this.ldr.setSize(w, h); this.aa.setSize(w, h); this.smaa.setSize(w, h); if (w < W) this.big.setSize(W, H); else this.big.setSize(4, 4);
    for (const t of [this.ao, this.aoB]) t.setSize(hw, hh); this.blur.setSize(w, h); // the soft room at full size: at half size every edge in it stepped and swam
    for (const t of this.haze) t.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); (this.mPick.uniforms.px!.value as THREE.Vector2).set(1 / w, 1 / h);
    for (const m of [this.mAo, this.mAoB]) (m.uniforms.px!.value as THREE.Vector2).set(1 / hw, 1 / hh);
    for (const m of [this.mDof, this.mSoft]) { (m.uniforms.px!.value as THREE.Vector2).set(1 / w, 1 / h); m.uniforms.rad!.value = h * 0.0045; }
    (this.mUp.uniforms.size!.value as THREE.Vector2).set(w, h); this.mOut.uniforms.tC!.value = w < W ? this.big.texture : this.aa.texture;
  }
  get size() { return { drawn: [this.w, this.h], shown: [this.W, this.H] }; }

  private draw(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) { this.q.material = m; this.r.setRenderTarget(t); this.q.render(this.r); this.did.screens++; }
  /** One pass over the scene. Only the first of a picture draws the shadows, with everything in them. The samples are not needed once they are resolved: a phone need not write them to memory. */
  private pass(scene: THREE.Scene, cam: THREE.Camera, layers: number, backdrop: boolean, depth = true) {
    const r = this.r, bg = scene.background, was = cam.layers.mask; if (!backdrop) scene.background = null; cam.layers.mask = layers; this.hdr.resolveDepthBuffer = depth;
    r.setRenderTarget(this.hdr); r.render(scene, cam); this.did.scenes++; scene.background = bg; cam.layers.mask = was; r.shadowMap.autoUpdate = false;
    const f = (r.properties.get(this.hdr) as { __webglMultisampledFramebuffer?: WebGLFramebuffer }).__webglMultisampledFramebuffer, gl = r.getContext() as WebGL2RenderingContext;
    if (f && gl.invalidateFramebuffer) { r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null); }
  }
  /** The room and nothing else, softened, into its own picture. */
  private paint(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const b = this.back, off = this.fixedFrom.shift(cam, this.w, this.h); this.turns++;
    if (b.kept && (off > STAY.off || !b.holds || b.more)) b.thaw();
    if (!b.kept && this.turns > 2 && b.worth) { b.freeze(); this.pass(scene, cam, STILL, true); this.draw(this.mKeep, this.fixed); this.fixedFrom.take(cam); }
    if (b.kept) this.pass(scene, cam, MOVES | FILL, false); else this.pass(scene, cam, MOVES | STILL, true);
    this.draw(this.mSoft, this.room); this.from.take(cam); this.did.fixed = b.kept;
  }

  /** room: what may be kept while the eyes stand still. */
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, still: boolean, room: THREE.Object3D | null = null) {
    const r = this.r, now = performance.now(), did = this.did; did.scenes = did.screens = 0; this.nf.set(cam.near, cam.far); this.invP.copy(cam.projectionMatrixInverse);
    const tm = r.toneMapping, auto = r.shadowMap.autoUpdate, mw = scene.matrixWorldAutoUpdate; r.toneMapping = THREE.NoToneMapping; if (this.lay.parent !== scene) scene.add(this.lay, this.fill); if (mw) scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; cam.updateMatrixWorld(); cam.layers.mask = ALL;
    this.calm = this.keeps && room && this.last.shift(cam, this.w, this.h) <= STAY.step ? this.calm + 1 : 0; this.last.take(cam); if (room !== this.of) { this.of = room; this.from.set = false; this.back.thaw(); this.turns = 0; }
    let sorted = false; const sort = () => { sorted = true; return this.back.sort(scene, room!); };
    did.way = way({ calm: this.calm, has: this.from.set, off: this.from.shift(cam, this.w, this.h), age: now - this.at, changed: sort }); const points = this.sizes(scene);
    if (did.way === 'whole') { this.from.set = false; this.turns = 0; this.pass(scene, cam, ALL, true); } else {
      if (did.way === 'again') { if (!sorted) sort(); this.paint(scene, cam); this.at = now; } else did.reused++;
      this.pass(scene, cam, NEAR | BEHIND, false, this.aoOn || this.glow > 0);
    }
    for (const [m, s] of points) m.size = s; const kept = did.way !== 'whole';
    if (this.aoOn) { this.mAo.uniforms.fy!.value = cam.projectionMatrix.elements[5]!; this.draw(this.mAo, this.ao); this.draw(this.mAoB, this.aoB); }
    if (this.dofOn && !kept) this.draw(this.mDof, this.blur);
    if (this.glow > 0) { this.camW.copy(cam.matrixWorld); this.draw(this.mPick, this.haze[0]!); const w = this.mWide.uniforms, wide = 0.085; for (let i = 0; i < 2; i++) { w.tC!.value = this.haze[i]!.texture; (w.dir!.value as THREE.Vector2).set(i ? 0 : wide / cam.aspect, i ? wide : 0); this.draw(this.mWide, this.haze[1 - i]!); } }
    const u = this.mTone.uniforms; u.glow!.value = this.glow; u.ao!.value = this.aoOn ? 0.85 : 0; u.dof!.value = this.dofOn && !kept ? 1 : 0; u.done!.value = kept ? 1 : 0; u.expo!.value = r.toneMappingExposure;
    this.draw(this.mTone, this.ldr);
    this.smaa.render(r, this.aa, this.ldr, 0, false); did.screens += 3;
    if (this.w < this.W) this.draw(this.mUp, this.big); const share = this.w / this.W; this.mOut.uniforms.crisp!.value = share < 1 ? Math.min(0.85, this.crisp + 0.3 + (1 - share) * 1.2) : this.crisp;
    this.mOut.uniforms.t!.value = still ? 0 : (this.frame = (this.frame + 17.31) % 997);
    this.draw(this.mOut, null);
    r.toneMapping = tm; r.shadowMap.autoUpdate = auto; scene.matrixWorldAutoUpdate = mw;
  }
  /** Every pass once, behind the loading screen, those too that this picture does not need: the first use of one waits for the graphics chip, and the first time the camera came to rest the game stood still for it. A real picture has to follow. */
  rehearse(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r, tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; if (this.lay.parent !== scene) scene.add(this.lay, this.fill);
    this.pass(scene, cam, FILL | BEHIND, false); for (const [m, t] of [[this.mAo, this.ao], [this.mAoB, this.aoB], [this.mDof, this.blur], [this.mKeep, this.fixed], [this.mSoft, this.room], [this.mPick, this.haze[0]!], [this.mWide, this.haze[1]!], [this.mTone, this.ldr], [this.mUp, this.big], [this.mOut, null]] as const) { if (m === this.mWide) m.uniforms.tC!.value = this.haze[0]!.texture; this.draw(m, t); }
    r.toneMapping = tm; this.from.set = this.fixedFrom.set = false; this.calm = 0; this.back.thaw();
  }
  /** Three sizes points by the canvas; drawn into a smaller picture they have to be smaller. Gives back what they were. */
  private sizes(scene: THREE.Scene): [THREE.PointsMaterial, number][] {
    const k = this.w / this.W, l: [THREE.PointsMaterial, number][] = []; if (k === 1) return l; scene.traverseVisible((o) => { const m = (o as THREE.Points).material as THREE.PointsMaterial; if ((o as THREE.Points).isPoints && m.isPointsMaterial && !l.some(([x]) => x === m)) { l.push([m, m.size]); m.size *= k; } }); return l;
  }
  /** Soft focus samples, contact shading. */
  set parts(p: { taps: number; ao: boolean }) { if (p.taps !== this.taps) this.from.set = false; this.taps = this.mDof.uniforms.taps!.value = this.mSoft.uniforms.taps!.value = p.taps; this.aoOn = p.ao; }
  dispose() { for (const t of [this.hdr, this.room, this.fixed, this.ao, this.aoB, this.blur, this.ldr, this.aa, this.big, ...this.haze]) t.dispose(); for (const o of [this.lay, this.fill]) { o.removeFromParent(); o.geometry.dispose(); (o.material as THREE.Material).dispose(); } for (const m of [this.mAo, this.mAoB, this.mDof, this.mSoft, this.mKeep, this.mTone, this.mUp, this.mOut, this.mPick, this.mWide]) m.dispose(); this.smaa.dispose(); this.q.dispose(); }
}
