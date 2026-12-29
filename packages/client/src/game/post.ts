/**
 * One small image pipeline instead of a stack of passes:
 *   scene (HDR, multisampled) -> half-size contact shading -> half-size room blur -> tone map -> SMAA -> grain.
 * On 'low' none of it runs: the scene is drawn straight to the canvas.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = `uniform sampler2D tDepth; uniform vec2 nf; uniform mat4 invP;
  float viewZ(vec2 u){ float d=texture2D(tDepth,u).x; return nf.x*nf.y/((nf.y-nf.x)*d-nf.y); }
  vec3 viewPos(vec2 u){ float z=viewZ(u); vec4 h=invP*vec4(u*2.-1.,0.,1.); vec3 r=h.xyz/h.w; return r*(z/r.z); }`;

/** One broken number in the picture would spread through every blur as a black patch: it is dropped here. */
const SANE = `vec3 sane(vec3 c){ return vec3(c.r>=0.&&c.r<=6e4?c.r:0., c.g>=0.&&c.g<=6e4?c.g:0., c.b>=0.&&c.b<=6e4?c.b:0.); }`;

export class Post {
  readonly hdr: THREE.WebGLRenderTarget; private ao: THREE.WebGLRenderTarget; private aoB: THREE.WebGLRenderTarget; private blur: THREE.WebGLRenderTarget; private ldr: THREE.WebGLRenderTarget; private aa: THREE.WebGLRenderTarget; private haze: THREE.WebGLRenderTarget[] = [];
  private q = new FullScreenQuad(); private smaa = new SMAAPass();
  private mAo: THREE.ShaderMaterial; private mAoB: THREE.ShaderMaterial; private mDof: THREE.ShaderMaterial; private mTone: THREE.ShaderMaterial; private mOut: THREE.ShaderMaterial; private mPick: THREE.ShaderMaterial; private mWide: THREE.ShaderMaterial;
  /** Light hanging in the air over a board lit from underneath, 0 = none. Radius: how far from the middle the board is lit. */
  glow = 0; private camW = new THREE.Matrix4();
  private frame = 0; private invP = new THREE.Matrix4(); private nf = new THREE.Vector2();
  aoOn = true; dofOn = true; /** soft focus at full size; the first thing to go on a slow machine */ fine = true;
  /** Distance from the eye where the room starts to go soft, and where it is fully soft. */
  focus = new THREE.Vector2(2, 7.2);

  constructor(private r: THREE.WebGLRenderer) {
    const half = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.hdr = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.hdr.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.ao = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false }); this.aoB = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
    this.blur = new THREE.WebGLRenderTarget(2, 2, half);
    this.ldr = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.aa = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    const m = (fragmentShader: string, uniforms: Record<string, unknown>) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])) });
    const dep = { tDepth: this.hdr.depthTexture, nf: this.nf, invP: this.invP };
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
    this.mDof = m(`varying vec2 vUv; ${DEPTH} uniform sampler2D tC; uniform vec2 px,focus; uniform float rad;
      ${SANE} float coc(vec2 u){ return smoothstep(focus.x,focus.y,-viewZ(u)); }
      void main(){ float c0=coc(vUv); vec3 s=min(sane(texture2D(tC,vUv).rgb),vec3(12.))*.6; float w=.6;
        if(c0>.003){ for(int i=0;i<30;i++){ float f=(float(i)+.5)/30., an=float(i)*2.39996; vec2 u=vUv+vec2(cos(an),sin(an))*sqrt(f)*rad*c0*px; float c=coc(u);
          float k=smoothstep(sqrt(f)*c0-.18,sqrt(f)*c0+.05,c); vec3 q=min(sane(texture2D(tC,u).rgb),vec3(12.)); s+=q*k; w+=k; } }
        gl_FragColor=vec4(s/w,c0); }`, { ...dep, tC: this.hdr.texture, px: new THREE.Vector2(), focus: this.focus, rad: 9 });
    for (let i = 0; i < 2; i++) this.haze.push(new THREE.WebGLRenderTarget(2, 2, half));
    this.mTone = m(`#define toneMapping_x
      varying vec2 vUv; ${DEPTH} uniform sampler2D tC,tA,tB,tG; uniform vec2 focus; uniform float ao,dof,expo,glow;
      #include <common>
      ${THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;', '#define toneMappingExposure expo')}
      ${SANE}
      void main(){ vec3 c=sane(texture2D(tC,vUv).rgb); if(ao>0.) { float a=texture2D(tA,vUv).x; c*=mix(vec3(1.),pow(vec3(a),vec3(.95,1.05,1.12)),ao); }
        if(dof>0.){ vec4 b=texture2D(tB,vUv); float k=smoothstep(0.,.02,b.a); if(!(k>=0.)) k=0.; c=mix(c,b.rgb,k); }
        if(glow>0.) c+=texture2D(tG,vUv).rgb*glow;
        c=ACESFilmicToneMapping(max(c,vec3(0.)));
        c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(vec3(.0031308),c));
        gl_FragColor=vec4(c,1.); }`, { ...dep, tC: this.hdr.texture, tA: this.aoB.texture, tB: this.blur.texture, focus: this.focus, ao: 1, dof: 1, expo: 1, glow: 0, tG: this.haze[0]!.texture });
    this.mPick = m(`varying vec2 vUv; ${DEPTH} uniform sampler2D tC; uniform mat4 camW; uniform vec2 px; ${SANE}
      void main(){ vec3 s=vec3(0.); for(int y=0;y<2;y++)for(int x=0;x<2;x++){ vec2 u=vUv+(vec2(x,y)-.5)*2.*px; vec3 w=(camW*vec4(viewPos(u),1.)).xyz; s+=min(sane(texture2D(tC,u).rgb),vec3(6.))*step(length(w.xz),.206)*step(abs(w.y),.004); } gl_FragColor=vec4(s*.25,1.); }`, { ...dep, tC: this.hdr.texture, camW: this.camW, px: new THREE.Vector2() });
    this.mWide = m(`varying vec2 vUv; uniform sampler2D tC; uniform vec2 dir; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-12;i<=12;i++){ float f=float(i)/12.,k=exp(-f*f*3.2)+.9*exp(-f*f*28.); s+=texture2D(tC,vUv+dir*f).rgb*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`, { tC: null, dir: new THREE.Vector2() });
    this.mOut = m(`varying vec2 vUv; uniform sampler2D tC; uniform float t,grain;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec3 c=texture2D(tC,vUv).rgb; vec2 d=vUv-.5; c*=1.-dot(d,d)*.42; float l=dot(c,vec3(.3,.6,.1));
        float g=h(gl_FragCoord.xy+t)+h(gl_FragCoord.xy+t+61.7)-1.; c+=g*grain*(.35+.65*smoothstep(0.,.35,l)*(1.-l*.6)); gl_FragColor=vec4(c,1.); }`, { tC: this.aa.texture, t: 0, grain: 0.022 });
    this.smaa.renderToScreen = false;
  }

  setSize(w: number, h: number) {
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    this.hdr.setSize(w, h); this.ldr.setSize(w, h); this.aa.setSize(w, h); this.smaa.setSize(w, h);
    for (const t of [this.ao, this.aoB]) t.setSize(hw, hh); if (this.fine) this.blur.setSize(w, h); else this.blur.setSize(hw, hh); // the soft room at full size: at half size every edge in it stepped and swam
    for (const t of this.haze) t.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); (this.mPick.uniforms.px!.value as THREE.Vector2).set(1 / w, 1 / h);
    for (const m of [this.mAo, this.mAoB]) (m.uniforms.px!.value as THREE.Vector2).set(1 / hw, 1 / hh);
    (this.mDof.uniforms.px!.value as THREE.Vector2).set(1 / w, 1 / h);
    this.mDof.uniforms.rad!.value = h * 0.0045;
  }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, still: boolean) {
    const r = this.r; this.nf.set(cam.near, cam.far); this.invP.copy(cam.projectionMatrixInverse);
    const tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.hdr); r.clear(); r.render(scene, cam);
    const draw = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) => { this.q.material = m; r.setRenderTarget(t); this.q.render(r); };
    if (this.aoOn) { this.mAo.uniforms.fy!.value = cam.projectionMatrix.elements[5]!; draw(this.mAo, this.ao); draw(this.mAoB, this.aoB); }
    if (this.dofOn) draw(this.mDof, this.blur);
    if (this.glow > 0) { this.camW.copy(cam.matrixWorld); draw(this.mPick, this.haze[0]!); const w = this.mWide.uniforms, wide = 0.085; for (let i = 0; i < 2; i++) { w.tC!.value = this.haze[i]!.texture; (w.dir!.value as THREE.Vector2).set(i ? 0 : wide / cam.aspect, i ? wide : 0); draw(this.mWide, this.haze[1 - i]!); } }
    const u = this.mTone.uniforms; u.glow!.value = this.glow; u.ao!.value = this.aoOn ? 0.85 : 0; u.dof!.value = this.dofOn ? 1 : 0; u.expo!.value = r.toneMappingExposure;
    draw(this.mTone, this.ldr);
    this.smaa.render(r, this.aa, this.ldr, 0, false);
    this.mOut.uniforms.t!.value = still ? 0 : (this.frame = (this.frame + 17.31) % 997);
    draw(this.mOut, null);
    r.toneMapping = tm;
  }
  dispose() { for (const t of [this.hdr, this.ao, this.aoB, this.blur, this.ldr, this.aa, ...this.haze]) t.dispose(); for (const m of [this.mAo, this.mAoB, this.mDof, this.mTone, this.mOut, this.mPick, this.mWide]) m.dispose(); this.smaa.dispose(); this.q.dispose(); }
}
