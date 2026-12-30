/**
 * The golden fountain when one of your discs earns a twenty: the hole lights up, a ring of light runs out over the board to the rail, sparks shoot up out of
 * the hole and rain back down. Drawn over whatever board lies there: every light lies on a little dark amber of its own, so it reads on pale maple and on black
 * neon alike. No lamp is added (one more would make every material in the room be built again), and nothing here stops the game.
 */
import * as THREE from 'three';
import { BOARD } from './core.ts';

const f = (x: number) => x.toFixed(5), G = 3.1, GROUND = 0.0025, INNER = BOARD.surfaceR + BOARD.ditchWidth, OUTER = INNER + BOARD.railWidth;
/** Seconds. The ring leaves the hole, reaches the rail; the sparks rise from..to; all is over. */
export const FOUNTAIN = { ring: 0.12, rail: 0.85, up: 0.42, dry: 1.75, end: 3.4 } as const;
/** How far out the ring is, metres. */
export const ringAt = (t: number) => { const u = Math.min(1, Math.max(0, (t - FOUNTAIN.ring) / (FOUNTAIN.rail - FOUNTAIN.ring))); return BOARD.holeR + (INNER - BOARD.holeR) * (1 - (1 - u) ** 1.7); };
function rnd(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

// Light on a dark bed, premultiplied: what is behind is darkened by a and the light is added to it. Multiplied last, so that it is as strong where the picture is
// drawn straight to the screen (phones) as where it is finished afterwards.
const OUT = `a = min(a * thick, .97); gl_FragColor = vec4(c * gain * mix(1., thick, .55) / max(a, 1e-3), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= a;`;
const LAY = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
const NOISE = `float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p),q=fract(p); q=q*q*(3.-2.*q); return mix(mix(h1(i),h1(i+vec2(1,0)),q.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),q.x),q.y); }`;

export class Fountain {
  readonly root = new THREE.Group(); private t: number = FOUNTAIN.end; private time = { value: 0 }; /** Straight to the screen the light needs more body. */ private thick = { value: 1 }; private keep: Array<{ dispose(): void }> = []; private sparks: THREE.InstancedBufferGeometry; private n: number;

  constructor(gain: { value: number }, n = 760) {
    this.n = n; const k = <T extends { dispose(): void }>(x: T) => { this.keep.push(x); return x; }, uniforms = { t: this.time, gain, thick: this.thick }; this.root.name = 'fountain'; this.root.visible = false;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; this.root.add(o); return o; };

    // The ring on the playing surface, and the pool of light round the hole with glints that wander in it.
    add(k(new THREE.CircleGeometry(BOARD.surfaceR, 72).rotateX(-Math.PI / 2).translate(0, 0.0007, 0)), k(new THREE.ShaderMaterial({ ...LAY, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { ...uniforms, r: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 p; uniform float t,gain,thick,r; ${NOISE}
      void main(){ float R=length(p), d=R-r, live=smoothstep(${f(FOUNTAIN.ring)},${f(FOUNTAIN.ring + 0.1)},t);
        float line=exp(-d*d/(2.*.0032*.0032)), halo=exp(-d*d/(2.*.013*.013)), wake=exp(min(d,0.)/.05)*step(d,0.);
        float pool=smoothstep(.1,.5,t)*(1.-smoothstep(${f(FOUNTAIN.dry)},${f(FOUNTAIN.end - 0.15)},t)), near=exp(-R*R/(2.*.055*.055));
        float a1=n2(p*120.+vec2(t*1.3,-t*.8)), a2=n2(p*190.-vec2(t*1.1,t*1.6)), vein=smoothstep(.22,.85,a1*a2*1.25);
        float reach=exp(-R*R/(2.*.085*.085))*pool; vec3 gold=vec3(1.,.46,.05), pale=vec3(1.,.70,.22);
        vec3 c=live*(pale*line*1.25+gold*halo*.6+gold*wake*.10)+pool*near*gold*.65+reach*vein*pale*.6;
        float a=clamp(live*(line*.9+halo*.85+wake*.2)+pool*near*.72+reach*vein*.62,0.,.92);
        ${OUT} }` })), 5);
    // The rail lights up when the ring arrives, and the light runs apart into glints.
    const rail = k(new THREE.RingGeometry(INNER - 0.002, OUTER + 0.004, 120, 1).rotateX(-Math.PI / 2).translate(0, BOARD.railHeight + 0.0016, 0));
    add(rail, k(new THREE.ShaderMaterial({ ...LAY, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms,
      vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 p; uniform float t,gain,thick; ${NOISE}
      void main(){ float u=t-${f(FOUNTAIN.rail)}, x=(length(p)-${f((INNER + OUTER) / 2)})/${f((OUTER - INNER) / 2)}; float k=smoothstep(-.07,.05,u)*exp(-max(u,0.)*2.6);
        vec2 q=normalize(p); float g=pow(max(0.,n2(q*17.+vec2(t*2.2,-t*1.7))),2.2)*2.2, m=mix(1.,g,smoothstep(.05,.45,u)), b=exp(-x*x*2.2)*k*m;
        vec3 c=mix(vec3(1.,.42,.04),vec3(1.,.70,.22),clamp(b,0.,1.))*b*1.1; float a=clamp(b*.95,0.,.9);
        ${OUT} }` })), 5);

    // The shaft of light the sparks stand in. It turns to the camera round its own axis.
    add(k(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)), k(new THREE.ShaderMaterial({ ...LAY, uniforms,
      vertexShader: `varying vec2 q; void main(){ q=vec2(position.x*2.,position.y); vec3 o=(modelMatrix*vec4(0.,0.,0.,1.)).xyz, d=cameraPosition-o; vec2 s=normalize(vec2(d.z,-d.x)+1e-5); vec3 w=o+vec3(s.x*position.x*.12,position.y*.27,s.y*position.x*.12); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying vec2 q; uniform float t,gain,thick; ${NOISE}
      void main(){ float on=smoothstep(${f(FOUNTAIN.up - 0.06)},${f(FOUNTAIN.up + 0.2)},t)*(1.-smoothstep(${f(FOUNTAIN.dry - 0.35)},${f(FOUNTAIN.dry + 0.25)},t)); float w=.16+.38*q.y, s=n2(vec2(q.x*7.,q.y*5.-t*9.))*.6+n2(vec2(q.x*15.,q.y*9.-t*14.))*.4;
        float b=exp(-q.x*q.x/(2.*w*w*.35))*pow(clamp(1.-q.y,0.,1.),1.5)*smoothstep(0.,.05,q.y)*(.35+1.1*s)*on; b*=1.-smoothstep(.75,1.,abs(q.x));
        vec3 c=mix(vec3(1.,.42,.04),vec3(1.,.74,.28),clamp(b,0.,1.))*b*.95; float a=clamp(b*.4,0.,.6);
        ${OUT} }` })), 6);

    // The sparks: each is thrown once, flies by its own weight, hops where it lands and goes out. All of it is worked out on the graphics card from the time alone.
    const g = this.sparks = k(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const from = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(n * 4), r = rnd(20);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, edge = i % 5 === 4, s = r(), z = i % 9 === 0; // every fifth flies off the rail when the ring gets there; a few are big and slow
      const at = edge ? INNER + 0.012 : 0.009 * Math.sqrt(r()), up = edge ? 0.35 + 0.5 * r() : 0.75 + 0.75 * Math.sqrt(s), out = edge ? 0.03 + 0.2 * r() : 0.03 + 0.17 * r() ** 1.5;
      from.set([Math.cos(a) * at, edge ? BOARD.railHeight + 0.003 : 0.001, Math.sin(a) * at], i * 3); vel.set([Math.cos(a) * out, up, Math.sin(a) * out], i * 3);
      life.set([edge ? FOUNTAIN.rail + 0.12 * r() : FOUNTAIN.up + (FOUNTAIN.dry - FOUNTAIN.up) * r() ** 1.35, edge ? 0.35 + 0.5 * r() : 0.7 + 0.75 * r(), z ? 0.0038 : 0.0014 + 0.0013 * r(), r()], i * 4);
    }
    g.setAttribute('from', new THREE.InstancedBufferAttribute(from, 3)); g.setAttribute('vel', new THREE.InstancedBufferAttribute(vel, 3)); g.setAttribute('life', new THREE.InstancedBufferAttribute(life, 4)); g.instanceCount = n;
    add(g, k(new THREE.ShaderMaterial({ ...LAY, uniforms,
      vertexShader: `attribute vec3 from,vel; attribute vec4 life; uniform float t,thick; varying vec2 q; varying float b,h;
      void main(){ float age=t-life.x, u=age/life.y; q=position.xy; h=life.w; if(age<0.||u>1.){ b=0.; gl_Position=vec4(2.,2.,2.,1.); return; }
        float y0=length(from.xz)>.1?${f(BOARD.railHeight + 0.003)}:${f(GROUND)}, tl=(vel.y+sqrt(max(0.,vel.y*vel.y+2.*${f(G)}*(from.y-y0))))/${f(G)}; vec3 p,v;
        if(age<tl){ p=from+vel*age; p.y-=.5*${f(G)}*age*age; v=vec3(vel.x,vel.y-${f(G)}*age,vel.z); }
        else { float s=age-tl, w=.28*vel.y; p=from+vel*tl; p.xz+=vel.xz*.5*s; p.y=y0+max(0.,w*s-.5*${f(G)}*s*s); v=vec3(vel.x*.5,p.y>y0?w-${f(G)}*s:0.,vel.z*.5); }
        vec4 m=modelViewMatrix*vec4(p,1.); vec3 e=mat3(modelViewMatrix)*v; float fast=length(e.xy); vec2 d=fast>.02?e.xy/fast:vec2(0.,1.), side=vec2(d.y,-d.x);
        float size=max(life.z*mix(1.,thick,.45),-m.z*.0011), far=min(1.,life.z/size); m.xy+=side*position.x*size+d*position.y*(size+fast*.011); // never thinner than about a pixel: thin things sparkle
        b=smoothstep(0.,.06,u)*(1.-smoothstep(.55,1.,u))*(.72+.28*sin(t*(22.+30.*life.w)+life.w*40.))*mix(.55,1.,far); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec2 q; varying float b,h; uniform float gain,thick; void main(){ float d=dot(q,q), core=exp(-d*9.), halo=exp(-d*3.2)*(1.-smoothstep(.7,1.,d)); if(b<=0.) discard;
        vec3 c=(mix(vec3(1.,.36,.03),vec3(1.,.56,.10),h)*halo*1.1+vec3(1.,.78,.34)*core*1.35)*b; float a=clamp((halo*.6+core*.4)*b,0.,.9);
        ${OUT} }` })), 7);
  }
  start(): void { this.t = 0; this.root.visible = true; }
  get on(): boolean { return this.t < FOUNTAIN.end; }
  /** few: phones and weak graphics chips draw fewer sparks. */
  update(dt: number, few = false): void {
    if (!this.on) return; this.t += dt; if (!this.on) { this.root.visible = false; return; }
    this.time.value = this.t; ((this.root.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.r!.value = ringAt(this.t); this.sparks.instanceCount = few ? Math.floor(this.n * 0.7) : this.n; this.thick.value = few ? 1.9 : 1;
  }
  /** The table is cleared, or he left. */
  stop(): void { this.t = FOUNTAIN.end; this.root.visible = false; }
  dispose(): void { for (const x of this.keep) x.dispose(); this.root.removeFromParent(); }
}
