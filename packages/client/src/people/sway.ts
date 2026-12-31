/**
 * Hair that gives: what hangs on a head stays behind when it turns and swings past when it stops. Two damped springs (some locks answer sooner than others) follow the head once per picture;
 * the shader then moves every point by how free it is (tools/people-fix/strands.py: 0 on the scalp, 1 at the tips). All of it in the shape the head was measured in, metres and radians.
 */
import * as THREE from 'three';
import { clamp } from './motion.ts';

/** One number on a damped spring, told how much faster its anchor goes than before. Exact for any dt: the same swing at 30, 60 or 120 pictures a second, and it cannot blow up. */
export class Lag {
  x = 0; v = 0;
  constructor(readonly omega: number, readonly zeta: number) {}
  step(kick: number, rest: number, dt: number): number {
    const a = this.zeta * this.omega, w = this.omega * Math.sqrt(1 - this.zeta ** 2), e = Math.exp(-a * dt), c = Math.cos(w * dt), s = Math.sin(w * dt) / w, d = this.x - rest, v = this.v - kick;
    this.x = rest + e * (d * (c + a * s) + v * s); this.v = e * (v * (c - a * s) - this.omega ** 2 * d * s); return this.x;
  }
  snap(): void { this.x = this.v = 0; }
}

/** give: how far the freest tips go along, 1 as far as the spring says. pace: how fast they swing, radians a second. fall: how far they hang over when the head tilts by a right angle, metres. */
export interface HairGive { give: number; pace: number; fall: number }
/** Farthest a lock is left behind: radians, and metres. */
const TURN = 0.34, SHIFT = 0.03;
const soft = (x: number, most: number) => x / Math.sqrt(1 + (x / most) ** 2);

export class HairSway {
  readonly uniforms = { hTurnA: { value: new THREE.Vector3() }, hTurnB: { value: new THREE.Vector3() }, hGoA: { value: new THREE.Vector3() }, hGoB: { value: new THREE.Vector3() }, hPivot: { value: new THREE.Vector3() }, hGive: { value: 0 } };
  private readonly axes: Lag[]; private readonly q0 = new THREE.Quaternion(); private readonly p0 = new THREE.Vector3(); private readonly was = [0, 0, 0, 0, 0, 0]; private started = false; private time = 0;
  private readonly dq = new THREE.Quaternion(); private readonly d = new THREE.Vector3(); private readonly up = new THREE.Vector3();
  /** pivot: the head's joint in the resting shape, file space (he faces +z). */
  constructor(private readonly how: HairGive, pivot: THREE.Vector3) {
    this.uniforms.hPivot.value.copy(pivot); this.uniforms.hGive.value = how.give;
    this.axes = [0, 1].flatMap((k) => Array.from({ length: 6 }, () => new Lag(how.pace * (k ? 0.8 : 1.2), k ? 0.36 : 0.44)));
  }
  /** q, p: how the head is turned away from its resting pose and where its joint is, in the person's own space (he faces -z). still: nothing moves. Answers how far the freest tips are from where they were at rest, metres. */
  step(q: THREE.Quaternion, p: THREE.Vector3, dt: number, still = false): number {
    this.time += dt; const { dq, d, up, was, axes, uniforms: u } = this; dq.copy(this.q0).invert().multiply(q); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w); const far = 2 * Math.acos(clamp(dq.w)); d.copy(p).sub(this.p0).applyQuaternion(this.dq.copy(q).invert());
    const jump = !this.started || far > 0.9 || d.lengthSq() > 0.04; dq.copy(this.q0).invert().multiply(q); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w); this.q0.copy(q); this.p0.copy(p); this.started = true;
    if (still || jump) { for (const a of axes) a.snap(); was.fill(0); for (const v of [u.hTurnA, u.hTurnB, u.hGoA, u.hGoB]) v.value.set(0, 0, 0); return 0; }
    if (dt < 1e-5) return this.reach();
    const k = far > 1e-6 ? far / Math.sin(far / 2) : 2, now = [(-dq.x * k) / dt, (dq.y * k) / dt, (-dq.z * k) / dt, -d.x / dt, d.y / dt, -d.z / dt]; // his -z is the file's +z
    up.set(0, -1, 0).applyQuaternion(this.dq.copy(q).invert()); const air = 0.012, t = this.time, rest = [air * Math.sin(t * 0.9), air * Math.sin(t * 0.63 + 1), air * Math.sin(t * 1.17 + 2), -up.x * this.how.fall, 0, -up.z * this.how.fall];
    for (let i = 0; i < 12; i++) { const c = i % 6; axes[i]!.step(now[c]! - was[c]!, rest[c]!, dt); } for (let c = 0; c < 6; c++) was[c] = now[c]!;
    [u.hTurnA, u.hGoA, u.hTurnB, u.hGoB].forEach((v, n) => { const o = n * 3, m = n % 2 ? SHIFT : TURN, a = axes[o]!.x, b = axes[o + 1]!.x, c = axes[o + 2]!.x, l = Math.hypot(a, b, c), s = l > 1e-9 ? soft(l, m) / l : 1; v.value.set(a * s, b * s, c * s); });
    return this.reach();
  }
  private reach(): number { const u = this.uniforms; return this.how.give * Math.max(u.hTurnA.value.length() * 0.15 + u.hGoA.value.length(), u.hTurnB.value.length() * 0.15 + u.hGoB.value.length()); }
}

/** Freedom is kept as 0..31 in a byte that counts to 127. */
export const FREE = 127 / 31;
export const SWAY_HEAD = 'attribute vec4 _lock;\nuniform vec3 hTurnA, hTurnB, hGoA, hGoB, hPivot;\nuniform float hGive;\n';
/** Moves the resting point. Neighbors answer a little sooner or later; toward the head and the neck a lock gives only a little, since they are in its way. */
export const SWAY_MOVE = /* glsl */ `if ( _lock.w > 0.0 && hGive > 0.0 ) { float hk = 0.5 + 0.5 * sin( dot( position, vec3( 83.0, 47.0, 71.0 ) ) ); vec3 hp = position - hPivot, hd = cross( mix( hTurnA, hTurnB, hk ), hp ) + mix( hGoA, hGoB, hk ), ho = normalize( vec3( hp.x, 0.0001, hp.z ) ); hd -= ho * min( 0.0, dot( hd, ho ) ) * 0.85; transformed += hd * _lock.w * ${FREE.toFixed(4)} * hGive; }`;
/** What the lamp sees of it: the shadow swings along. */
export function swayDepth(sway: HairSway): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, sway.uniforms); s.vertexShader = SWAY_HEAD + s.vertexShader.replace('#include <skinning_vertex>', `${SWAY_MOVE}\n#include <skinning_vertex>`); }; m.customProgramCacheKey = () => 'hair-shadow'; return m;
}
