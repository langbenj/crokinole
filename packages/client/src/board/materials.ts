/**
 * Surface shaders. Regulation lines, contact shadows and the soft reflections of pegs and discs are computed in the
 * shader from the shared constants, so they stay sharp at any distance and can never drift from the physics.
 */
import { Color, DataTexture, DoubleSide, Matrix4, MeshPhysicalMaterial, RepeatWrapping, ShaderMaterial, Vector4, type IUniform, type Texture } from 'three';
import { BOARD, DISC } from '@crok/shared';
import { DISC_GROOVE, DITCH_Y, HOLE_CHAMFER, LINE_WIDTH, RAIL_IN, RAIL_OUT } from './geometry';
import { EDGE, type edgeFor } from './discs';
import type { DiscLook } from './skins';
import { WATER_COLOR, WATER_PARS, WATER_SHINE } from './water';
import { GLASS_EXT, ROSE_COLOR, ROSE_PARS, ROSE_ROUGH, SPILL, SPILL_ADD, glassLight } from './glass';

export type Uniforms = Record<string, IUniform>;
export const MAX_DISCS = 16;
const f = (n: number) => { const s = String(n); return /[.e]/.test(s) ? s : s + '.0'; };

const blank = new DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.wrapS = blank.wrapT = RepeatWrapping; blank.needsUpdate = true;
export const tex = (t: Texture | null = null): IUniform => ({ value: t ?? blank });
export const blankTexture = blank;

const COMMON = /* glsl */ `
uniform vec3 uBoard; uniform vec4 uHand[4];
varying vec3 vP; varying vec3 vN; varying vec2 vT; varying float vA; varying vec3 vEye;
vec3 bent(vec3 p, vec3 n, vec2 dH, float side) {           // tilt n by a height field given its screen derivatives, metres
  vec3 sx = dFdx(p), sy = dFdy(p), a = cross(sy, n), b = cross(n, sx); float d = dot(sx, a) * side;
  return normalize(abs(d) * n - sign(d) * (dH.x * a + dH.y * b));
}
vec2 grad(sampler2D t, vec2 uv) {
  vec2 e = 1. / vec2(textureSize(t, 0));
  return vec2(texture2D(t, uv + vec2(e.x, 0.)).r - texture2D(t, uv - vec2(e.x, 0.)).r, texture2D(t, uv + vec2(0., e.y)).r - texture2D(t, uv - vec2(0., e.y)).r) / (2. * e);
}
vec2 toScreen(vec2 g, vec2 uv) { return vec2(dot(g, dFdx(uv)), dot(g, dFdy(uv))); }
float wall(float d, float h) { d = max(d, 0.); return .5 * (1. - d / sqrt(d * d + h * h)); }        // sky hidden by a long wall
// Sky hidden by the player's hand: a few balls (wrist, knuckles, two fingertips), so that it stands over the board and does not float.
float handShade(vec3 p) { float k = 1.; for (int i = 0; i < 4; i++) { vec3 d = uHand[i].xyz - p; float r = uHand[i].w, h = max(d.y, r * .7), l = h * h + dot(d.xz, d.xz); k *= 1. - min(.6, 1.1 * r * r * h / (l * sqrt(l) + 1e-9)); } return k; }
float post(float d, float r, float h) { d = max(d, 0.); return .62 * (r / (r + d)) * h * h / (h * h + d * d); }
`;
const VERT_HEAD = /* glsl */ `varying vec3 vP; varying vec3 vN; varying vec2 vT; varying float vA; varying vec3 vEye; attribute float aData;\n`;
const VERT_BODY = /* glsl */ `#include <begin_vertex>
vP = position; vN = normal; vT = uv; vA = aData; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;\n`;

interface Hooks { pars: string; color: string; rough: string; metal?: string; normal: string; coatNormal?: string; emissive?: string; coat?: string; after: string }

/** 1 = no light source is seen in the polish: looking straight down for the count, the lamp would hide the middle of the board. */
export const DULL = { value: 0 };
/** Balls that stand for the player's hand, board space: middle and radius. */
export const HAND = { value: Array.from({ length: 4 }, () => new Vector4(0, 9, 0, 0)) };
function build(uniforms: Uniforms, h: Hooks, key: string, defines: Record<string, unknown> = {}, thin = false): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({ clearcoat: 0.5, clearcoatRoughness: 0.2, roughness: 0.5, ...(thin ? { shadowSide: DoubleSide } : {}) });      // small parts cast from both faces, or light leaks under rolled edges
  Object.assign(m.defines!, defines);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { uDull: DULL, uHand: HAND });
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', VERT_BODY);
    const r = (chunk: string, code: string) => { s.fragmentShader = s.fragmentShader.replace(`#include <${chunk}>`, code); };
    r('common', '#include <common>\nuniform float uDull;\n' + COMMON + h.pars);
    r('map_fragment', h.color);
    r('roughnessmap_fragment', `float roughnessFactor = roughness;\n${h.rough}`);
    r('metalnessmap_fragment', `float metalnessFactor = metalness;\n${h.metal ?? ''}`);
    r('normal_fragment_maps', h.normal);
    r('clearcoat_normal_fragment_maps', `#ifdef USE_CLEARCOAT\n${h.coatNormal ?? ''}\n#endif`);
    r('emissivemap_fragment', h.emissive ?? '');
    r('lights_physical_fragment', `#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n${h.coat ?? ''}\nmaterial.clearcoatRoughness = clamp(material.clearcoatRoughness, .045, 1.);\n#endif`);
    r('aomap_fragment', `${h.after}\nreflectedLight.directSpecular *= 1. - uDull;\n#ifdef USE_CLEARCOAT\nclearcoatSpecularDirect *= 1. - uDull;\n#endif\n`);
  };
  m.customProgramCacheKey = () => key; m.userData.uniforms = uniforms;
  return m;
}
const OCCLUDE = /* glsl */ `
reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion(ao, material.diffuseContribution);
float so = computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), ao, material.roughness);
reflectedLight.indirectSpecular *= so; reflectedLight.directDiffuse *= mix(1., ao, .35) * (1. - .85 * touch); reflectedLight.indirectDiffuse *= 1. - .6 * touch;
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect *= mix(so, 1., .3);
#endif
`;

// Light thrown back up by the board, which the room's reflection map knows nothing about.
const BOUNCE = (k: number) => /* glsl */ `
#ifdef USE_ENVMAP
{
  vec3 upV = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), glow = uBoard * getIBLIrradiance(upV) * RECIPROCAL_PI * ${f(1.7 * k)};
  reflectedLight.indirectDiffuse += glow * material.diffuseContribution * (.5 - .5 * dot(geometryNormal, upV)) * mix(ao, 1., .5);
  vec3 rv = reflect(-geometryViewDir, geometryNormal), sky = rv - 2. * min(dot(rv, upV), 0.) * upV;       // the polished board mirrors the room back
  float down = smoothstep(.12, -.22, dot(rv, upV));
  vec3 pale = mix(glow, vec3(dot(glow, vec3(.3, .6, .1))), .45) * 1.1 + getIBLRadiance(geometryViewDir, normalize(geometryViewDir + sky), max(material.roughness, .3)) * (.10 + .5 * pow(1. - abs(dot(rv, upV)), 3.));
  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, pale * material.specularColorBlended * mix(ao, 1., .35), down * .85);
  #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect = mix(clearcoatSpecularIndirect, glow * (.04 + .96 * pow(1. - saturate(dot(geometryClearcoatNormal, geometryViewDir)), 5.)), down);
  #endif
}
#endif`;

/* ---------------------------------------------------------------- playing surface */

export function surfaceUniforms(): Uniforms {
  return {
    uBoard: { value: new Color() }, uAlbedo: tex(), uHeight: tex(), uRough: tex(), uInner: tex(), uScratch: tex(), uDust: tex(),
    uBump: { value: 0 }, uTint: { value: new Color(1, 1, 1) },
    uLineCol: { value: [new Color(), new Color(), new Color(), new Color()] },
    uLine: { value: new Vector4() },            // rough, metal, glow, wear
    uLineDepth: { value: 0 }, uShade: { value: 0 }, uVeil: { value: new Vector4() }, uVeilIn: { value: 0 },      // veil: colour, amount at the lines; amount in the middle
    uWear: { value: new Vector4() },            // scratch, dust, inner amount, inner depth
    uDustCol: { value: new Color() },
    uPegCol: { value: new Color() }, uPegGlow: { value: [new Color(0, 0, 0), new Color(0, 0, 0)] }, uGlowOn: { value: 0 },
    uDiscs: { value: Array.from({ length: MAX_DISCS }, () => new Vector4()) }, uDiscN: { value: 0 },
    uDiscCol: { value: [new Color(), new Color()] }, uTwenty: { value: 0 },
    uLead: tex(), uWater: tex(), uWet: { value: new Vector4() }, uModel: { value: new Matrix4() }, ...glassLight,
  };
}

export function surfaceMaterial(u: Uniforms, high: boolean): MeshPhysicalMaterial {
  return build(u, {
    pars: /* glsl */ `
uniform sampler2D uAlbedo, uHeight, uRough, uInner, uScratch, uDust;
uniform float uBump, uLineDepth, uGlowOn, uShade, uVeilIn; uniform vec4 uVeil; uniform vec3 uTint, uDustCol, uPegCol; uniform vec3 uLineCol[4]; uniform vec4 uLine, uWear;
uniform vec3 uPegGlow[2]; uniform vec4 uDiscs[${MAX_DISCS}]; uniform int uDiscN; uniform vec3 uDiscCol[2]; uniform float uTwenty;
float inHole = 0., bore = 0., low = 0.; vec2 ring = vec2(0.);                       // within the twenty hole; on its wall; how far down, 0 at the lip .. 1 on the floor
const float HW = ${f(LINE_WIDTH / 2)};
// Share of the pixel that a line covers. w = pixel footprint across the line.
float cover(float d, float w, float hw) { w = max(w, 1e-6); return clamp((hw - d) / w + .5, 0., 1.) - clamp((-hw - d) / w + .5, 0., 1.); }
float groove(float d, float e) { return -sign(d) * smoothstep(HW + e, HW, abs(d)) * smoothstep(HW - e * 1.5, HW, abs(d)) / e; }   // slope of the inlay's lips
vec2 pegCell(vec2 p) {                                         // nearest peg in its own frame
  float a = atan(p.x, p.y) - ${f(BOARD.pegPhase)}, k = ${f((Math.PI * 2) / BOARD.pegCount)}; a -= k * floor(a / k + .5);
  return length(p) * vec2(sin(a), cos(a)) - vec2(0., ${f(BOARD.line15R)});
}
// Soft mirror image of an upright cylinder: how much of the reflected cone it fills.
float mirror(vec3 o, vec3 d, vec2 c, float r, float top, float blur, out float y) {
  vec2 m = c - o.xz; float l = max(length(d.xz), 1e-4), t = dot(m, d.xz) / l; y = 0.;
  if (t < 0.) return 0.;
  float s = abs(m.x * d.z - m.y * d.x) / l, back = sqrt(max(r * r - s * s, 0.)), th = max(t - back, 0.); y = d.y / l * th;
  float b = blur * th + 2e-4;
  return smoothstep(r + b, r - b, s) * smoothstep(top + b, top - b, y);
}
${SPILL}${ROSE_PARS}
uniform mat4 uModel;
${WATER_PARS}`,
    color: /* glsl */ `
vec2 P = vP.xz; float R = length(P); vec2 Pd = P / max(R, 1e-5), Px = dFdx(P), Py = dFdy(P);
float up = smoothstep(.5, .95, vN.y), flat0 = up * step(-.0004, vP.y);
float fr = length(vec2(dot(Pd, Px), dot(Pd, Py))) * 1.15;     // the true width of a pixel across the ring, whichever way the ring runs: the lines have the same soft edge all round
vec2 q = abs(P); float dd = (q.x - q.y) * .70710678; vec2 dg = vec2(sign(P.x), -sign(P.y)) * .70710678;
float fd = length(vec2(dot(dg, Px), dot(dg, Py))) * 1.15, fa = max(fr, 1e-6);
vec3 dr = vec3(R - ${f(BOARD.line15R)}, R - ${f(BOARD.line10R)}, R - ${f(BOARD.outerLineR)});
vec2 wuv = P / .36 + .13; float dust = texture2D(uDust, P * mat2(.94, .34, -.34, .94) / .55).r;
float frayed = HW * (1. + uLine.w * .35 * (dust - .5));
float span = clamp((R - ${f(BOARD.line10R)}) / fa + .5, 0., 1.) * clamp((${f(BOARD.outerLineR)} - R) / fa + .5, 0., 1.);
float seen = max(frayed, fr * .7);                               // never thinner than a pixel, so far or small lines stay readable
vec4 lc = vec4(cover(dr.x, fr, seen), cover(dr.y, fr, seen), cover(dr.z, fr, seen), cover(dd, fd, max(frayed, fd * .7)) * span) * flat0;
float line = max(max(lc.x, lc.y), max(lc.z, lc.w));
vec3 lineCol = (uLineCol[0] * lc.x + uLineCol[1] * lc.y + uLineCol[2] * lc.z + uLineCol[3] * lc.w * (1. - max(lc.y, lc.z))) / max(lc.x + lc.y + lc.z + lc.w * (1. - max(lc.y, lc.z)), 1e-3);
vec3 base = texture2D(uAlbedo, vT).rgb * uTint;
if (vP.y < -.00002 && R < .03) {                                 // bored and turned: end grain where the wall cuts across the fibres, fine rings from the tool, the pip of its point in the middle
  inHole = 1.; low = clamp(-vP.y / ${f(BOARD.holeDepth)}, 0., 1.); bore = 1. - smoothstep(.55, .95, vN.y);
  float py = max(fwidth(vP.y), 1e-6), pr = max(fwidth(R), 1e-6), across = Pd.x * Pd.x, pores = texture2D(uDust, vec2(atan(P.x, P.y) * 2.4, vP.y * 90.)).r;
  base *= 1. - bore * (.10 + .24 * across * (.7 + .6 * pores)); base *= 1. - .10 * bore * sin(vP.y * ${f((Math.PI * 2) / 0.00055)}) * clamp(1.5 - py / .00020, 0., 1.);
  float ground = (1. - bore) * step(.5, low); base *= 1. - .055 * ground * sin(R * ${f((Math.PI * 2) / 0.0011)} + pores) * clamp(1.5 - pr / .00040, 0., 1.);
  base *= 1. - ground * (.5 * smoothstep(.0009 + pr, .0004, R) + .22 * clamp(1. - abs(R - ${f(BOARD.holeR - 0.0022)}) / max(pr, .00016), 0., 1.));
}
float hh = texture2D(uHeight, vT).r;
#ifdef INNER
if (uWear.z > 0.) {                                             // cracks and bubbles hang below the face
  vec3 V = normalize(vP - vEye); vec2 o = V.xz / max(-V.y, .2) * .62 * uWear.w / ${f(0.7044)};
  float a = texture2D(uInner, vT + o).r, b = texture2D(uInner, vec2(1. - vT.y, vT.x) + o * 2.2).r;
  base = mix(base, vec3(.90, .95, .98), clamp(a * .85 + b * .35, 0., 1.) * uWear.z * up);
  base *= mix(1., .86, (1. - a) * smoothstep(.4, .0, b) * .5);
}
#endif
${WATER_COLOR}
float lineKeep = 1. - uLine.w * smoothstep(.45, .85, dust) ;
${ROSE_COLOR}
if (uShade > 0. && came < .5) {                                             // a darker seam beside inlaid metal keeps it readable on a busy ground
  vec4 sd = vec4(cover(dr.x, fr, HW * 1.9), cover(dr.y, fr, HW * 1.9), cover(dr.z, fr, HW * 1.9), cover(dd, fd, HW * 1.9) * span) * flat0;
  base *= 1. - uShade * max(max(sd.x, sd.y), max(sd.z, sd.w));
}
// the artwork is quieter close to the lines and round the hole, as if rubbed there: one wash of colour, the drawing still shows through
float beside = min(min(abs(dr.x), abs(dr.y)), min(abs(dr.z), length(vec2(dd, max(max(${f(BOARD.line10R)} - R, R - ${f(BOARD.outerLineR)}), 0.)))));
float veil = max(uVeil.w * (1. - smoothstep(.0012, .0085, beside)), uVeilIn * (1. - smoothstep(${f(BOARD.line15R - 0.02)}, ${f(BOARD.line15R)}, R))) * flat0;
base = mix(base, uVeil.rgb, veil * (1. - came)); roseGlow *= 1. - veil;
base *= 1. - .34 * smoothstep(.0032, .0004, abs(R - ${f(BOARD.holeR + HOLE_CHAMFER)})) * up;      // the lip of the hole, dark from hands and discs
base = mix(base, lineCol, line * lineKeep);
roseGlow *= 1. - line * lineKeep;
float powder = uWear.y * smoothstep(.42, .9, dust) * up;
base = mix(base, uDustCol, powder * (1. - line * .5));
if (uTwenty > 0. && R < .05) {                                   // a twenty that counts: warm light at the lip and down the wall. The wood round it turns amber too, or pale maple would hide the light
  float e = R - ${f(BOARD.holeR + HOLE_CHAMFER)}; ring = inHole > .5 ? vec2(.8 * exp(-low * 2.), .6) : vec2(exp(-e * e / 2.4e-6), exp(-max(e, 0.) / .0085) * (1. - smoothstep(.022, .031, e)));
  base *= mix(vec3(1.), vec3(.80, .30, .07), min(uTwenty, 1.) * clamp(ring.y * .95, ring.x * .8, 1.));
}
diffuseColor.rgb = base;`,
    rough: `roughnessFactor = mix(texture2D(uRough, vT).r, uLine.x, line * lineKeep) + powder * .25; ${ROSE_ROUGH} roughnessFactor = clamp(mix(roughnessFactor, .55, wet * (1. - line)), .05, 1.);`,
    metal: `metalnessFactor = max(uLine.y * line * lineKeep, came * .85);`,
    normal: /* glsl */ `
vec2 dH = toScreen(grad(uHeight, vT), vT) * uBump * (1. - line * .8);
float e = max(.00012, max(fr, fd) * .7);
if (uLineDepth > 0. && flat0 > .5) {
  vec2 g = Pd * (groove(dr.x, e) + groove(dr.y, e) + groove(dr.z, e)) + dg * groove(dd, e) * span;
  dH -= vec2(dot(g, Px), dot(g, Py)) * uLineDepth * clamp(HW / e, 0., 1.);       // lips narrower than a pixel only tore the line in two
}
vec2 sH = toScreen(grad(uScratch, wuv), wuv) * uWear.x * 3.2e-5, rH = vec2(dot(roseG, Px), dot(roseG, Py)) * (1. - line);
dH = dH * (1. - max(pane, came)) + rH;
normal = bent(-vViewPosition, normal, dH, faceDirection);`,
    coatNormal: `clearcoatNormal = bent(-vViewPosition, nonPerturbedNormal, dH * mix(.45, 1., pane) - sH * (1. - .8 * pane), faceDirection);`,
    coat: `material.clearcoatRoughness += (dust - .45) * .16 * smoothstep(0., .05, uWear.y) + powder * .3 + (.8 - hh) * .1; material.clearcoat *= 1. - powder * .5; material.clearcoatRoughness = mix(material.clearcoatRoughness, .05, wet);
if (max(pane, came) > 0.) {                                      // fire-polished glass, bare lead
  float g = pane * (1. - line); material.clearcoat = mix(material.clearcoat * (1. - came), 1., g); material.clearcoatRoughness = mix(material.clearcoatRoughness, .055 + powder * .3, g); material.specularColorBlended *= 1. - .9 * g;
}`,
    emissive: /* glsl */ `
totalEmissiveRadiance += roseGlow;
if (uGlass.x > 0. && R > ${f(BOARD.line10R)}) totalEmissiveRadiance += diffuseColor.rgb * textureLod(uGlassDye, P * (${f(BOARD.line10R * 0.88)} / R) / ${f(GLASS_EXT)} + .5, 5.5).rgb * uGlass.x * 1.5 * exp((${f(BOARD.line10R)} - R) / .022) * flat0;  // the wood beside the lit glass
if (uTwenty > 0. && R < .05) totalEmissiveRadiance += (diffuseColor.rgb * .2 + vec3(1., .36, .05)) * (ring.x * .95 + ring.y * .11) * uTwenty;
if (uLine.z > 0.) {
  vec4 a = abs(vec4(dr, dd)); a.w = length(vec2(a.w, max(max(${f(BOARD.line10R)} - R, R - ${f(BOARD.outerLineR)}), 0.)));
  vec4 halo = (exp(-a / .0016) * .22 + exp(-a / .007) * .055) * up;
  vec4 core = lc;
  for (int i = 0; i < 4; i++) totalEmissiveRadiance += uLineCol[i] * uLine.z * (core[i] + halo[i]) + vec3(.55) * uLine.z * core[i] * .35;
  totalEmissiveRadiance += mix(uLineCol[0], uLineCol[1], smoothstep(-.012, .012, P.x)) * uLine.z * .14 * smoothstep(.0011, .0002, abs(R - ${f(BOARD.holeR + HOLE_CHAMFER)})) * step(-.002, vP.y);      // the lip, or nobody finds the hole on a black board
  if (vP.y < -.0003 && R < .03) totalEmissiveRadiance += mix(uLineCol[0], uLineCol[1], smoothstep(-.012, .012, P.x)) * uLine.z * .10 * (1. + vP.y / ${f(BOARD.holeDepth)});
}`,
    after: /* glsl */ `
float ao = 1., under = 1.;
vec2 pc = pegCell(P); float pd = length(pc) - ${f(BOARD.pegR)}, touch = flat0 * max(.9 * exp(-max(pd, 0.) / .0016), .42 * exp(-max(pd, 0.) / .0050));
if (flat0 > .5) ao *= 1. - post(pd, ${f(BOARD.pegR)}, .012);
if (vP.y < -.0004) {
  if (R > .03) ao *= mix(.42, .95, smoothstep(${f(DITCH_Y)}, 0., vP.y));
}
if (inHole > .5) {                                              // the light fails toward the bottom, first of all in the corner under the wall
  float dim = mix(1., mix(.60, .27, smoothstep(.0085, .0005, ${f(BOARD.holeR)} - R)), smoothstep(.5, 1., low) * (1. - bore)) * mix(1., mix(.95, .42, low), bore);
  #ifdef USE_ENVMAP                                              // the floor lights the wall a little, or it would be one black band
  reflectedLight.indirectDiffuse += bore * 2.2 * uBoard * getIBLIrradiance(normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)) * RECIPROCAL_PI * material.diffuseContribution;
  #endif
  ao *= dim; reflectedLight.directDiffuse *= mix(1., dim, .75); reflectedLight.directSpecular *= mix(1., .25, low);
}
for (int i = 0; i < uDiscN; i++) {
  vec2 c = uDiscs[i].xy - P; float d = length(c) - ${f(DISC.r)}, sunk = clamp(-uDiscs[i].z / .004, 0., 1.);
  if (inHole > .5 && uDiscs[i].z < .002) { float gap = max(d, 0.) + .0002, k = gap / (gap + max(-vP.y, 0.) * 1.1), on = 1. - smoothstep(0., .002, uDiscs[i].z); k = mix(1., k, on); ao *= k; touch = max(touch, .9 * (1. - k)); }      // little light gets down between a disc and the wall
  if (vP.y > -.001 && uDiscs[i].z > -.02) under *= 1. - 1.35 * post(d + .0002, ${f(DISC.r)}, .0095 * (1. - .62 * sunk)) * (1. - smoothstep(0., .02, uDiscs[i].z));
  if (vP.y > -.001 && uDiscs[i].z < .001) touch = max(touch, (1. - sunk) * max(1. - smoothstep(-.0012, .0010, d), .62 * exp(-max(d, 0.) / .0020)));
  if (uGlowOn > .5 && vP.y > -.001) totalEmissiveRadiance *= 1. - .8 * exp(-max(d, 0.) / .0022) * (1. - smoothstep(0., .006, uDiscs[i].z));       // a disc stands in the light of the tubes: a dark gap between the two
}
under *= handShade(vP); if (wet > .01) under *= 1. - .85 * touch * wet; under = max(under, .15); if (wet > .01) under = mix(under, sqrt(under), wet); ao *= under; reflectedLight.directDiffuse *= mix(1., under, .5);
totalEmissiveRadiance *= mix(1., mix(1., ao, .8) * (1. - .8 * touch), pane);      // much of the glow is the room's own light sent back up, so what stands on the glass still shades it
vec3 lit = (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * .4) / max(material.diffuseContribution, vec3(.02));
${OCCLUDE}
${WATER_SHINE}
#if defined(HQ) && defined(USE_CLEARCOAT)
if (flat0 > .5) {
  vec3 cn = normalize(vec3(0., 1., 0.) + (inverseTransformDirection(clearcoatNormal, viewMatrix) - inverseTransformDirection(nonPerturbedNormal, viewMatrix)) * .6);
  vec3 r = reflect(normalize(vP - vEye), cn); r.y = max(r.y, .02);
  float blur = material.clearcoatRoughness * .9 + .01, y; vec3 seen = vec3(0.); float cov = 0.;
  for (int i = 0; i < ${BOARD.pegCount}; i++) {
    float a = ${f(BOARD.pegPhase)} + float(i) * ${f((Math.PI * 2) / BOARD.pegCount)}; vec2 c = vec2(sin(a), cos(a)) * ${f(BOARD.line15R)};
    float k = mirror(vP, r, c, ${f(BOARD.pegR)}, ${f(BOARD.pegHeight)}, blur, y) * (1. - cov);
    seen += k * (uPegCol * lit + uPegGlow[i & 1] * uGlowOn); cov += k;
  }
  for (int i = 0; i < uDiscN; i++) {
    float k = mirror(vP, r, uDiscs[i].xy, ${f(DISC.r)}, ${f(DISC.h)} + min(uDiscs[i].z, 0.), blur, y) * (1. - cov);
    seen += k * uDiscCol[int(uDiscs[i].w)] * (lit * .8 + uGlowOn * .5); cov += k;
  }
  float nv = saturate(dot(geometryClearcoatNormal, geometryViewDir));
  #ifdef USE_ENVMAP                                             // a rubbed wax film smears lights towards the eye; the reflection map alone cannot
  vec3 tv = normalize(geometryViewDir - geometryClearcoatNormal * nv + 1e-5), sm = vec3(0.);
  for (int i = 0; i < 4; i++) { float k = (float(i) - 1.5) * .085 * (.35 + 4. * material.clearcoatRoughness); sm += getIBLRadiance(geometryViewDir, normalize(geometryClearcoatNormal + tv * k), material.clearcoatRoughness); }
  clearcoatSpecularIndirect = mix(clearcoatSpecularIndirect, sm * .25 * EnvironmentBRDF(geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness) * mix(so, 1., .3), .7);
  #endif
  clearcoatSpecularIndirect = clearcoatSpecularIndirect * (1. - cov) + seen * (.04 + .96 * pow(1. - nv, 5.));
}
#endif
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect *= 1. - .75 * touch;                   // where something stands on it the polish has no room to mirror
#endif`,
  }, 'crok-surface' + high, high ? { HQ: '', INNER: '' } : { INNER: '' });
}

/* ---------------------------------------------------------------- rail and ditch */

export function railUniforms(): Uniforms {
  return {
    uBoard: { value: new Color() }, uAlbedo: tex(), uHeight: tex(), uRough: tex(), uScratch: tex(), uDust: tex(), uTint: { value: new Color() }, uBump: { value: 0 },
    uStrip: { value: new Vector4() },          // v centre (m), half width (m), glow, on
    uStripA: { value: new Color() }, uStripB: { value: new Color() },
    uDusting: { value: new Vector4(0, 0, 0, 0) }, uEnd: { value: 0 },      // uEnd: 1 = made of timber segments
  };
}

export function railMaterial(u: Uniforms, part: 'rail' | 'ditch'): MeshPhysicalMaterial {
  const ditch = part === 'ditch';
  return build(u, {
    pars: /* glsl */ `
uniform sampler2D uAlbedo, uHeight, uRough, uScratch, uDust; uniform vec3 uTint, uStripA, uStripB; uniform float uBump, uEnd; uniform vec4 uStrip, uDusting;
float cov1(float d, float w, float hw) { w = max(w, 1e-6); return clamp((hw - d) / w + .5, 0., 1.) - clamp((-hw - d) / w + .5, 0., 1.); }`,
    color: /* glsl */ `
float R = length(vP.xz), s = vT.y * .14; diffuseColor.rgb = texture2D(uAlbedo, vT).rgb * uTint;
${ditch ? '' : /* glsl */ `if (uEnd > 0.) {                                              // turned from straight segments: toward each joint the cut runs across the fibres, which drink more oil and show their open ends
  float sx = fract(vT.x * 4.), dj = (.5 - abs(sx - .5)) * ${f((Math.PI * 2) / 12)} * R, pore = texture2D(uDust, vec2(vT.y * 5.2, sx * 23.)).r, fine = texture2D(uDust, vec2(vT.y * 13., sx * 9.)).r;
  diffuseColor.rgb *= 1. - uEnd * exp(-dj / .017) * (.24 + .34 * smoothstep(.38, .62, pore * .6 + fine * .4)); diffuseColor.rgb *= 1. - .24 * uEnd * smoothstep(.0007 + fwidth(dj), .0002, dj);
}
`}float strip = ${ditch ? '0.' : 'uStrip.w * cov1(s - uStrip.x, fwidth(s), uStrip.y)'};
vec3 stripCol = mix(uStripA, uStripB, smoothstep(-.5, .5, sin(atan(vP.x, vP.z) * 2. + .9)));
diffuseColor.rgb = mix(diffuseColor.rgb, stripCol, strip);
vec2 wuv = vP.xz / .36; float dust = texture2D(uDust, vP.xz / .31).r, dust2 = texture2D(uDust, vP.xz / .083).r, hh = texture2D(uHeight, vT).r;
float lay = 0.;
${ditch ? /* glsl */ `
if (uDusting.w > 0.) {                                          // powder drifts into the corners
  float corner = min(R - ${f(BOARD.surfaceR)}, ${f(RAIL_IN)} - R) / ${f(BOARD.ditchWidth / 2)};
  lay = smoothstep(.62, .95, uDusting.w * (.75 * dust + .45 * dust2 + .40 * (1. - corner) + .25 * (1. - hh)) + .02) ; lay = max(lay, uDusting.w * uDusting.w * .35 * dust2);
  diffuseColor.rgb = mix(diffuseColor.rgb, uDusting.rgb * (.9 + .15 * dust2), lay);
}` : ''}`,
    rough: `roughnessFactor = clamp(mix(texture2D(uRough, vT).r, .3, strip) + lay * .3 ${ditch ? '+ .08' : ''}, .05, 1.);`,
    metal: `metalnessFactor = strip * step(uStrip.z, 0.) * .85;`,
    normal: /* glsl */ `
vec2 dH = toScreen(grad(uHeight, vT), vT) * uBump * (1. - strip) * (1. - lay * .7);
${ditch ? 'vec2 du = vP.xz / .083; dH += toScreen(grad(uDust, du), du) * lay * .0012;' : ''}
vec2 sH = toScreen(grad(uScratch, wuv), wuv) * 2.4e-5;
normal = bent(-vViewPosition, normal, dH, faceDirection);`,
    coatNormal: `clearcoatNormal = bent(-vViewPosition, nonPerturbedNormal, dH * .6 - sH, faceDirection);`,
    coat: `material.clearcoatRoughness += (dust - .45) * .2 + (.8 - hh) * .12; material.clearcoat *= 1. - lay;`,
    emissive: /* glsl */ `
if (uStrip.z > 0.) {
  totalEmissiveRadiance += strip * uStrip.z * (stripCol + .2);
  ${ditch
    ? `float d = ${f(RAIL_IN)} - R; totalEmissiveRadiance += stripCol * uStrip.z * .10 / (1. + pow(d / .016, 2.));`
    : `float d = abs(s - uStrip.x); totalEmissiveRadiance += stripCol * uStrip.z * step(s, .050) * (exp(-d / .0022) * .22 + exp(-d / .012) * .05) * (1. - strip);`}
}`,
    after: /* glsl */ `
float ao = 1., touch = 0.;
${ditch
    ? `ao = max(.12, 1. - wall(R - ${f(BOARD.surfaceR)}, .020) - wall(${f(RAIL_IN)} - R, .042));`
    : `float inner = step(R, ${f(RAIL_IN + 0.0035)}) * step(-.0205, vP.y); ao = mix(1., mix(.45, 1., smoothstep(-.022, .012, vP.y)), inner) * mix(.5, 1., max(inner, smoothstep(-.054, -.03, vP.y))) * handShade(vP);`}
${OCCLUDE}
${ditch ? '' : BOUNCE(0.55)}`,
  }, 'crok-' + part);
}

/* ---------------------------------------------------------------- discs */

export function discUniforms(): Uniforms {
  return {
    uBoard: { value: new Color() }, uGrain: tex(), uScratch: tex(), uLight: { value: new Color() }, uDark: { value: new Color() }, uMark: { value: new Color() }, uWorn: { value: new Color() },
    uD: { value: new Vector4() },               // wear, glow, owner, tone
    uSeed: { value: new Vector4() },            // cos, sin, offset, offset
    uArt: { value: 0 },                         // drawing on the face, ART in discs.ts
    uRim: { value: new Vector4() },             // stain on the edge: colour, amount
    uLineA: { value: new Vector4() }, uLineB: { value: new Color() },   // 'clearer pieces': outer line and on/off, the line within it
    uBand: { value: 0 },                        // half width of a ring of the inlay's colour let into the bead, metres; 0 = none
    ...glassLight,
  };
}

export function discMaterial(u: Uniforms, high: boolean): MeshPhysicalMaterial {
  return build(u, {
    pars: /* glsl */ `uniform sampler2D uGrain, uScratch; uniform vec3 uLight, uDark, uMark, uWorn; uniform vec4 uD, uSeed; uniform float uBand, uArt; uniform vec4 uRim, uLineA; uniform vec3 uLineB; float stain = 0., hair = 0.;
${SPILL}
float grainAt(vec3 g, vec3 n) {
  float l = texture2D(uGrain, vec2(.25 + (g.x / .08 + uSeed.z) * .5, .5 + (abs(n.y) > .7 ? g.z : g.y + sign(g.z) * .02) / .08 + uSeed.w)).r;
  float e = texture2D(uGrain, vec2(.75 + (g.z / .08 + uSeed.w) * .5, .5 + g.y / .08 + uSeed.z)).r;
  return mix(l, e, smoothstep(.55, .85, abs(n.x)));
}`,
    color: /* glsl */ `
float R = length(vP.xz), face = smoothstep(.7, .95, abs(vN.y)); mat2 rot = mat2(uSeed.x, uSeed.y, -uSeed.y, uSeed.x);
vec3 g = vec3(rot * vP.xz, vP.y).xzy, gn = vec3(rot * vN.xz, vN.y).xzy;
float gr = grainAt(g, gn), px = max(fwidth(R), 1e-6);
vec3 base = mix(uDark, uLight, gr) * uD.w;
float edge = smoothstep(.55, .75, abs(vN.y)) * smoothstep(.98, .85, abs(vN.y));
float sc = texture2D(uScratch, vP.xz / .09 + uSeed.zw).r;
base = mix(base, uWorn, uD.x * clamp(edge * (gr * 1.5 - .15) + sc * .8 * face, 0., 1.));
float bead = smoothstep(.0006 + px, 0., abs(R - ${f(DISC_GROOVE)})) * face; base *= 1. - .16 * bead;
if (uBand > 0.) base = mix(base, uMark * (.8 + .3 * gr), clamp(.5 - (abs(R - ${f(DISC_GROOVE)}) - uBand) / px, 0., 1.) * face);
// the inlay: seat 0 a solid plug, seat 1 a ring
float md = uArt > .5 ? 1. : uD.z < .5 ? R - .0023 : abs(R - .0031) - .00055, mk = clamp(.5 - md / px, 0., 1.) * face;
base = mix(base, uMark * (.8 + .3 * gr), mk); base *= 1. - .25 * clamp(1. - abs(md) / max(px, .00012), 0., 1.) * face;
if (uArt > .5) {                                                // inlays and drawings; d: metres outside the shape
  vec2 q = rot * vP.xz; float an = atan(q.y, q.x), d = 1., d2 = 1., tone2 = 1., few = 1.;
  if (uArt < 1.5) { float k = ${f(Math.PI / 4)}, i = floor(an / k + .5), t = an - i * k, far = mix(.0078, .0108, step(mod(abs(i), 2.), .5)), w = abs(t), h = k * .5, nn = .0044; float edgeR = far * nn * sin(h) / (far * sin(w) + nn * sin(h - w)); d = (R - edgeR) * .45; tone2 = t > 0. ? 1. : .74; }
  else if (uArt < 2.5) { float s = sin(an * 6.) * R / 6.; d = max(-s, .0030 - R); d2 = abs(R - .0030) - .00035; }
  else if (uArt < 3.5) { vec2 p = q + vec2(0., .0004); d = (length((p - vec2(0., -.0024)) / vec2(1.25, 1.)) - .0036); d = min(d, (length((vec2(abs(p.x), p.y) - vec2(.0022, .0045)) / vec2(.82, 1.15)) - .0017)); d = min(d, (length((vec2(abs(p.x), p.y) - vec2(.0060, .0017)) / vec2(.82, 1.1)) - .0016)); }
  else if (uArt < 4.5) { vec2 p = q * 210. + uSeed.zw * 40.; float n = sin(p.x + 1.7 * sin(p.y * .9 + 1.3 * sin(p.x * .7))) + .5 * sin(p.y * 2.1 + 2. * sin(p.x * 1.3 + uSeed.z * 9.)); float v = exp(-abs(n) * 7.) * (.35 + .65 * smoothstep(-.6, .8, sin(p.x * .6 - p.y * .4))); vec3 deepc = mix(uDark, uLight, .5 + .5 * sin(n * 2.2)); base = mix(deepc, uMark, v * .75) * uD.w; }
  else if (uArt < 5.5) { float c = abs(cos(an * 3.)); d = (R - .0022 - .0060 * c) * .6; d2 = R - .0022; tone2 = .8 + .2 * smoothstep(.002, .009, R); }
  // grooves finer than a pixel count for their share of it, or the whole face went dark
  else if (uArt < 6.5) { float g1 = abs(fract(R / .0019) - .5) * .0019; d = g1 - .00016; d = max(d, R - .0112); tone2 = 1.2; few = mix(1., .3, smoothstep(.0003, .0008, px)); }
  else { d = abs(R - .0072) - .0006; d = min(d, R - .0021); }
  float on = clamp(.5 - d / px, 0., 1.) * face * few; base = mix(base, uMark * (.82 + .26 * gr) * tone2, on);
  float cut = clamp(1. - abs(d) / max(px, .00012), 0., 1.) * face * few; base *= 1. - .22 * cut;
  if (d2 < .9) base = mix(base, uArt < 3. ? uLight : uDark, clamp(.5 - d2 / px, 0., 1.) * face);
  mk = max(mk, on);
}
base *= mix(1., .8, (1. - smoothstep(.3, .7, abs(vN.y))) * (1. - uD.y));       // end grain drinks the oil: the side is a shade darker than the face
stain = uRim.a * clamp(.5 + (R - ${f(DISC.r)} + (uRim.r > .3 ? .0024 : clamp(px * 2.4, .0034, .0052))) / px, 0., 1.); base = mix(base, uRim.rgb * (.7 + .5 * gr) * mix(2.4, .6, smoothstep(.1, .7, abs(vN.y))), stain);      // the side stands in the shade: the stain is thinner there, or it would be black. Far off the ring is a little wider: under two pixels it only greyed the face
if (uLineA.a > .5) {                                            // clearer pieces: a hair line at the turn of the edge, and its opposite just within
  float hw = max(.00045, px * .7), b = clamp(.5 + (hw - abs(R - ${f(DISC.r - 0.0026)} + hw)) / px, 0., 1.) * face, a = smoothstep(-px, px, R - ${f(DISC.r - 0.0022)}) * smoothstep(.0008, .0014, vP.y);
  base = mix(mix(base, uLineB, b * .9), uLineA.rgb, a * .92); hair = max(a, b); stain = max(stain, hair);
}
diffuseColor.rgb = base; `,
    metal: `metalnessFactor *= 1. - stain;`,
    rough: `roughnessFactor = clamp(roughness + (.5 - gr) * .18 + sc * .15 - edge * .12, .06, 1.);`,
    normal: /* glsl */ `
float turn = cos(R * ${f((Math.PI * 2) / 0.00062)}) * .5 + cos(R * ${f((Math.PI * 2) / 0.00171)} + uSeed.z * 9.) * .5;       // tool marks from the lathe
float fade = clamp(1.4 - px / .00032, 0., 1.); vec2 dh = vec2(dFdx(R), dFdy(R)) * turn * .035 * fade * face * (1. - uD.y);
normal = bent(-vViewPosition, normal, dh + vec2(dFdx(gr), dFdy(gr)) * 1.2e-5 * (1. - uD.y), faceDirection);`,
    coatNormal: high ? `vec2 su = vP.xz / .09 + uSeed.zw; clearcoatNormal = bent(-vViewPosition, nonPerturbedNormal, dh * .5 - toScreen(grad(uScratch, su), su) * 6e-6 * face, faceDirection);` : '',
    coat: `material.clearcoatRoughness += sc * .3;`,
    emissive: /* glsl */ `
if (uD.y > 0.) {                                                // dyed acrylic pipes light to its edges
  float rim = smoothstep(.0085, .0155, R); float sidev = 1. - face;
  float h01 = vP.y / ${f(DISC.h)} + .5, nv = saturate(dot(normalize(vViewPosition), normal));
  float band = .35 + 1.5 * pow(abs(h01 * 2. - 1.), 2.5) + .5 * h01;                 // caught at the rolled edges, clearer between
  totalEmissiveRadiance += uLight * uD.y * (.38 + 1.7 * rim * rim * face + 1.25 * sidev * band * (.45 + .75 * nv)) + uMark * mk * .35;
  totalEmissiveRadiance += (uLight * .6 + .12) * uD.y * smoothstep(.0009, .0, abs(R - .0142)) * face;
  totalEmissiveRadiance *= 1. - .85 * hair;
}`,
    after: `float ao = mix(.45, 1., smoothstep(${f(-DISC.h / 2)}, ${f(-DISC.h / 2 + 0.006)}, vP.y)), touch = 0.; ${OCCLUDE} ${BOUNCE(1)} ${SPILL_ADD(1)}
float bevel = smoothstep(.99, .9, abs(vN.y)) * (1. - metalnessFactor);      // the turned edge shines in the lamps only. The pale sheen of the whole room on it made the far edge melt into the board
reflectedLight.indirectSpecular *= 1. - .75 * bevel;
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect *= 1. - .8 * bevel;
#endif`,
  }, 'crok-disc' + high, {}, true);
}

/** Puts a set of discs on a material: colours, drawing, stained edge, and the hair line of 'clearer pieces'. */
export function dressDisc(u: Uniforms, m: MeshPhysicalMaterial, d: DiscLook, e: ReturnType<typeof edgeFor>, owner: number, tone: number, clear: boolean): void {
  const c = (x: IUniform, hex: number) => (x.value as Color).set(hex), four = (x: IUniform, hex: number, w: number) => { const q = new Color(hex); (x.value as Vector4).set(q.r, q.g, q.b, w); };
  c(u.uLight!, d.light); c(u.uDark!, d.dark); c(u.uMark!, d.mark); c(u.uWorn!, d.worn); u.uArt!.value = d.art ?? 0; u.uBand!.value = d.band ?? 0; u.uD!.value.set(d.wear, d.glow ?? 0, owner, d.glow ? 1 : tone);
  four(u.uRim!, EDGE[e.tone], e.amount); four(u.uLineA!, EDGE[e.line], clear ? 1 : 0); c(u.uLineB!, EDGE[e.line === 'dark' ? 'pale' : 'dark']);
  m.roughness = d.rough; m.metalness = d.metal ?? 0; m.clearcoat = d.coat; m.clearcoatRoughness = d.glow ? 0.06 : 0.28;
  m.opacity = d.opacity ?? 1; const see = m.opacity < 1; if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; }
}

/* ---------------------------------------------------------------- pegs */

export function pegUniforms(): Uniforms { return { uBoard: { value: new Color() }, uGlowA: { value: new Color(0, 0, 0) }, uGlowB: { value: new Color(0, 0, 0) }, uGlow: { value: 0 }, ...glassLight }; }

export function pegMaterial(u: Uniforms): MeshPhysicalMaterial {
  return build(u, {
    pars: `uniform vec3 uGlowA, uGlowB; uniform float uGlow; ${SPILL}`, color: '', rough: '', normal: '',
    emissive: `if (uGlow > 0.) totalEmissiveRadiance += mix(uGlowA, uGlowB, step(.5, vA)) * uGlow * (.45 + .75 * smoothstep(.002, .0136, vP.y)) + uGlow * .18 * smoothstep(.009, .0136, vP.y);`,
    after: `float ao = mix(.55, 1., smoothstep(-.001, .007, vP.y)), touch = 0.; ${OCCLUDE} ${BOUNCE(1)} ${SPILL_ADD(1)}
if (uGlass.x > 0.) reflectedLight.indirectSpecular += material.specularColorBlended * .5 * glassSpill(vP, inverseTransformDirection(geometryNormal, viewMatrix));`,
  }, 'crok-peg', {}, true);
}

/* ---------------------------------------------------------------- discs beside the board */

/**
 * Soft contact shadows under the discs in the ditch, in the trays and on the table; those on the playing surface are in its own shader.
 * One draw call: flat squares, placed by a list of uniforms. What stands in the way (walls, the discs themselves) hides the rest of a square.
 */
export const MAX_LOW = 24, LOW_HALF = DISC.r + 0.014;
export function lowUniforms(): Uniforms { return { uLow: { value: Array.from({ length: MAX_LOW }, () => new Vector4()) } }; } // x, height of the floor, z, strength; strength -1 = the board itself
export const lowMaterial = (uniforms: Uniforms) => new ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  vertexShader: `uniform vec4 uLow[${MAX_LOW}]; varying vec2 q; varying float k; void main(){ vec4 d = uLow[gl_InstanceID]; q = position.xz * (d.w < 0. ? ${f(0.5 / LOW_HALF)} : 1.); k = d.w; gl_Position = projectionMatrix * modelViewMatrix * vec4(vec3(q.x, 0., q.y) + d.xyz, 1.); }`,
  fragmentShader: `varying vec2 q; varying float k; void main(){ if (k < 0.) { float e = max(length(q) - ${f(RAIL_OUT - 0.003)}, 0.); gl_FragColor = vec4(0., 0., 0., min(.96, .72 * exp(-e / .0060) + .32 * exp(-e / .017)) * (1. - smoothstep(.04, .07, e))); return; }   // the whole board, on the table
    float l = length(q), d = max(l - ${f(DISC.r)}, 0.); gl_FragColor = vec4(0., 0., 0., k * (.5 * exp(-d / .0016) + .38 * exp(-d / .0055)) * (1. - smoothstep(.008, .0135, d))); }`,
});
