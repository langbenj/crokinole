/**
 * The one shadow map: drawn again only when something in it has moved so far that it could be seen, always in the same picture as the thing that moved.
 * A disc or a dish counts from a thirtieth of a texel on; a body that only breathes may be a third of a texel (half a millimeter) behind before it is drawn again.
 * What it covers is cut to the table and the two chairs once for every lamp, so the same number of texels is finer.
 */
import * as THREE from 'three';

/** Texels a thing may have moved since its shadow was last drawn: stiff ones and ones with bones. */
export const STIFF = 0.03, LIMBS = 0.35;
/** On a machine that is far too slow: pictures between two shadows for what is played with, and for the rest. */
const WAIT = 2, WAIT_LONG = 6;
type Lamp = THREE.SpotLight | THREE.DirectionalLight;
interface Was { m: Float32Array; n: number }

/** How far a thing that reaches r metres from its middle has moved between two places, metres. */
export function moved(a: ArrayLike<number>, b: ArrayLike<number>, r: number, ai = 0, bi = 0): number {
  let turn = 0; for (let c = 0; c < 3; c++) { const o = c * 4; turn = Math.max(turn, Math.hypot(a[ai + o]! - b[bi + o]!, a[ai + o + 1]! - b[bi + o + 1]!, a[ai + o + 2]! - b[bi + o + 2]!)); }
  return Math.hypot(a[ai + 12]! - b[bi + 12]!, a[ai + 13]! - b[bi + 13]!, a[ai + 14]! - b[bi + 14]!) + turn * r;
}

/** Everything that can throw or catch a shadow anybody sees: the table with what stands on it, and on both sides a chair and whoever leans, reaches or sits there. Half widths and spans, metres. */
const SPACE: [x: number, y: [number, number], z: [number, number]][] = [[0.58, [-0.8, 0.16], [0, 0.58]], [0.62, [-0.1, 0.2], [0.2, 1.15]], [0.5, [0.2, 0.68], [0.3, 1.15]], [0.36, [-0.85, 0.2], [0.4, 1.2]]];
/** The part of a lamp's square (-1 to 1) in which any of that lies and gets light. inCone: does the lamp shine there. */
export function cover(toLamp: (p: THREE.Vector3) => boolean, N = 12): { x: [number, number]; y: [number, number] } {
  const x: [number, number] = [1, -1], y: [number, number] = [1, -1], p = new THREE.Vector3(), at = (a: number, b: number, i: number) => a + ((b - a) * i) / N;
  for (const [w, h, d] of SPACE) for (const side of [-1, 1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) { p.set(at(-w, w, i), at(h[0], h[1], j), side * at(d[0], d[1], k)); if (!toLamp(p)) continue; x[0] = Math.min(x[0], p.x); x[1] = Math.max(x[1], p.x); y[0] = Math.min(y[0], p.y); y[1] = Math.max(y[1], p.y); }
  const cut = ([a, b]: [number, number]): [number, number] => (a >= b ? [-1, 1] : [Math.max(-1, a - 0.02), Math.min(1, b + 0.02)]); return { x: cut(x), y: cut(y) };
}
/** Width and height of a map with as many texels as a square one of n, for a part this wide and high, and how much finer it is. */
export function share(n: number, w: number, h: number, most = 4096): { w: number; h: number; finer: number } {
  const k = Math.min(1 / Math.sqrt(w * h), most / (n * Math.max(w, h))), even = (v: number) => Math.max(8, Math.floor((n * k * v) / 8) * 8); return { w: even(w), h: even(h), finer: k };
}

/** Cuts the lamp's map to what is to be seen. The edge of the shadow stays as soft as the room wants it; the gap that keeps skin from shading itself shrinks with the texels. */
export function fitLamp(l: Lamp, most = 4096): void {
  if (l.userData['fit']) return; l.userData['fit'] = true; const s = l.shadow, cam = s.camera, spot = l instanceof THREE.SpotLight; l.updateWorldMatrix(true, false); l.target.updateWorldMatrix(true, false);
  cam.updateProjectionMatrix(); (s as unknown as { updateMatrices(l: Lamp): void }).updateMatrices(l); const M = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), O = new THREE.Vector3().setFromMatrixPosition(l.matrixWorld), axis = new THREE.Vector3().setFromMatrixPosition(l.target.matrixWorld).sub(O).normalize(), d = new THREE.Vector3(), least = spot ? Math.cos(l.angle) : -1;
  const c = cover((p) => { d.copy(p).sub(O); if (spot && (d.dot(axis) < (cam as THREE.PerspectiveCamera).near || d.normalize().dot(axis) < least)) return false; p.applyMatrix4(M); return Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1; }), w = (c.x[1] - c.x[0]) / 2, h = (c.y[1] - c.y[0]) / 2, to = share(s.mapSize.x, w, h, most);
  if (spot) { (cam as THREE.PerspectiveCamera).view = { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: (c.x[0] + 1) / 2, offsetY: (1 - c.y[1]) / 2, width: w, height: h }; (s as THREE.SpotLightShadow).aspect = to.h / to.w; } // the lamp's own opening stays square; this is the piece cut out of it
  else { const o = cam as THREE.OrthographicCamera, mx = (o.left + o.right) / 2, my = (o.top + o.bottom) / 2, hx = (o.right - o.left) / 2, hy = (o.top - o.bottom) / 2; o.left = mx + hx * c.x[0]; o.right = mx + hx * c.x[1]; o.bottom = my + hy * c.y[0]; o.top = my + hy * c.y[1]; }
  s.mapSize.set(to.w, to.h); s.radius *= to.finer; s.normalBias /= to.finer; s.bias /= to.finer; cam.updateProjectionMatrix(); s.needsUpdate = true;
}

export class Shade {
  /** Far too slow a machine: shadows come late rather than pictures. */ slow = false;
  /** Pictures and shadow maps drawn, for tests and measuring. */ readonly count = { seen: 0, drawn: 0 };
  private lamps: Lamp[] = []; private list: THREE.Mesh[] = []; private last: THREE.Object3D[] = []; private was = new WeakMap<THREE.Object3D, Was>(); private since = 99; private bones = new Set<THREE.Object3D>(); private readonly at = new THREE.Vector3();
  constructor(private readonly most = 4096) {}

  /** Before every picture, with every matrix of the scene up to date. Answers whether the shadows have to be drawn again. */
  look(scene: THREE.Object3D, force = false): boolean {
    this.lamps.length = 0; this.list.length = 0; this.walk(scene); for (const l of this.lamps) fitLamp(l, this.most);
    const now: THREE.Object3D[] = [...this.lamps, ...this.list]; let far = force || now.length !== this.last.length || now.some((o, i) => o !== this.last[i]) ? 9 : 0;
    this.count.seen++; this.since++; if (!this.lamps.length) { this.last = now; return false; }
    if (!far) far = this.motion(); if (far < 1 || (this.slow && !force && far < 9 && this.since < (far >= 2 ? WAIT : WAIT_LONG))) return false;
    this.last = now; this.since = 0; this.count.drawn++; this.keep(); return true;
  }
  private walk(o: THREE.Object3D): void {
    if (!o.visible) return; if (o.castShadow) { if ((o as THREE.Mesh).isMesh) this.list.push(o as THREE.Mesh); else if ((o as Lamp).isLight && (o as Lamp).shadow) this.lamps.push(o as Lamp); } for (const c of o.children) this.walk(c);
  }
  /** Texels to the metre where this is, seen from the lamp. */
  private fine(m: THREE.Matrix4): number {
    let k = 0; for (const l of this.lamps) { const c = l.shadow.camera, P = c.projectionMatrix.elements; k = Math.max(k, (P[0]! * l.shadow.mapSize.x) / 2 / (P[15] === 1 ? 1 : Math.max(0.15, -this.at.setFromMatrixPosition(m).applyMatrix4(c.matrixWorldInverse).z))); } return k;
  }
  /** Below 1: nobody could see it. 1: something with bones has moved enough, 2 and more: something that is played with, 9: another set of things. */
  private motion(): number {
    let most = 0; this.bones.clear();
    for (const l of this.lamps) { const w = this.was.get(l), t = this.was.get(l.target); if (!w || !t || moved(l.matrixWorld.elements, w.m, 0) + moved(l.target.matrixWorld.elements, t.m, 0) > 1e-5) return 9; }
    for (const m of this.list) {
      const w = this.was.get(m); if (!w || w.n !== shape(m)) return 9; const sk = (m as THREE.SkinnedMesh).skeleton as THREE.Skeleton | undefined;
      if (!sk) { const d = moved(m.matrixWorld.elements, w.m, reach(m)); if (d > 0 && d * this.fine(m.matrixWorld) > STIFF) return 2; continue; }
      if (most >= 1 || this.bones.has(sk.bones[0]!)) continue; this.bones.add(sk.bones[0]!); const b = this.was.get(sk.bones[0]!); if (!b || b.m.length !== sk.bones.length * 16) return 9;
      for (let i = 0; i < sk.bones.length; i++) { const d = moved(sk.bones[i]!.matrixWorld.elements, b.m, LEVER, 0, i * 16); if (d > 1e-4 && d * this.fine(sk.bones[i]!.matrixWorld) > LIMBS) { most = d > 0.004 ? 2 : 1; break; } }
    }
    return most;
  }
  private put(o: THREE.Object3D, size: number, n: number): Was { let w = this.was.get(o); if (!w || w.m.length !== size) this.was.set(o, (w = { m: new Float32Array(size), n })); w.n = n; return w; }
  private keep(): void {
    this.bones.clear(); for (const l of this.lamps) for (const o of [l, l.target]) this.put(o, 16, 0).m.set(o.matrixWorld.elements);
    for (const m of this.list) { this.put(m, 16, shape(m)).m.set(m.matrixWorld.elements); const sk = (m as THREE.SkinnedMesh).skeleton as THREE.Skeleton | undefined; if (!sk || this.bones.has(sk.bones[0]!)) continue; this.bones.add(sk.bones[0]!); const w = this.put(sk.bones[0]!, sk.bones.length * 16, 0); sk.bones.forEach((b, i) => w.m.set(b.matrixWorld.elements, i * 16)); }
  }
}
/** What hangs on a bone reaches about this far from it, metres. */
const LEVER = 0.1;
/** Changes when the thing itself does: its points, how many there are of it, a jaw that has dropped, hair that has swung 4 mm. */
function shape(m: THREE.Mesh): number { let n = ((m.geometry.attributes['position'] as THREE.BufferAttribute | undefined)?.version ?? 0) + ((m as unknown as { instanceMatrix?: THREE.BufferAttribute }).instanceMatrix?.version ?? 0) * 1000 + m.geometry.id * 1e6; for (const w of m.morphTargetInfluences ?? []) n += Math.round(w * 5) / 64; return n + Math.round(((m.userData['sway'] as number | undefined) ?? 0) / 0.004) / 4096; }
function reach(m: THREE.Mesh): number { const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere!.center.length() + g.boundingSphere!.radius; }

/**
 * Three takes five noisy taps for a soft shadow, which shows as grain. high on a large screen: more taps, scattered as wide as the lamp says. high on a phone: nine. low: nine too, but on a fixed
 * net of 6 x 6 texels that needs neither noise nor sines, so it costs what the five did and the edge is smooth.
 */
export function smoothShadows(how: 'fine' | 'phone' | 'low'): void {
  const k = 'shadowmap_pars_fragment', src = THREE.ShaderChunk[k], a = src.indexOf('shadow = (\n\t\t\t\t\ttexture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5'), end = ') * 0.2;', b = src.indexOf(end, a); if (a < 0 || b < 0) return;
  const taps = how === 'fine' ? 16 : 9, spread = `shadow = 0.0; for ( int i = 0; i < ${taps}; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, ${taps}, phi ) * radius, shadowCoord.z ) ); shadow /= ${taps.toFixed(1)};`;
  const phi = 'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', from = how === 'low' ? src.lastIndexOf(phi, a) : a; if (from < 0) return;
  (THREE.ShaderChunk as Record<string, string>)[k] = src.slice(0, from) + (how === 'low' ? TENT : spread) + src.slice(b + end.length);
}
/** A soft tent over 5 x 5 texels and the piece between them, out of nine reads that the card itself blends (weights: Castano, "Shadow Mapping Summary"). */
const TENT = `vec2 tp = shadowCoord.xy * shadowMapSize + 0.5, tb = floor( tp ), tf = tp - tb; tb = ( tb - 0.5 ) * texelSize;
				vec3 wx = vec3( 4.0 - 3.0 * tf.x, 7.0, 1.0 + 3.0 * tf.x ), wy = vec3( 4.0 - 3.0 * tf.y, 7.0, 1.0 + 3.0 * tf.y );
				vec3 ox = vec3( ( 3.0 - 2.0 * tf.x ) / wx.x - 2.0, ( 3.0 + tf.x ) / 7.0, tf.x / wx.z + 2.0 ) * texelSize.x, oy = vec3( ( 3.0 - 2.0 * tf.y ) / wy.x - 2.0, ( 3.0 + tf.y ) / 7.0, tf.y / wy.z + 2.0 ) * texelSize.y;
				shadow = 0.0; for ( int i = 0; i < 3; i ++ ) for ( int k = 0; k < 3; k ++ ) shadow += wx[ i ] * wy[ k ] * texture( shadowMap, vec3( tb + vec2( ox[ i ], oy[ k ] ), shadowCoord.z ) );
				shadow /= 144.0;`;
