/** Wet window at night: the street behind it, out of focus, seen through drops that sit, merge and run. */
import * as THREE from 'three';
import { HEAD_REST } from '@crok/shared';
import { PANO, type Kit } from './kit.ts';

export interface RainWindow { mesh: THREE.Mesh; tick(t: number): void }

/** corners: lower-left and upper-right as the viewer sees them; the pane is upright in the x/y plane at `z`. */
export async function rainWindow(kit: Kit, o: { x0: number; x1: number; y0: number; y1: number; z: number; image: string; offset?: number; gain?: number; glare?: string; glow?: { value: THREE.Color } }): Promise<RainWindow> {
  const map = await kit.texture(o.image, { flipY: true });
  const near = o.z < 0, r = Math.PI / 180, glare = o.glare ? await kit.texture(o.glare) : null;
  map.wrapS = THREE.MirroredRepeatWrapping;
  const w = Math.abs(o.x1 - o.x0), h = o.y1 - o.y0;
  const mat = kit.keep(new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, t: { value: 0 }, size: { value: new THREE.Vector2(w, h) }, gain: { value: o.gain ?? 0.55 }, off: { value: o.offset ?? 0 },
      glare: { value: glare }, glow: o.glow ?? { value: new THREE.Color(glare ? 1 : 0, glare ? 1 : 0, glare ? 1 : 0) }, eye: { value: new THREE.Vector3(0, HEAD_REST.y, near ? HEAD_REST.z : -HEAD_REST.z) }, side: { value: near ? 1 : -1 },
      range: { value: new THREE.Vector4(PANO.lon[0] * r, PANO.lon[1] * r, PANO.lat[0] * r, PANO.lat[1] * r) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform sampler2D map; uniform float t, gain, off; uniform vec2 size;
uniform sampler2D glare; uniform float side; uniform vec3 eye, glow; uniform vec4 range;
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p){ return vec2(h1(p), h1(p + 41.7)); }
// a layer of drops: returns lens offset (xy) and coverage (z)
vec3 still(vec2 p, float cell, float amt){ vec2 g = floor(p / cell), f = fract(p / cell) - .5; vec2 r = h2(g); float on = step(1. - amt, h1(g + 7.3));
  vec2 d = f - (r - .5) * .55; d.x *= 1.15; float rad = mix(.12, .34, r.x * r.y); float k = smoothstep(rad, rad * .55, length(d)); 
  float life = fract(h1(g + 3.1) + t * .012 * (.4 + r.x)); k *= smoothstep(0., .1, life) * smoothstep(1., .93, life); return vec3(d / rad, 1.) * k * on; }
vec3 running(vec2 p, float cell){ float col = floor(p.x / cell); float r = h1(vec2(col, 5.)); float sp = .018 + .05 * r; float y = p.y + t * sp + sin(t * (.35 + r) + r * 40.) * .02;
  float H = .55 + .7 * h1(vec2(col, 9.)); float row = floor(y / H); float fy = fract(y / H) * H; float on = step(.5, h1(vec2(col, row)));
  float wob = sin(p.y * 32. + r * 60.) * .0022 + sin(p.y * 11. + r * 9.) * .003; float x = (fract(p.x / cell) - .5) * cell - (h1(vec2(row, col)) - .5) * cell * .5 - wob;
  vec2 d = vec2(x, fy - .012); d.y *= d.y > 0. ? .55 : 1.; float head = smoothstep(.0062, .0035, length(d));
  float trail = smoothstep(.0036, .0012, abs(x)) * step(0., d.y) * smoothstep(H * .75, 0., fy) * (.35 + .65 * step(.45, h1(vec2(floor(p.y / .006), col))));
  return (vec3(d / .006, 1.) * head + vec3(x / .0036, .15, .8) * trail * .45) * on; }
vec3 street(vec2 u, float b){ vec3 c = vec3(0.); float s = 0.; for (int i = 0; i < 12; i++) { float f = (float(i) + .5) / 12., a = float(i) * 2.39996; vec3 q = texture2D(map, u + vec2(cos(a) * .43, sin(a)) * sqrt(f) * b).rgb; q *= 1. + 5. * smoothstep(.55, 1., max(q.r, q.g)); c += q; s += 1.; } return c / s; }
void main(){
  vec2 p = vUv * size;
  vec3 a = still(p, .011, .55) * .8 + still(p + 3.7, .021, .42) + still(p + 9.1, .0065, .35) * .35 + running(p, .06) + running(p + 1.93, .083);
  a.z = min(a.z, 1.);
  // parallax: the street is far behind the glass
  vec3 dir = normalize(vW - cameraPosition); vec2 base = vec2(off + (vUv.x - .5) * .62 + dir.x / abs(dir.z) * .25, .50 + (vUv.y - .5) * .62 + dir.y / abs(dir.z) * .22);
  vec3 far = street(base, .016);
  vec3 lens = street(vec2(base.x, .52) - a.xy * vec2(.10, .30), .006);
  float mist = .35 + .4 * smoothstep(.5, 0., abs(vUv.y - .1)) ;
  vec3 c = mix(far * (1. - .25 * mist) + vec3(.012, .014, .020) * mist, lens * 1.05 + vec3(.01), a.z * .85);
  c *= 1. - .5 * a.z * smoothstep(.3, 1.1, length(a.xy)) ;
  // the neon hanging in the window lights the wet glass: brighter on the drops
  vec3 q = (vW - eye) * vec3(side, 1., side); vec2 an = vec2(atan(q.x, -q.z), atan(q.y, length(q.xz)));
  vec3 g = texture2D(glare, vec2((an.x - range.x) / (range.y - range.x), (range.w - an.y) / (range.w - range.z))).rgb;
  gl_FragColor = vec4(c * gain + g / max(1. - g, .05) * glow * (.8 + 1.6 * a.z), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  const mesh = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(w, h)), mat);
  mesh.name = 'rain-window';
  mesh.position.set((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, o.z);
  if (o.x1 < o.x0) mesh.rotation.y = Math.PI;
  return { mesh, tick(t) { (mat.uniforms['t'] as { value: number }).value = t; } };
}
