/** Thrown water: every drop knows where and when it left, the card works out the rest. */
import * as THREE from 'three';
import type { Kit } from './kit.ts';
import { seeded } from './bar.street.world.ts';

export class Drops {
  readonly points: THREE.Points; private next = 0; private until = -1; private readonly from: THREE.BufferAttribute; private readonly go: THREE.BufferAttribute; private readonly time = { value: 0 }; private readonly rnd = seeded(5);
  constructor(kit: Kit, private readonly n: number, size: number, color: THREE.Color, floor: number) {
    const g = kit.keep(new THREE.BufferGeometry()); this.from = new THREE.BufferAttribute(new Float32Array(n * 4).fill(-99), 4); this.go = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('p0', this.from); g.setAttribute('v0', this.go);
    this.points = new THREE.Points(g, kit.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: this.time, size: { value: size }, color: { value: color }, floorY: { value: floor } },
      vertexShader: 'attribute vec4 p0; attribute vec3 v0; uniform float t, size, floorY; varying float a; void main(){ float d = t - p0.w; vec3 p = p0.xyz + v0 * (1. - exp(-1.2 * d)) / 1.2 - vec3(0., 4.6 * d * d, 0.); a = d > 0. && d < 1.6 && p.y > floorY ? 1. - d * .5 : 0.; vec4 m = viewMatrix * vec4(p, 1.); gl_Position = a > 0. ? projectionMatrix * m : vec4(2., 2., 2., 1.); gl_PointSize = max(1.2, size * projectionMatrix[1][1] * 400. / -m.z); }',
      fragmentShader: 'uniform vec3 color; varying float a; void main(){ vec2 q = gl_PointCoord - .5; float r = dot(q, q) * 4.; if (r > 1.) discard; gl_FragColor = vec4(color * (.6 + .8 * (1. - r)), a * .7 * (1. - r * .6)); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })));
    this.points.frustumCulled = false; this.points.renderOrder = 6; this.points.visible = false;
  }
  throw(at: THREE.Vector3, dir: [number, number, number], spread: number, count: number, jitter = 0.1): void {
    const r = () => this.rnd() * 2 - 1; for (let i = 0; i < count; i++) { const k = this.next++ % this.n, s = 0.5 + 0.7 * this.rnd(); this.from.setXYZW(k, at.x + r() * jitter, at.y + r() * jitter, at.z + r() * jitter, this.time.value + this.rnd() * 0.05); this.go.setXYZ(k, dir[0] * s + r() * spread, dir[1] * s + r() * spread, dir[2] * s + r() * spread); }
    this.from.needsUpdate = this.go.needsUpdate = true; this.until = this.time.value + 1.8; this.points.visible = true;
  }
  tick(t: number): void { this.time.value = t; if (this.points.visible && t > this.until) this.points.visible = false; }
}
/** Fires each mark once as a timeline passes it. */
export class Marks { private last = -1; at(t: number, when: number): boolean { return this.last < when && t >= when; } step(t: number): void { this.last = t; } start(t: number): void { if (t < this.last || t === 0) this.last = -1; } }
