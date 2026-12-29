/**
 * Water shut in under the clear top of the pond board. A small height field on the graphics chip: waves run across it, come back from the rim and die
 * away. A disc is a weight on the sheet above: where it comes down or slides to, the water gives way, and where it was, the water rises again.
 */
import { ClampToEdgeWrapping, HalfFloatType, LinearFilter, RGFormat, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget, type IUniform, type WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { BOARD, DISC } from '@crok/shared';

/** Half the side of the square that the field covers, metres; how many discs may stir it at once; steps a second. */
export const WATER_EXT = BOARD.surfaceR, STIR = 8, RATE = 120;
const f = (n: number) => { const s = String(n); return /[.e]/.test(s) ? s : s + '.0'; };

export class Water {
  readonly map: IUniform = { value: null };
  private a: WebGLRenderTarget; private b: WebGLRenderTarget; private q: FullScreenQuad; private m: ShaderMaterial; private last = 0; private due = 0; private t = 0; private fresh = true;
  private was = new Map<object, [number, number, number]>(); private moves: Vector4[] = Array.from({ length: STIR }, () => new Vector4()); private press: Vector2[] = Array.from({ length: STIR }, () => new Vector2());
  constructor(size: number, private readonly wet: IUniform) {
    (wet.value as Vector4).w = WATER_EXT;
    const o = { type: HalfFloatType, format: RGFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping } as const;
    this.a = new WebGLRenderTarget(size, size, o); this.b = new WebGLRenderTarget(size, size, o);
    this.m = new ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tW: { value: null }, px: { value: 1 / size }, moves: { value: this.moves }, press: { value: this.press }, n: { value: 0 }, zero: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tW; uniform float px, zero; uniform vec4 moves[${STIR}]; uniform vec2 press[${STIR}]; uniform int n;
const float E = ${f(WATER_EXT)}, RIM = ${f(BOARD.surfaceR * 0.985)}, HOLE = ${f(BOARD.holeR + 0.002)};
float at(vec2 u, float own) { float r = length(u * 2. - 1.) * E; return r > RIM || r < HOLE ? own : texture2D(tW, u).x; } // the walls throw it back
float under(vec2 p, vec2 c) { float d = length(p - c) / ${f(DISC.r)}; return exp(-d * d * 1.1); }
void main() {
  vec2 s = texture2D(tW, vUv).xy; if (zero > .5) { gl_FragColor = vec4(0.); return; }
  float sum = at(vUv + vec2(px, 0.), s.x) + at(vUv - vec2(px, 0.), s.x) + at(vUv + vec2(0., px), s.x) + at(vUv - vec2(0., px), s.x);
  s.y += (sum * .25 - s.x) * .62; s.y *= .9945; s.x += s.y; s.x *= .9992;
  vec2 p = (vUv * 2. - 1.) * E;
  for (int i = 0; i < ${STIR}; i++) { if (i >= n) break; s.x += under(p, moves[i].xy) * press[i].x - under(p, moves[i].zw) * press[i].y; }
  gl_FragColor = vec4(clamp(s, -2., 2.), 0., 1.);
}` });
    this.q = new FullScreenQuad(this.m); this.map.value = this.a.texture;
  }
  /** Before the board is drawn. discs: whatever lies on it (own objects as keys), x, z, and how firmly it presses 0..1. */
  update(r: WebGLRenderer, discs: Iterable<[object, number, number, number]>): void {
    const now = performance.now() / 1000, dt = this.last ? Math.min(0.1, now - this.last) : 0; this.last = now; this.t += dt; (this.wet.value as Vector4).z = this.t; this.due = Math.min(this.due + dt * RATE, 12); const steps = Math.floor(this.due); if (!steps && !this.fresh) return; this.due -= steps;
    let n = 0; const seen = new Set<object>(), put = (x0: number, z0: number, k0: number, x1: number, z1: number, k1: number) => { if (n < STIR) { this.moves[n]!.set(x0, z0, x1, z1); this.press[n++]!.set(k0 * 0.9 / Math.max(1, steps), k1 * 0.9 / Math.max(1, steps)); } };
    for (const [key, x, z, k] of discs) { seen.add(key); const w = this.was.get(key); if (!w) { put(x, z, 0, x, z, k); this.was.set(key, [x, z, k]); } else if (Math.hypot(x - w[0], z - w[1]) > 2e-4 || Math.abs(k - w[2]) > 0.02) { put(w[0], w[1], w[2], x, z, k); w[0] = x; w[1] = z; w[2] = k; } }
    for (const [key, w] of this.was) if (!seen.has(key)) { put(w[0], w[1], w[2], w[0], w[1], 0); this.was.delete(key); }
    const u = this.m.uniforms, back = r.getRenderTarget(), clear = r.autoClear, xr = r.xr.enabled; r.autoClear = false; r.xr.enabled = false; u.n!.value = n; u.zero!.value = this.fresh ? 1 : 0;
    for (let i = 0; i < Math.max(1, steps); i++) { u.tW!.value = this.a.texture; r.setRenderTarget(this.b); this.q.render(r); [this.a, this.b] = [this.b, this.a]; }
    if (this.fresh) { this.fresh = false; u.zero!.value = 0; }
    this.map.value = this.a.texture; r.setRenderTarget(back); r.autoClear = clear; r.xr.enabled = xr;
  }
  dispose(): void { this.a.dispose(); this.b.dispose(); this.m.dispose(); this.q.dispose(); }
}

/** For the surface shader (materials.ts). uWet: on, -, time, half side of the field. */
export const WATER_PARS = /* glsl */ `
uniform sampler2D uWater; uniform vec4 uWet; vec3 wetN = vec3(0., 1., 0.); float wet = 0., wetLap = 0.;
// Metres of slope of the water at a spot: the field, and the small unrest that is always there.
vec3 water(vec2 p) {
  vec2 e = vec2(1. / float(textureSize(uWater, 0).x), 0.) * 1.5, u = p / uWet.w * .5 + .5; float l = texture2D(uWater, u - e.xy).x, r = texture2D(uWater, u + e.xy).x, d = texture2D(uWater, u - e.yx).x, t = texture2D(uWater, u + e.yx).x, c = texture2D(uWater, u).x;
  vec2 g = vec2(r - l, t - d) * 3.2; float a = 0., T = uWet.z;
  for (int i = 0; i < 5; i++) { float k = float(i), an = k * 2.4 + .7, w = 38. + 27. * k; vec2 v = vec2(cos(an), sin(an)); float ph = dot(p, v) * w + T * (.9 + .35 * k) + sin(dot(p, v.yx) * 21. + T * .5 + k) * 1.2; g += v * cos(ph) * .050; a -= sin(ph) * .10; }
  return vec3(g, (l + r + d + t - 4. * c) * 7. + a);
}
// Light gathered into a net on the bottom.
float net(vec2 p, float T) { vec2 q = p * 34.; float c = 1.; for (int i = 0; i < 3; i++) { float t = T * (.55 + .16 * float(i)); q += vec2(cos(t - q.x) + sin(t + q.y), sin(t - q.y) + cos(t + q.x)) * .55; c *= abs(sin(q.x * .55 + q.y * .30) * cos(q.y * .5 - q.x * .22)); } return pow(1. - pow(c, .33), 3.2); }
`;
export const WATER_COLOR = /* glsl */ `
if (uWet.x > .5 && up > .01 && vP.y > -.0004) {
  wet = up * smoothstep(${f(BOARD.surfaceR * 0.985)}, ${f(BOARD.surfaceR * 0.978)}, R) * smoothstep(${f(BOARD.holeR + 0.0016)}, ${f(BOARD.holeR + 0.003)}, R);
  vec3 V = normalize(vP - vEye); vec2 o = V.xz / max(-V.y, .25) * .7; vec3 w = water(P + o * .005); wetN = normalize(vec3(-w.x, 1., -w.y)); wetLap = w.z;
  vec2 B = P + o * .024 - w.xy * .020;                             // where this ray meets the bottom, bent at the water
  float lum = texture2D(uAlbedo, B / ${f(0.7044)} * 1.35 + .5).r, grit = texture2D(uDust, B * 9.).r, deep = smoothstep(.04, .33, length(B));
  vec3 bed = mix(vec3(.022, .20, .33), vec3(.095, .44, .55), clamp((lum - .45) * 1.9, 0., 1.)) * (.82 + .36 * grit) * mix(1.18, .74, deep);
  float light = net(B + w.xy * .012, uWet.z); bed *= .80 + .95 * light * (.7 + .5 * lum); bed *= clamp(1. - wetLap * .55, .45, 2.1);     // crests gather the light, troughs spread it
  vec2 S = B + vec2(.007, .005); float Rs = length(S); vec3 ds = abs(vec3(Rs) - vec3(${f(BOARD.line15R)}, ${f(BOARD.line10R)}, ${f(BOARD.outerLineR)})); bed *= 1. - .30 * smoothstep(.0034, .0006, min(ds.x, min(ds.y, ds.z)));   // the painted rings throw their shadow down
  for (int i = 0; i < uDiscN; i++) if (uDiscs[i].z > -.001 && uDiscs[i].z < .004) bed *= 1. - .42 * smoothstep(${f(DISC.r * 1.25)}, ${f(DISC.r * 0.7)}, length(uDiscs[i].xy - S));
  float rim = smoothstep(${f(BOARD.surfaceR * 0.955)}, ${f(BOARD.surfaceR * 0.98)}, R); bed *= 1. - .35 * rim;
  for (int i = 0; i < 7; i++) {                                    // a few bubbles against the underside of the sheet; they creep along with the water
    float k = float(i), a = k * 2.399 + .4 + .03 * sin(uWet.z * .13 + k), rr = .10 + .031 * k, s = .0022 + .0021 * fract(k * .618); vec2 c = vec2(cos(a), sin(a)) * rr + w.xy * .004 + .0025 * vec2(sin(uWet.z * .21 + k * 2.), cos(uWet.z * .17 + k)); float d = length(P + o * .001 - c) / s;
    bed = mix(bed, bed * 1.12 + .05, smoothstep(1., .9, d)); bed += vec3(.30, .36, .37) * smoothstep(.16, .0, abs(d - .93)) * (.45 + .55 * step(0., dot(P - c, vec2(-.6, -.8)))) + .7 * smoothstep(.26, .05, length((P + o * .001 - c) / s - vec2(-.38, -.42)));
  }
  base = mix(base, bed, wet);
}
`;
/** The room and the lamps in the water, below the shine of the sheet itself. */
export const WATER_SHINE = /* glsl */ `
#ifdef USE_ENVMAP
if (wet > .01) {
  vec3 wn = normalize((viewMatrix * uModel * vec4(wetN, 0.)).xyz); float nv2 = saturate(dot(wn, geometryViewDir)); vec3 room = getIBLRadiance(geometryViewDir, wn, .06);
  { vec3 k = vec3(.3, .6, .1); float lum = dot(room, k), most = 1.6 * RECIPROCAL_PI * dot(getIBLIrradiance(normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)), k); if (lum > most) room *= (most + (lum - most) * .1) / lum; } // a lamp or a bright window broken up by the ripples must not look like pale discs
  reflectedLight.indirectSpecular += room * (.05 + .75 * pow(1. - nv2, 4.)) * wet * under * (1. - line); 
}
#endif
`;
