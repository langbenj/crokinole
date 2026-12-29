/**
 * How a clip is drawn. Colour is in the top half of the frame, the matte (white = there) in the bottom half; a still is an ordinary picture
 * with alpha. A clip is finished colour, while the room is light that still has to go through the tone curve (in game/post.ts, or in the
 * material itself on the light path). So the curve is taken off here first: whatever comes after puts it back, and the clip looks as filmed.
 */
import * as THREE from 'three';
import type { FilmLight } from './film.plan.ts';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const PICK = `
varying vec2 vUv; uniform sampler2D a, b; uniform vec2 still, rows; uniform float fade; uniform vec2 choke; uniform vec3 key; uniform vec2 edge; uniform float show, below, legN, soft; uniform vec3 legs[8];
vec4 tap(sampler2D t, float s, float h, vec2 u) {
  u = clamp(u, 0., 1.); if (s > .5) return texture2D(t, u);
  float v = clamp(u.y, 3. * h, 1. - 3. * h); // the seam between picture and matte must not bleed: colour is stored at half size
  return vec4(texture2D(t, vec2(u.x, .5 + .5 * v)).rgb, texture2D(t, vec2(u.x, .5 * v)).g);
}
/** Clear matte, no rim of the old background; premultiplied, still in screen colours. */
vec4 look(sampler2D t, float s, float h, vec2 d) {
  // A clip has several of its pixels in one of the screen's. Twenty-five samples under a bell a little wider than that pixel: thin things (a chair's legs, a broom) neither sparkle nor step, and he is a touch out of focus like the room behind him.
  vec4 c = vec4(0.); float w = 0.; for (int y = -TAPS; y <= TAPS; y++) for (int x = -TAPS; x <= TAPS; x++) { float k = exp(-.32 * float(x * x + y * y)); c += k * tap(t, s, h, vUv + d * vec2(x, y) * (2. / float(TAPS))); w += k; } c /= w;
  float m = clamp((c.a - choke.x) / (choke.y - choke.x), 0., 1.);
  c.rgb = mix(c.rgb, clamp((c.rgb - key * (1. - c.a)) / max(c.a, .15), 0., 1.), edge.x);
  c.g = mix(c.g, min(c.g, max(c.r, c.b)), edge.y);
  #ifdef FEATHER
  // Cut out with scissors he does not belong to the room: the last few of the screen's pixels thin out toward the outline. Told by the slope of the matte, which is nothing in the middle of a chair's leg, so thin things stay.
  if (m > .004) { vec2 near = vec2(0.), wide = vec2(0.); for (int i = 0; i < 6; i++) { float q = 1.0472 * float(i); vec2 n = vec2(cos(q), sin(q)), o = vec2(sin(q + .2618 * 5.), -cos(q + .2618 * 5.)); near += n * tap(t, s, h, vUv + d * n * 3.2).a; wide += o * tap(t, s, h, vUv + d * o * 7.).a; }
    m *= 1. - .5 * min(1., length(near) / 1.9) - .34 * min(1., length(wide) / 1.9); }
  #endif
  return vec4(c.rgb * m, m);
}
vec4 both() { vec2 d = fwidth(vUv) * soft; vec4 c = fade < 1. ? look(a, still.x, rows.x, d) : vec4(0.); if (fade > 0.) c = mix(c, look(b, still.y, rows.y, d), fade);
  if (vUv.y < 0. && legN > .5) { float on = 0., s = fwidth(vUv.x); for (int i = 0; i < 8; i++) { vec3 l = legs[i]; on = max(on, smoothstep(l.x - s, l.x + s, vUv.x) * smoothstep(l.y + s, l.y - s, vUv.x) * step(-vUv.y / max(below, .001), l.z)); } c *= on; }
  return c * show; }
`;
/** A picture's own colours, taken back through the tone curve: for the clips, and for the dog, who wears the coat he has on film (people/dog.ts). */
export const FILMED = `uniform vec3 tint; uniform float expo; uniform vec2 grade;
vec3 unfit(vec3 y) { y = clamp(y, 0., .95); vec3 A = 1. - .983729 * y, B = .0245786 - .432951 * y, C = -.000090537 - .238081 * y; return (-B + sqrt(B * B - 4. * A * C)) / (2. * A); }
const mat3 OUT_ = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602), IN_ = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777);
vec3 filmed(vec3 c) { c = clamp(c, 0., 1.); c = max(c - grade.x, 0.) / (1. - grade.x); c = clamp(mix(vec3(dot(c, vec3(.3, .6, .1))), c, grade.y), 0., 1.); c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(vec3(.04045), c));
  return max(vec3(0.), inverse(IN_) * unfit(inverse(OUT_) * c)) * .6 / max(expo, .01) * tint; }`;
const COLOUR = `#define TAPS 2
#define FEATHER
${PICK}
${FILMED}
void main() {
  vec4 p = both(); if (p.a < .004) discard;
  vec3 c = filmed(p.rgb / p.a);
  if (vUv.y < 0.) c *= mix(1., .45, clamp(-vUv.y / max(below, .001), 0., 1.)); // legs that were not filmed
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * p.a, p.a);
}`;
/** A second, invisible drawing writes how far away the solid part is, for the soft focus and for whatever clear things are drawn later. */
const DEPTH = `#define TAPS 1
${PICK} void main() { if (both().a < .5) discard; gl_FragColor = vec4(1.); }`;

export type FilmUniforms = Record<'a' | 'b' | 'still' | 'rows' | 'fade' | 'choke' | 'key' | 'edge' | 'grade' | 'tint' | 'expo' | 'show' | 'below' | 'legs' | 'legN' | 'soft', { value: unknown }>;
export function filmMaterials(l: FilmLight): { colour: THREE.ShaderMaterial; depth: THREE.ShaderMaterial; uniforms: FilmUniforms } {
  const uniforms: FilmUniforms = {
    a: { value: null }, b: { value: null }, still: { value: new THREE.Vector2() }, rows: { value: new THREE.Vector2() }, fade: { value: 0 }, choke: { value: new THREE.Vector2(...l.choke) },
    key: { value: new THREE.Vector3(...l.key) }, edge: { value: new THREE.Vector2(l.unmix, l.green) }, grade: { value: new THREE.Vector2(l.black, l.saturation) }, tint: { value: new THREE.Vector3(...l.tint).multiplyScalar(l.exposure) }, expo: { value: 1 }, show: { value: 1 } /* how much of the whole film is there */, below: { value: 0 }, legs: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) }, legN: { value: 0 }, soft: { value: 0.52 } /* screen pixels between two samples */,
  };
  const colour = new THREE.ShaderMaterial({ name: 'film', vertexShader: VS, fragmentShader: COLOUR, uniforms, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide });
  const depth = new THREE.ShaderMaterial({ name: 'film-depth', vertexShader: VS, fragmentShader: DEPTH, uniforms, transparent: true, colorWrite: false, depthWrite: true, toneMapped: false, side: THREE.DoubleSide });
  return { colour, depth, uniforms };
}
