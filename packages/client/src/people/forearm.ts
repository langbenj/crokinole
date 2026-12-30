/**
 * Bare forearms with something inside them. The model's own are a plain tube of a dozen rings; here they get more skin to work with and then
 * the shape of a man's arm: the long muscle on the thumb's side, the belly of the flexors, tendons before the wrist, the knob of the ulna.
 * Hair, veins and tan are drawn by the skin's shader from the `_arm` attribute: across (thumb's side, back), along from the elbow, and how much of all this applies.
 */
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import type { Coarse } from './levels.ts';
import type { Rig } from './rig.ts';

const ease = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Along the arm, 0 elbow .. 1 wrist: centre (thumb's side, back) and half widths of the plain shape, millimetres. */
const RINGS = [[-0.3, 4, -11, 38, 33], [0, 4, -11, 40, 34.5], [0.2, 4, -11, 42.5, 36], [0.38, 3, -10, 41, 34], [0.55, 2, -8.5, 37, 30], [0.72, 0.5, -6.5, 34, 26.4], [0.88, 0, -4.5, 33.4, 24], [1.05, 0, -3.5, 34, 23]] as const;
const turnBetween = (a: number, b: number) => { const d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); }, bump = (x: number, w: number) => Math.exp(-((x / w) ** 2));
function shape(t: number): number[] { let i = 0; while (i < RINGS.length - 2 && t > RINGS[i + 1]![0]) i++; const a = RINGS[i]!, b = RINGS[i + 1]!, k = ease(t, a[0], b[0]) * 0.5 + 0.5 * Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))); return [1, 2, 3, 4].map((n) => (a[n]! + (b[n]! - a[n]!) * k) / 1000); }
/** What stands out from it at angle f (0 thumb's side, 90 deg the back of the arm), millimetres. */
function relief(t: number, f: number): number {
  const deg = Math.PI / 180, at = (d: number, w: number) => bump(turnBetween(f, d * deg), w * deg);
  let h = 5.5 * at(24, 34) * bump(t - 0.16, 0.30) + 4.2 * at(-122, 42) * bump(t - 0.24, 0.27) + 2.6 * at(128, 34) * bump(t - 0.25, 0.26); // muscles
  h -= 2.6 * at(74, 16) * bump(t - 0.28, 0.30) + 2.2 * at(-48, 20) * bump(t - 0.34, 0.30) + 1.6 * at(170, 14) * bump(t - 0.45, 0.35);   // the furrows between
  h += (2.1 * at(-79, 7) + 1.7 * at(-101, 7) + 1.2 * at(-140, 9) - 1.0 * at(-90, 5)) * ease(t, 0.56, 0.78) * (1 - ease(t, 0.96, 1.04)); // tendons on the palm side
  h += (1.2 * at(66, 9) + 1.0 * at(98, 8)) * ease(t, 0.66, 0.84) * (1 - ease(t, 0.97, 1.05));
  return h + 3.2 * at(140, 30) * bump(t - 0.89, 0.065) + 1.6 * at(8, 30) * bump(t - 0.92, 0.07); // ulna and radius at the wrist
}

export interface Frame { E: THREE.Vector3; along: THREE.Vector3; rd: THREE.Vector3; bk: THREE.Vector3; L: number; side: number }
export function frame(rig: Rig, arm: Arm): Frame {
  const E = rig.bind(arm.n('lowerarm')).clone(), along = rig.bind(arm.n('hand')).clone().sub(E), L = along.length(); along.normalize();
  const across = (v: THREE.Vector3) => v.clone().addScaledVector(along, -v.dot(along)).normalize(), rd = across(arm.radial), bk = across(arm.back); bk.addScaledVector(rd, -bk.dot(rd)).normalize(); return { E, along, rd, bk, L, side: Math.sign(E.x) };
}
/** Moves p (relative to nothing, root space) to where the shaped arm has its skin. Returns how much it is part of the forearm. */
/** A thinner arm than a grown man's, and how much its muscles show. */
export interface Build { /** at the elbow and at the wrist */ size: number | [number, number]; muscle: number }
const girth = (t: number, B: Build) => (typeof B.size === 'number' ? B.size : B.size[0] + (B.size[1] - B.size[0]) * ease(t, 0.05, 0.95));
/** Centre and half widths of the arm at t, metres. */
export const thickness = (t: number, B: Build) => shape(Math.min(1.05, Math.max(-0.3, t))).map((n) => n * girth(t, B)) as [number, number, number, number];
function carve(p: THREE.Vector3, F: Frame, out: number[], B: Build): number {
  if (p.x * F.side < 0) return 0; const q = p.clone().sub(F.E), s = q.dot(F.along), t = s / F.L; if (t < -0.34 || t > 1.1) return 0;
  const x = q.dot(F.rd), y = q.dot(F.bk); if (Math.hypot(x, y) > 0.075) return 0;
  const [cx, cy, a, b] = shape(t).map((n) => n * girth(t, B)) as [number, number, number, number], f = Math.atan2((y - cy) / b, (x - cx) / a), r = (relief(t, f) * B.muscle) / 1000, k = ease(t, -0.32, -0.05) * (1 - ease(t, 0.9, 1.02)), cs = Math.cos(f), sn = Math.sin(f), n = Math.hypot(cs / a, sn / b);
  const X = cx + cs * a + (cs / a / n) * r, Y = cy + sn * b + (sn / b / n) * r; p.addScaledVector(F.rd, (X - x) * k).addScaledVector(F.bk, (Y - y) * k);
  out[0] = x + (X - x) * k; out[1] = y + (Y - y) * k; out[2] = s; out[3] = ease(t, -0.32, -0.1) * (1 - ease(t, 0.96, 1.08)); return Math.max(k, 1e-3);
}

/** How far an arm divided once or twice lies from the finest one, metres (test/people/levels.test.ts). */
const STEP = [0, 0.0006, 0.0002];
/** levels: how often the skin of the forearm is divided. 0 only moves what is there. */
export function sculptForearms(mesh: THREE.SkinnedMesh, rig: Rig, arms: Arm[], levels: number, build: Build = { size: 1, muscle: 1 }): void {
  rig.root.updateMatrixWorld(true); const to = new THREE.Matrix4().copy(rig.root.matrixWorld).invert().multiply(mesh.matrixWorld), back = to.clone().invert(), frames = arms.map((a) => frame(rig, a)), v = new THREE.Vector3(), g0 = mesh.geometry;
  type A = { name: string; size: number; data: number[]; norm: boolean; ctor: string }; const atts: A[] = Object.entries(g0.attributes).filter(([n]) => n !== '_arm').map(([name, a]) => { const data = new Array<number>(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) data[i * a.itemSize + c] = a.getComponent(i, c); return { name, size: a.itemSize, data, norm: false, ctor: '' }; });
  const get = (n: string) => atts.find((a) => a.name === n)!, P = get('position'), J = get('skinIndex'), W = get('skinWeight'), N = get('normal'); let idx = g0.index ? Array.from(g0.index.array) : Array.from({ length: g0.attributes.position!.count }, (_, i) => i), count = P.data.length / 3;
  const span = (i: number) => { v.fromArray(P.data, i * 3).applyMatrix4(to); for (const F of frames) { if (v.x * F.side < 0) continue; v.sub(F.E); const t = v.dot(F.along) / F.L; const off = v.addScaledVector(F.along, -v.dot(F.along)).length(); return off < 0.075 ? t : 9; } return 9; };
  const steps: number[][] = [];
  for (let l = 0; l < levels; l++) {
    if (l) steps.push(idx); const near = Array.from({ length: count }, (_, i) => { const t = span(i); return t > -0.34 && t < 1.03; }), mids = new Map<number, number>();
    const mid = (a: number, b: number): number => { // -1: this edge stays whole
      if (!near[a] || !near[b]) return -1; const key = a < b ? a * 1e6 + b : b * 1e6 + a, old = mids.get(key); if (old !== undefined) return old; const m = count++; mids.set(key, m);
      for (const at of atts) { if (at === J || at === W) continue; for (let c = 0; c < at.size; c++) at.data.push((at.data[a * at.size + c]! + at.data[b * at.size + c]!) / 2); }
      const w = new Map<number, number>(); for (const i of [a, b]) for (let c = 0; c < 4; c++) { const x = W.data[i * 4 + c]! / 2; if (x > 0) w.set(J.data[i * 4 + c]!, (w.get(J.data[i * 4 + c]!) ?? 0) + x); } const top = [...w].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((n, p) => n + p[1], 0) || 1; for (let c = 0; c < 4; c++) { J.data.push(top[c]?.[0] ?? 0); W.data.push((top[c]?.[1] ?? 0) / sum); } return m;
    };
    const next: number[] = [];
    for (let i = 0; i < idx.length; i += 3) {
      const t = [idx[i]!, idx[i + 1]!, idx[i + 2]!], m = [mid(t[0]!, t[1]!), mid(t[1]!, t[2]!), mid(t[2]!, t[0]!)], n = m.filter((x) => x >= 0).length;
      if (!n) next.push(...t); else if (n === 3) next.push(t[0]!, m[0]!, m[2]!, m[0]!, t[1]!, m[1]!, m[2]!, m[1]!, t[2]!, m[0]!, m[1]!, m[2]!);
      else { const k = m.findIndex((x) => x >= 0), a = t[k]!, b = t[(k + 1) % 3]!, c = t[(k + 2) % 3]!; next.push(a, m[k]!, c, m[k]!, b, c); } // an edge has both ends near, so with one missing there is exactly one
    }
    idx = next;
  }
  const arm = new Float32Array(count * 4), moved = new Uint8Array(count), o = [0, 0, 0, 0];
  for (let i = 0; i < count; i++) { v.fromArray(P.data, i * 3).applyMatrix4(to); for (const F of frames) { o.fill(0); if (carve(v, F, o, build)) { moved[i] = 1; arm.set(o, i * 4); v.applyMatrix4(back).toArray(P.data, i * 3); break; } } }
  const g = new THREE.BufferGeometry(); for (const a of atts) g.setAttribute(a.name, a === J ? new THREE.Uint16BufferAttribute(a.data, 4) : new THREE.Float32BufferAttribute(a.data, a.size)); g.setAttribute('_arm', new THREE.BufferAttribute(arm, 4)); g.setIndex(idx);
  // new normals where the shape is new; vertices that share a place (along the texture's seam) share one
  const sum = new Map<string, THREE.Vector3>(), key = (i: number) => `${Math.round(P.data[i * 3]! * 2e4)},${Math.round(P.data[i * 3 + 1]! * 2e4)},${Math.round(P.data[i * 3 + 2]! * 2e4)}`, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) { if (!moved[idx[i]!] && !moved[idx[i + 1]!] && !moved[idx[i + 2]!]) continue; a.fromArray(P.data, idx[i]! * 3); b.fromArray(P.data, idx[i + 1]! * 3).sub(a); c.fromArray(P.data, idx[i + 2]! * 3).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const q = key(idx[i + k]!), s = sum.get(q); if (s) s.add(b); else sum.set(q, b.clone()); } }
  const nn = g.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < count; i++) { if (!moved[i]) continue; const s = sum.get(key(i)); if (!s || !s.lengthSq()) continue; a.copy(s).normalize(); b.fromArray(N.data, i * 3).normalize(); const w = Math.min(1, arm[i * 4 + 3]! * 1.0); a.lerp(b, 1 - w).normalize(); nn.setXYZ(i, a.x, a.y, a.z); }
  g0.dispose(); mesh.geometry = g;
  // every step on the way is a coarser level of the same arm: its points are all still there, moved along
  if (levels) mesh.userData['coarse'] = [...((mesh.userData['coarse'] as Coarse[] | undefined) ?? []).filter((c) => c.shadow), ...steps.map((index, i): Coarse => ({ index, err: STEP[i + 1]! }))];
}

/**
 * Where the arm goes into the sleeve. It has to go in a good way before it ends, or one sees the cut from above and from behind; but a sharply bent elbow pushes skin that is far in out through the cloth.
 * So it goes in DEEP, getting thinner and darker, and all behind that is taken away. The hem of a rolled sleeve is not one height: it is followed all the way round.
 */
const DEEP = 0.07, SECTORS = 24;
export function trimForearms(mesh: THREE.SkinnedMesh, cloth: THREE.SkinnedMesh, rig: Rig, arms: Arm[], build: Build = { size: 1, muscle: 1 }): void {
  const inv = new THREE.Matrix4().copy(rig.root.matrixWorld).invert(), v = new THREE.Vector3(), toS = inv.clone().multiply(mesh.matrixWorld), fromS = toS.clone().invert(), toC = inv.clone().multiply(cloth.matrixWorld), Pc = cloth.geometry.attributes.position!, Ps = mesh.geometry.attributes.position!;
  const hidden = new Uint8Array(Ps.count), inside = new Float32Array(Ps.count);
  for (const arm of arms) {
    const F = frame(rig, arm), of = () => { v.sub(F.E); const s = v.dot(F.along), [cx, cy] = thickness(s / F.L, build); return [s, v.dot(F.rd) - cx, v.dot(F.bk) - cy, cx, cy] as const; }, hem = hemOf(F, Pc, toC, build); if (!hem) continue;
    for (let i = 0; i < Ps.count; i++) {
      v.fromBufferAttribute(Ps, i).applyMatrix4(toS); if (v.x * F.side < 0) continue; const [s, x, y, cx, cy] = of(), d = hem(Math.atan2(y, x)) - s; if (d <= -0.004 || s < -0.3) { if (s < -0.3) hidden[i] = 1; continue; }
      if (d > DEEP) hidden[i] = 1; inside[i] = ease(d, -0.004, 0.034); const thin = 1 - 0.34 * ease(d, 0.014, DEEP); if (thin >= 1 || Math.hypot(x, y) > 0.085) continue;
      v.copy(F.E).addScaledVector(F.along, s).addScaledVector(F.rd, cx + x * thin).addScaledVector(F.bk, cy + y * thin).applyMatrix4(fromS); Ps.setXYZ(i, v.x, v.y, v.z);
    }
  }
  Ps.needsUpdate = true; mesh.geometry.setAttribute('_inside', new THREE.BufferAttribute(inside, 1));
  const out = (ix: ArrayLike<number>) => { const keep: number[] = []; for (let i = 0; i < ix.length; i += 3) { const a = ix[i]!, b = ix[i + 1]!, c = ix[i + 2]!; if (!(hidden[a] && hidden[b] && hidden[c])) keep.push(a, b, c); } return keep; };
  mesh.geometry.setIndex(out(mesh.geometry.index!.array)); for (const c of (mesh.userData['coarse'] as Coarse[] | undefined) ?? []) c.index = out(c.index);
}
/** How far down the arm the sleeve reaches at each angle round it, metres from the elbow. */
export function hemOf(F: Frame, P: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, to: THREE.Matrix4, build: Build): ((f: number) => number) | null {
  const v = new THREE.Vector3(), most = new Float32Array(SECTORS).fill(-9); let n = 0;
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(to); if (v.x * F.side < 0) continue; v.sub(F.E); const s = v.dot(F.along); if (s < -0.12) continue; const [cx, cy] = thickness(s / F.L, build), x = v.dot(F.rd) - cx, y = v.dot(F.bk) - cy; if (Math.hypot(x, y) > 0.085) continue; n++; const k = Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 1) * SECTORS) % SECTORS; most[k] = Math.max(most[k]!, s); }
  if (n < 40) return null; const all = [...most].filter((x) => x > -1).sort((a, b) => a - b), mid = all[all.length >> 1]!; for (let k = 0; k < SECTORS; k++) most[k] = most[k]! < -1 ? mid : Math.max(mid - 0.045, Math.min(mid + 0.03, most[k]!)); // one stray thread is no hem
  const soft = most.map((_, k) => Math.min(most[k]!, (most[(k + 1) % SECTORS]! + most[(k + SECTORS - 1) % SECTORS]!) / 2)); return (f) => { const a = (f / (2 * Math.PI) + 1) * SECTORS - 0.5, i = Math.floor(a), u = a - i; return soft[((i % SECTORS) + SECTORS) % SECTORS]! * (1 - u) + soft[(((i + 1) % SECTORS) + SECTORS) % SECTORS]! * u; };
}

/** Fragment code: what makes it skin and not wax. Needs `varying vec4 vArm`. */
export const ARM_HEAD = /* glsl */ `
varying vec4 vArm; uniform vec2 uArm; // how much hair, how much of the veins
float armH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float armN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( armH( i ), armH( i + vec2( 1., 0. ) ), f.x ), mix( armH( i + vec2( 0., 1. ) ), armH( i + vec2( 1., 1. ) ), f.x ), f.y ); }
float armLine( float f, float at, float w ) { float d = f - at; d = atan( sin( d ), cos( d ) ); return exp( - d * d / ( w * w ) ); }
// height of the veins, metres
float armVeins( float f, float s ) {
  float a = armLine( f, 0.95 + 0.22 * sin( s * 34.0 ) + 0.10 * sin( s * 71.0 + 1.0 ), 0.052 ) * smoothstep( 0.02, 0.09, s );
  a = max( a, armLine( f, 1.85 - 0.30 * sin( s * 24.0 + 0.7 ), 0.045 ) * smoothstep( 0.09, 0.15, s ) );
  a = max( a, armLine( f, 1.0 + ( s - 0.12 ) * 11.0, 0.045 ) * smoothstep( 0.115, 0.13, s ) * ( 1.0 - smoothstep( 0.19, 0.205, s ) ) * 0.8 );
  a = max( a, armLine( f, - 1.05 + 0.18 * sin( s * 29.0 + 2.0 ), 0.050 ) * 0.9 );
  return uArm.y * max( a, armLine( f, - 2.0 - 0.22 * sin( s * 21.0 ), 0.045 ) * 0.7 );
}
// hairs lie along the arm and lean to the little finger's side; x: cover, one layer
float armHair( vec2 p, float seed ) {
  vec2 c = vec2( 0.0021, 0.0085 ), q = p / c; q.x += 0.5 * mod( floor( q.y ), 2.0 ); vec2 id = floor( q ); float h = 0.0;
  for ( int i = - 1; i <= 1; i ++ ) { vec2 n = id + vec2( float( i ), 0.0 ); float r = armH( n + seed ), r2 = armH( n.yx * 1.7 + seed ); vec2 d = ( q - n - vec2( 0.5 ) ) * c;
    d.x -= ( r - 0.5 ) * 0.0018 + d.y * ( 0.25 + 0.55 * ( r2 - 0.5 ) ) + d.y * d.y * 38.0 * ( r - 0.4 ); float len = 0.0022 + 0.0019 * r2, w = 0.00011, px = max( fwidth( p.x ), 1e-6 );
    h = max( h, clamp( ( w + px * 0.5 - abs( d.x ) ) / px, 0.0, 1.0 ) * min( 1.0, w * 2.0 / px + 0.12 ) * smoothstep( len, len * 0.55, abs( d.y ) ) * step( 0.18, r ) ); }
  return h;
}`;
export const ARM_COLOR = /* glsl */ `
if ( vArm.w > 0.01 ) {
  float f = atan( vArm.y + 0.008, vArm.x ), s = vArm.z, u = f * 0.036, w = vArm.w; vec2 m = vec2( u, s );
  float out_ = smoothstep( - 0.55, 0.65, sin( f ) + 0.25 * cos( f ) ); // the side the sun gets
  float blot = armN( m * 90.0 ) * 0.6 + armN( m * 260.0 ) * 0.4;
  vec3 c = diffuseColor.rgb; c *= mix( vec3( 1.06, 1.05, 1.05 ), vec3( 0.93, 0.87, 0.83 ), out_ ); c *= 1.0 + ( blot - 0.5 ) * vec3( 0.12, 0.24, 0.26 );
  c = mix( c, c * vec3( 0.80, 0.90, 1.0 ), armVeins( f, s ) * mix( 0.55, 0.30, out_ ) );
  float spot = smoothstep( 0.80, 0.92, armN( m * 340.0 + 7.0 ) ) * out_; c *= 1.0 - spot * vec3( 0.16, 0.26, 0.32 ) * mix( 0.3, 1.0, uArm.x );
  float dense = mix( 0.10, 1.0, out_ ) * ( 0.55 + 0.6 * armN( m * 60.0 + 3.0 ) ) * ( 1.0 - 0.6 * smoothstep( 0.20, 0.26, s ) );
  float hair = max( armHair( m, 0.0 ), armHair( m + vec2( 0.0011, 0.0037 ), 19.0 ) * 0.85 ) * dense * uArm.x;
  c = mix( c, vec3( 0.105, 0.058, 0.030 ), clamp( hair, 0.0, 1.0 ) * 0.8 );
  diffuseColor.rgb = mix( diffuseColor.rgb * vec3( 0.965, 0.93, 0.91 ), c, w );
} else diffuseColor.rgb *= vec3( 0.965, 0.93, 0.91 );`;
export const ARM_NORMAL = /* glsl */ `
if ( vArm.w > 0.01 ) {
  float f = atan( vArm.y + 0.008, vArm.x ), s = vArm.z; float h = armVeins( f, s ) * 0.00085 + ( armN( vec2( f * 0.036, s ) * 900.0 ) - 0.5 ) * 0.00006; h *= vArm.w;
  vec3 X = dFdx( - vViewPosition ), Y = dFdy( - vViewPosition ), R1 = cross( Y, normal ), R2 = cross( normal, X ); float det = dot( X, R1 ) * faceDirection;
  vec3 grad = sign( det ) * ( dFdx( h ) * R1 + dFdy( h ) * R2 ); normal = normalize( abs( det ) * normal - grad );
}`;
