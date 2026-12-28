/**
 * The people who pass by outside: filmed. Each is one full stride on a sheet of pictures (tools/films/walk.py), walking on the spot.
 * Which picture shows follows from the way walked, so the shoes do not slide, and no video has to be decoded for them.
 */
import * as THREE from 'three';
import type { Kit } from './kit.ts';
import { PAVE, seeded, type Street } from './bar.street.world.ts';

interface Sheet { src: string; cols: number; rows: number; frames: number; /** metres of one round */ stride: number; size: [number, number]; foot: number; way: 1 | -1; speed: number; bright?: number }
const SHEETS: Sheet[] = [
  { src: 'black', cols: 7, rows: 5, frames: 30, stride: 1.549, size: [1.584, 2.069], foot: 0.014, way: 1, speed: 1.24, bright: 1.5 },
  { src: 'yellow', cols: 7, rows: 4, frames: 27, stride: 1.34, size: [1.141, 1.738], foot: 0.013, way: -1, speed: 1.19 },
  { src: 'red', cols: 7, rows: 5, frames: 29, stride: 1.377, size: [1.557, 2.019], foot: 0.014, way: 1, speed: 1.14 },
  { src: 'blue', cols: 6, rows: 5, frames: 27, stride: 1.477, size: [1.842, 2.034], foot: 0.017, way: 1, speed: 1.31, bright: 1.25 },
  { src: 'paper', cols: 6, rows: 4, frames: 22, stride: 1.576, size: [1.242, 1.786], foot: 0.018, way: -1, speed: 1.72, bright: 1.15 },
];
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** glow: light of a lamp or a car on him; rim: the shop windows behind draw a warm edge round a dark coat. */
const FS = `varying vec2 vUv; uniform sampler2D map; uniform vec4 cell; uniform vec2 px; uniform vec3 light; uniform float up;
vec4 at(vec2 u){ u = clamp(u, vec2(.004), vec2(.996)); return texture2D(map, cell.xy + u * cell.zw); }
void main(){ vec2 u = up < 0. ? vec2(vUv.x, 1. - vUv.y) : vUv; vec4 c = at(u); if (c.a < .06) discard;
  float e = 1. - min(min(at(u + vec2(px.x, 0.)).a, at(u - vec2(px.x, 0.)).a), at(u + vec2(0., px.y)).a);
  vec3 k = c.rgb * light + vec3(1., .72, .40) * .05 * e * c.a; gl_FragColor = up < 0. ? vec4(k * .5, c.a * .34 * smoothstep(.75, 0., u.y)) : vec4(k, smoothstep(.06, .6, c.a)); }`;

interface Walker { s: Sheet; root: THREE.Group; u: { cell: { value: THREE.Vector4 }; light: { value: THREE.Vector3 } }; way: 1 | -1; from: number; to: number; x: number; z: number; far: number; pace: number; on: boolean }

export class FilmPassers {
  private readonly all: Walker[]; private readonly rnd = seeded(90211); private wait = 0.5; private last = -1;
  private constructor(private readonly st: Street, all: Walker[]) { this.all = all; }

  static async make(kit: Kit, st: Street): Promise<FilmPassers> {
    const all = await Promise.all(SHEETS.map(async (s) => {
      const map = await kit.texture(`films/bar/walk-${s.src}.webp`, { flipY: true }), [w, h] = s.size; map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
      const u = { cell: { value: new THREE.Vector4(0, 0, 1 / s.cols, 1 / s.rows) }, light: { value: new THREE.Vector3(1, 1, 1) } }, root = new THREE.Group(), g = kit.keep(new THREE.PlaneGeometry(w, h).translate(0, h / 2 - s.foot, 0));
      for (const up of [1, -1]) { // himself, and his likeness in the wet pavement
        const m = new THREE.Mesh(g, kit.keep(new THREE.ShaderMaterial({ name: 'street-walker', uniforms: { ...u, map: { value: map }, px: { value: new THREE.Vector2(0.012, 0.007) }, up: { value: up } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: up > 0, side: THREE.DoubleSide, toneMapped: false, ...(up < 0 ? { depthTest: false } : {}) })));
        if (up < 0) { m.position.y = -h + 2 * s.foot; m.renderOrder = 6; } else m.renderOrder = 7; m.frustumCulled = false; root.add(m);
      }
      root.visible = false; st.scene.add(root); return { s, root, u, way: 1, from: 0, to: 0, x: 0, z: 0, far: 0, pace: 1, on: false } as Walker;
    }));
    return new FilmPassers(st, all);
  }

  private start(): void {
    const { rnd } = this, free = this.all.filter((w, i) => !w.on && i !== this.last); if (!free.length) return; const w = free[Math.floor(rnd() * free.length)]!; this.last = this.all.indexOf(w);
    w.far = rnd() < 0.35 ? 1 : 0; w.way = rnd() < 0.5 ? 1 : -1; w.z = w.far ? -15.7 - rnd() : -5.35 - rnd() * 0.6; const lo = w.far ? -7 : -3.6, hi = w.far ? 18 : 7.6; w.from = w.way > 0 ? lo : hi; w.to = w.way > 0 ? hi : lo; w.x = 0; w.pace = 0.93 + 0.14 * rnd(); w.on = true;
  }
  update(dt: number, calm: boolean): void {
    this.wait -= dt; if (this.wait <= 0) { if (this.all.filter((w) => w.on).length < (calm ? 1 : 2)) this.start(); this.wait = (calm ? 5 : 2) + this.rnd() * 6; }
    for (const w of this.all) {
      if (!w.on) continue; w.x += w.s.speed * w.pace * dt; const x = w.from + w.way * w.x; if (w.way > 0 ? x > w.to : x < w.to) { w.on = false; w.root.visible = false; continue; }
      const { s } = w, i = Math.floor((w.x / s.stride) * s.frames) % s.frames; w.u.cell.value.set((i % s.cols) / s.cols, 1 - (Math.floor(i / s.cols) + 1) / s.rows, 1 / s.cols, 1 / s.rows);
      w.root.visible = true; w.root.position.set(x, PAVE, w.z); w.root.scale.x = w.way * s.way; const lamp = Math.exp(-((x - (w.far ? 6.6 : -1.6)) ** 2) / 14), k = (s.bright ?? 1) * (0.34 + 0.42 * lamp + 0.5 * this.st.beam(x, w.z)) * (w.far ? 0.75 : 1), f = this.st.flash.value * 0.9;
      w.u.light.value.set(k * 1.12 + f, k * 0.95 + f, k * 0.82 + f * 1.2);
    }
  }
}
