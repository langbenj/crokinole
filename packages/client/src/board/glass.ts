/**
 * The leaded rose of the 'glass' board: old rolled glass, 5.5 mm thick, over a softly lit bed. All of it is drawn in the
 * surface shader; the surface itself stays flat. No second scene render: what lies under the glass is known, so the bent
 * eye ray is simply followed down to it.
 *
 * Techniques learnt from the player's own Stained Glass Destruction Derby (docs/CREDITS.md): colour that deepens with the
 * length of the path, a tone and streak direction for every pane, light threads under the ripples, glass darkening into
 * the lead, and coloured light carried on to whatever stands near.
 */
import { DataTexture, Vector4, type IUniform } from 'three';
import { BOARD } from '@crok/shared';

/** Side of the square the rose maps cover, and the range of lead distances they hold (tools/blender/board/glassrose.py). */
export const GLASS_EXT = 0.4176, LEAD_IN = 0.0025, LEAD_OUT = 0.005;
const f = (n: number) => { const s = String(n); return /[.e]/.test(s) ? s : s + '.0'; };

const dark = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); dark.needsUpdate = true;
export const darkTexture = dark;
/** Shared by everything that can stand in the coloured light: surface, discs, pegs, hands. x: lamp strength, 0 = no glass; y: spill. */
export const glassLight: Record<'uGlassDye' | 'uGlass', IUniform> = { uGlassDye: { value: dark }, uGlass: { value: new Vector4() } };

/** Light rising out of the glass on to a point w with normal n, both in world space. */
export const SPILL = /* glsl */ `
uniform sampler2D uGlassDye; uniform vec4 uGlass;
vec3 glassSpill(vec3 w, vec3 n) {
  float h = max(w.y, 0.), wide = .006 + h * 1.3; vec2 at = (w.xz + n.xz * (.004 + h)) / ${f(GLASS_EXT)} + .5;
  float lod = log2(max(wide * float(textureSize(uGlassDye, 0).x) * ${f(1 / GLASS_EXT)}, 1.)), under = .5 - .5 * n.y;
  return textureLod(uGlassDye, clamp(at, 0., 1.), lod).rgb * (under * under * .8 + under * .2) * uGlass.x * uGlass.y / (1. + h * h / .012);
}
`;
/** Adds that light to a three standard material, after its other lights. */
export const SPILL_ADD = (k: number) => /* glsl */ `
if (uGlass.x > 0.) reflectedLight.indirectDiffuse += material.diffuseContribution * ${f(k)} * glassSpill(cameraPosition + (vec4(-vViewPosition, 0.) * viewMatrix).xyz, inverseTransformDirection(geometryNormal, viewMatrix));`;

export const ROSE_PARS = /* glsl */ `
uniform sampler2D uLead; vec3 roseGlow = vec3(0.); float pane = 0., came = 0.; vec2 roseG = vec2(0.); float tin = 0.;
float leadAt(vec2 u, vec2 gx, vec2 gy) { return textureGrad(uLead, u, gx, gy).r * ${f(LEAD_IN + LEAD_OUT)} - ${f(LEAD_IN)}; }
// The lamps under the diffuser: one behind each great light, one in the middle.
float bed(vec2 p) {
  float a = atan(p.x, p.y), k = ${f(Math.PI / 4)}; a -= k * floor(a / k + .5); vec2 c = length(p) * vec2(sin(a), cos(a)) - vec2(0., .146);
  return .50 + .80 * exp(-dot(c, c) / .0010) + .45 * exp(-dot(p, p) / .0042);
}`;

/** Runs in the colour step. In: P, R, Px, Py, flat0, base. Out: base, pane, came, tin, roseG (slope of the face), roseGlow. */
export const ROSE_COLOR = /* glsl */ `
if (uGlass.x > 0. && flat0 > .01 && R < ${f(BOARD.line10R + 0.0045)}) {
  vec2 gu = P / ${f(GLASS_EXT)} + .5, gx = Px / ${f(GLASS_EXT)}, gy = Py / ${f(GLASS_EXT)}; float fp = max(length(Px), length(Py)) * .75 + 1e-6;
  float sd = leadAt(gu, gx, gy); came = clamp(.5 - sd / fp, 0., 1.); pane = (1. - came) * step(R, ${f(BOARD.line10R)});
  float h = textureGrad(uInner, gu, gx, gy).r; tin = smoothstep(.40, .74, h) * came;
#ifdef HQ
  const float E = ${f(1 / 2048)}; const float M = ${f(2048 / GLASS_EXT)}; float near = smoothstep(.0016, .0005, fp);
  float top = mix(.60, 1., came); h = min(h, top);                // bubbles stay inside: the face is fire-polished and whole
  vec2 gh = min(vec2(textureGrad(uInner, gu + vec2(E, 0.), gx, gy).r, textureGrad(uInner, gu + vec2(0., E), gx, gy).r), top) - h;
  vec2 gs = vec2(leadAt(gu + vec2(E * 2., 0.), gx, gy), leadAt(gu + vec2(0., E * 2.), gx, gy)) - sd; gs /= max(length(gs), 1e-5);
  roseG = gh * M * .00042 * pane - gs * came * smoothstep(-.0011, -.0001, sd) * .38 * near + gh * M * .00016 * came;
  // the bent ray, down through the thickness to the lamp bed
  vec3 V = normalize(vP - vEye), T = refract(V, normalize(vec3(-roseG.x, 1., -roseG.y)), .658); vec2 o = T.xz / max(-T.y, .2) / ${f(GLASS_EXT)};
  float low = leadAt(gu + o * .0068, gx, gy), h2 = textureGrad(uInner, gu + o * .0032, gx, gy).r;
  vec2 od = o * clamp(sd / .0022, 0., 1.);                       // never the neighbour's colour
  vec3 dye = textureGrad(uGlassDye, gu + od * .0036, gx, gy).rgb; dye.r = mix(dye.r, textureGrad(uGlassDye, gu + od * .0054, gx, gy).r, .6);
  float thick = (.62 + .95 * h) / max(-T.y, .4), clear = smoothstep(.0002, .0016, min(low, sd + .0006));
  float walls = smoothstep(-.0009, .0012, low), thread = pow(1. - abs(2. * fract(h2 * 5.5) - 1.), 5.) * near;
  float seed = smoothstep(.63, .70, h2) * clear * near, spark = smoothstep(.80, .95, h2) * clear * near;
  vec3 deep = pow(max(dye, vec3(.0015)), vec3(thick));
  roseGlow = deep * bed(P + T.xz / max(-T.y, .2) * .030) * (.80 + .55 * thread) * mix(.10, 1., walls);
  // The glass holds the light: it wanders inside every pane, so the whole body glows, and gathers where the pane ends, soft and bright along the lead.
  float rim = exp(-max(sd, 0.) / .0017), wide = exp(-max(sd, 0.) / .0042); vec3 milk = pow(dye, vec3(1.12));
  roseGlow = roseGlow * .52 + milk * (.16 + .42 * wide) + milk * rim * 1.25 + dye * .35 * smoothstep(.0011, .0003, abs(sd - .0007)) * near;
  roseGlow = roseGlow * (1. - .50 * seed + 1.5 * spark) + spark * .10;
#else
  vec3 dye = textureGrad(uGlassDye, gu, gx, gy).rgb, deep = dye; roseGlow = dye * bed(P) * .62 + dye * (.20 + .34 * exp(-max(sd, 0.) / .0042) + .85 * exp(-max(sd, 0.) / .0017));
  roseG = vec2(0.);
#endif
  float old = .8 + .5 * (h - .4);
  vec3 lead = mix(vec3(.105, .110, .120) * old, vec3(.30, .31, .32), tin * .8) * (1. - .6 * smoothstep(-.0005, .0001, sd));
  base = mix(base, deep * .42, pane); base = mix(base, lead, came); roseGlow = (roseGlow * pane + textureLod(uGlassDye, gu, 4.6).rgb * came * (1. - tin * .5) * .15) * uGlass.x; // and spills over the lead between two panes
}`;
export const ROSE_ROUGH = /* glsl */ `roughnessFactor = mix(roughnessFactor, mix(.55, .36, tin), came * (1. - line)); roughnessFactor = mix(roughnessFactor, .5, pane * (1. - line));`;
