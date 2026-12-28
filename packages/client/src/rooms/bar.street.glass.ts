/**
 * The bar window as a real opening: the street outside is its own little scene, drawn once per frame through the pane
 * into a small picture (off-axis camera, so not a pixel is wasted), then seen through rain, breath and neon.
 */
import * as THREE from 'three';
import { HEAD_REST } from '@crok/shared';
import { PANO, type Kit } from './kit.ts';

/** The pane, in the street's own axes: the street always lies toward -z. The far window looks at it turned round by 180 degrees. */
export interface Pane { x0: number; x1: number; y0: number; y1: number; z: number }
export interface StreetPane {
  mesh: THREE.Mesh;
  /** Marks on the inside or outside of the glass. strength 0..1, wiped by the caller. */
  uniforms: {
    t: { value: number }; fog: { value: THREE.Vector4[] }; print: { value: THREE.Vector4 }; paws: { value: THREE.Vector4 }; sheet: { value: number }; flash: { value: number }; gust: { value: number };
  };
  dirty: boolean;
}

const VERT = 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const FRAG = `varying vec2 vUv; varying vec3 vW; uniform sampler2D map, deep, glare; uniform float t, side, sheet, flash, gust; uniform vec2 size, nf, texel; uniform vec3 eye, glow; uniform vec4 range, fog[3], print, paws;
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p){ return vec2(h1(p), h1(p + 41.7)); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
// a layer of drops: returns lens offset (xy) and coverage (z)
vec3 still(vec2 p, float cell, float amt){ vec2 g = floor(p / cell), f = fract(p / cell) - .5; vec2 r = h2(g); float on = step(1. - amt, h1(g + 7.3));
  vec2 d = f - (r - .5) * .55; d.x *= 1.15; float rad = mix(.12, .34, r.x * r.y); float k = smoothstep(rad, rad * .55, length(d));
  float life = fract(h1(g + 3.1) + t * .012 * (.4 + r.x)); k *= smoothstep(0., .1, life) * smoothstep(1., .93, life); return vec3(d / rad, 1.) * k * on; }
vec3 running(vec2 p, float cell){ p.x += gust * p.y * .35; float col = floor(p.x / cell); float r = h1(vec2(col, 5.)); float sp = .018 + .05 * r; float y = p.y + t * sp + sin(t * (.35 + r) + r * 40.) * .02;
  float H = .55 + .7 * h1(vec2(col, 9.)); float row = floor(y / H); float fy = fract(y / H) * H; float on = step(.5, h1(vec2(col, row)));
  float wob = sin(p.y * 32. + r * 60.) * .0022 + sin(p.y * 11. + r * 9.) * .003; float x = (fract(p.x / cell) - .5) * cell - (h1(vec2(row, col)) - .5) * cell * .5 - wob;
  vec2 d = vec2(x, fy - .012); d.y *= d.y > 0. ? .55 : 1.; float head = smoothstep(.0062, .0035, length(d));
  float trail = smoothstep(.0036, .0012, abs(x)) * step(0., d.y) * smoothstep(H * .75, 0., fy) * (.35 + .65 * step(.45, h1(vec2(floor(p.y / .006), col))));
  return (vec3(d / .006, 1.) * head + vec3(x / .0036, .15, .8) * trail * .45) * on; }
float far(vec2 u){ float z = texture2D(deep, u).r * 2. - 1.; return 2. * nf.x * nf.y / (nf.y + nf.x - z * (nf.y - nf.x)) - nf.x; } // metres beyond the pane
float coc(float d){ return .0012 + .0085 * smoothstep(.6, 6.5, d); }
// out of focus with distance: a face at the glass is sharp, the shops across the road are lights
vec3 street(vec2 u, float extra){
  float c0 = far(u), r0 = coc(c0) + extra; vec3 c = vec3(0.); float s = 0.;
  for (int i = 0; i < 14; i++) { float f = (float(i) + .5) / 14., a = float(i) * 2.39996 + h1(gl_FragCoord.xy) * .9; vec2 o = vec2(cos(a) * size.y / size.x, sin(a)) * sqrt(f) * r0; vec2 q = clamp(u + o, .001, .999);
    float cq = far(q), w = cq < c0 - .8 ? smoothstep(.0, .0085, coc(cq) + extra) + .05 : 1.; vec3 e = texture2D(map, q).rgb; c += e * w; s += w; }
  return c / s; }
void main(){
  vec2 p = vUv * size;
  vec3 a = still(p, .011, .55) * .8 + still(p + 3.7, .021, .42) + still(p + 9.1, .0065, .35) * .35 + running(p, .06) + running(p + 1.93, .083);
  // a sheet of thrown water: thick, ropy, sliding off
  float line = 1. - sheet * 1.45 + .18 * n2(vec2(p.x * 9., 1.)), veil = sheet > 0. ? smoothstep(0., .08, sheet) * smoothstep(1.02, .6, sheet) : 0.;
  float rope = n2(vec2(p.x * 26. + n2(p * 7.) * 2., p.y * 3.4 + t * 2.2)) + .5 * n2(vec2(p.x * 61., p.y * 8. + t * 4.)); vec2 wash = (vec2(rope, n2(p * 18. + vec2(0., t * 3.))) - .7) * veil;
  a.z = min(a.z, 1.) * (1. - .6 * veil);
  // breath: dull patches with a clear print where a nose, a palm or a paw sat
  float mistOut = 0.; for (int i = 0; i < 3; i++) { vec2 d = (p - fog[i].xy) / max(fog[i].z, .001); d.x *= .85; mistOut = max(mistOut, fog[i].w * smoothstep(1.15, .25, length(d) + .25 * (n2(p * 22. + float(i) * 9.) - .5))); }
  float clear = print.w * max(smoothstep(.017, .012, length((p - print.xy) * vec2(1., .85))), max(smoothstep(.013, .009, length(p - print.xy - vec2(-.018, -.006))), smoothstep(.013, .009, length(p - print.xy - vec2(.018, -.006)))));
  for (int k = 0; k < 2; k++) { vec2 q = p - vec2(k == 0 ? paws.x : paws.y, paws.z); float pw = smoothstep(.026, .021, length(q * vec2(1., 1.2))); for (int j = 0; j < 4; j++) { float an = (float(j) - 1.5) * .52; pw = max(pw, smoothstep(.0125, .0095, length(q - vec2(sin(an) * .043, .008 + cos(an) * .040)))); } clear = max(clear, pw * paws.w); mistOut = max(mistOut, paws.w * .55 * pw * n2(p * 160.)); }
  mistOut *= 1. - clear * .85;
  vec2 u = vUv + wash * .06;
  vec3 back = street(u, .035 * mistOut + .012 * veil);
  vec3 lens = texture2D(map, clamp(vec2(vUv.x, mix(vUv.y, .42, .35)) - a.xy * vec2(.10, .34), .01, .99)).rgb;
  float mist = .16 + .22 * smoothstep(.35, 0., vUv.y);
  vec3 c = mix(back * (1. - .25 * mist) + vec3(.012, .014, .020) * mist, min(lens, vec3(.75)) * .9 + vec3(.01), a.z * .8);
  c *= 1. - .5 * a.z * smoothstep(.3, 1.1, length(a.xy));
  c = mix(c, c * .55 + vec3(.085, .070, .055), mistOut * .75) + veil * max(0., rope - .95) * vec3(.10, .10, .11);
  // the neon hanging in the window lights the wet glass: brighter on the drops
  vec3 q = (vW - eye) * vec3(side, 1., side); vec2 an = vec2(atan(q.x, -q.z), atan(q.y, length(q.xz)));
  vec3 g = texture2D(glare, vec2((an.x - range.x) / (range.y - range.x), (range.w - an.y) / (range.w - range.z))).rgb;
  gl_FragColor = vec4(c + g / max(1. - g, .05) * glow * (.8 + 1.6 * a.z), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class StreetGlass {
  readonly panes: StreetPane[] = [];
  readonly cam = new THREE.PerspectiveCamera();
  private readonly eye = new THREE.Vector3();
  constructor(private readonly kit: Kit, readonly scene: THREE.Scene, private readonly before: (eye: THREE.Vector3) => void) { this.cam.matrixAutoUpdate = false; }

  /** at: where the pane is in the room; the street is the same one for both windows. */
  add(o: { near: boolean; pane: Pane; old: THREE.Mesh }): StreetPane {
    const { kit } = this, { near, pane } = o, w = pane.x1 - pane.x0, h = pane.y1 - pane.y0, W = kit.high ? 1024 : 448, Hh = Math.round((W * h) / w);
    const target = kit.keep(new THREE.WebGLRenderTarget(W, Hh, { type: THREE.HalfFloatType, samples: kit.high ? 4 : 0, depthTexture: kit.keep(new THREE.DepthTexture(W, Hh, THREE.UnsignedIntType)) }));
    const from = (o.old.material as THREE.ShaderMaterial).uniforms, r = Math.PI / 180;
    const uniforms = {
      map: { value: target.texture }, deep: { value: target.depthTexture }, t: { value: 0 }, size: { value: new THREE.Vector2(w, h) }, nf: { value: new THREE.Vector2(1, 60) }, texel: { value: new THREE.Vector2(1 / W, 1 / Hh) },
      glare: from['glare']!, glow: from['glow']!, side: { value: near ? 1 : -1 }, eye: { value: new THREE.Vector3(0, HEAD_REST.y, near ? HEAD_REST.z : -HEAD_REST.z) }, range: { value: new THREE.Vector4(PANO.lon[0] * r, PANO.lon[1] * r, PANO.lat[0] * r, PANO.lat[1] * r) },
      fog: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, print: { value: new THREE.Vector4() }, paws: { value: new THREE.Vector4() }, sheet: { value: 0 }, flash: { value: 0 }, gust: { value: 0 },
    };
    const mesh = new THREE.Mesh(o.old.geometry, kit.keep(new THREE.ShaderMaterial({ name: 'street-glass', uniforms, vertexShader: VERT, fragmentShader: FRAG })));
    mesh.name = 'street-glass'; mesh.position.copy(o.old.position); mesh.rotation.copy(o.old.rotation);
    const out: StreetPane = { mesh, uniforms, dirty: true };
    const seen = new THREE.Vector3(1e9, 0, 0);
    mesh.onBeforeRender = (renderer, _s, camera) => {
      const e = this.eye.setFromMatrixPosition(camera.matrixWorld); if (!near) { e.x *= -1; e.z *= -1; }
      const n = e.z - pane.z; if (n < 0.05 || (!out.dirty && seen.distanceToSquared(e) < 1e-8)) return;
      out.dirty = false; seen.copy(e); this.draw(renderer, target, pane, e, n); uniforms.nf.value.set(n, 60);
    };
    this.panes.push(out); return out;
  }

  private draw(r: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, p: Pane, e: THREE.Vector3, n: number): void {
    this.before(e);
    const c = this.cam; c.position.copy(e); c.updateMatrix(); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    c.near = n; c.far = 60; c.projectionMatrix.makePerspective(p.x0 - e.x, p.x1 - e.x, p.y1 - e.y, p.y0 - e.y, n, 60, r.coordinateSystem); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const was = r.getRenderTarget(), sh = r.shadowMap.autoUpdate, tm = r.toneMapping, ac = r.autoClear; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; r.autoClear = true;
    r.setRenderTarget(target); r.state.buffers.depth.setMask(true); r.render(this.scene, c); r.setRenderTarget(was); r.shadowMap.autoUpdate = sh; r.toneMapping = tm; r.autoClear = ac;
  }
}
