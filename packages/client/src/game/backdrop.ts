/**
 * The room behind the table changes little from one picture to the next. While the eyes stand still, post.ts keeps a finished picture of it, soft focus and depth included,
 * and draws only the table, the people and the discs over it. This file says what belongs to the room, what in it stands still, and how long such a picture is good.
 */
import * as THREE from 'three';

/** Layers. Everything is NEAR unless it was sorted. MOVES and STILL are the room; FILL and BEHIND are the two finished pictures of it, laid under what is drawn next. */
export const NEAR = 1, MOVES = 2, STILL = 4, FILL = 8, BEHIND = 16, ALL = NEAR | MOVES | STILL;

/** Pixels that count as no movement, from one picture to the next and since the room was last drawn; how many pictures without any before the room is kept; and the shortest time, ms, between two of it: films have 24 to 30 a second. */
export const STAY = { step: 0.02, off: 0.06, calm: 3, every: 30 } as const;
export type Way = 'whole' | 'again' | 'keep';
/** whole: all in one go. again: the room anew, then the rest over it. keep: only the rest. changed is asked last: it costs something. */
export function way(s: { calm: number; has: boolean; off: number; age: number; changed(): boolean }): Way {
  if (s.calm < STAY.calm) return 'whole'; if (!s.has || s.off > STAY.off) return 'again'; return s.age >= STAY.every && s.changed() ? 'again' : 'keep';
}

const P = new THREE.Vector4(), Q = new THREE.Vector4(), RAY = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
/** Where a picture was seen from. */
export class Sight {
  private pv = new THREE.Matrix4(); private inv = new THREE.Matrix4(); private at = new THREE.Vector3(); set = false;
  take(cam: THREE.PerspectiveCamera) { this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.inv.copy(this.pv).invert(); this.at.setFromMatrixPosition(cam.matrixWorld); this.set = true; }
  /** How many pixels things at arm's length and far off have moved since, at most. */
  shift(cam: THREE.PerspectiveCamera, w: number, h: number): number {
    if (!this.set) return Infinity; M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (M.equals(this.pv)) return 0; let most = 0;
    for (const [x, y] of RAY) for (const far of [1, 40]) {
      P.set(x, y, 0.5, 1).applyMatrix4(this.inv); P.divideScalar(P.w); const dx = P.x - this.at.x, dy = P.y - this.at.y, dz = P.z - this.at.z, k = far / Math.hypot(dx, dy, dz); P.set(this.at.x + dx * k, this.at.y + dy * k, this.at.z + dz * k, 1);
      Q.copy(P).applyMatrix4(M); P.applyMatrix4(this.pv); if (Q.w <= 0) return Infinity; most = Math.max(most, (Math.abs(Q.x / Q.w - P.x / P.w) * w) / 2, (Math.abs(Q.y / Q.w - P.y / P.w) * h) / 2);
    }
    return Number.isFinite(most) ? most : Infinity;
  }
}
const M = new THREE.Matrix4();

// --- a number that changes when anything drawn changes ---------------------------------------------------------------------------
const F = new Float32Array(1), I = new Int32Array(F.buffer); let H = 0;
const num = (x: number) => { F[0] = x; H = (Math.imul(H ^ I[0]!, 0x01000193) + 0x9e37) | 0; };
type Any = Record<string, unknown>;
function put(v: unknown, deep = 0): void {
  if (typeof v === 'number') num(v); else if (typeof v === 'boolean') num(v ? 1 : 0); else if (!v || typeof v !== 'object') num(0);
  else if ((v as THREE.Texture).isTexture) { const t = v as THREE.Texture; num(t.id); num(t.version); num(t.source?.version ?? 0); num(t.offset.x); num(t.offset.y); }
  else if (Array.isArray(v) || ArrayBuffer.isView(v)) { const a = v as ArrayLike<unknown>; for (let i = 0; i < a.length && i < 64; i++) put(a[i], deep + 1); }
  else if ((v as THREE.Matrix4).elements) put((v as THREE.Matrix4).elements, deep + 1);
  else if (deep < 3) { const o = v as Any; if ('r' in o) { put(o['r']); put(o['g']); put(o['b']); } else for (const k of ['x', 'y', 'z', 'w']) if (k in o) put(o[k]); }
}
const PLAIN = ['opacity', 'color', 'emissive', 'emissiveIntensity', 'envMapIntensity', 'lightMapIntensity', 'roughness', 'metalness', 'map', 'lightMap', 'emissiveMap', 'visible', 'version', 'id'];
/** What onBeforeCompile gave a ready-made material: its own numbers. */
const own = new WeakMap<object, unknown[]>();
export function mark(o: THREE.Mesh, lights: number, uniforms: (m: THREE.Material) => Any | undefined): number {
  H = 7; put(o.matrixWorld); num(o.geometry.id); for (const a of Object.values(o.geometry.attributes)) num((a as THREE.BufferAttribute).version ?? 0); num(o.renderOrder);
  const i = o as THREE.InstancedMesh; if (i.isInstancedMesh) { num(i.instanceMatrix.version); num(i.count); num(i.instanceColor?.version ?? 0); }
  for (const m of [o.material].flat() as (THREE.Material & Any)[]) {
    for (const k of PLAIN) put(m[k]);
    if ((m as unknown as THREE.ShaderMaterial).isShaderMaterial) { for (const u of Object.values((m as unknown as THREE.ShaderMaterial).uniforms)) put(u.value); continue; }
    if ((m as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial && m.customProgramCacheKey() !== 'crokBakedOnly') num(lights); // rooms/baked.ts: those no lamp reaches
    const u = uniforms(m); if (!u) continue; let l = own.get(u); if (!l) { l = Object.entries(u).filter(([k]) => !(k in THREE.ShaderLib.physical.uniforms)).map(([, q]) => q); own.set(u, l); } for (const q of l) put((q as { value?: unknown })?.value);
  }
  return H;
}

/** The table set of a room, by the names the rooms give it: always drawn, it takes and gives shadows. */
const TABLE = new Set(['table-set', 'near', 'over-board']);
/** Where the table, the two who sit there and the eyes are. Small or see-through things of the room that come in here are drawn with the table. */
const HERE = new THREE.Box3(new THREE.Vector3(-0.8, -0.2, -1.25), new THREE.Vector3(0.8, 2.8, 1.8)), BOX = new THREE.Box3(), HOOK = THREE.Object3D.prototype.onBeforeRender;
interface Known { mark: number; same: number; need: number }

export class Backdrop {
  /** Things of the room that stand still, as drawn in the kept picture of them. */
  private set = new Map<THREE.Mesh, number>(); private known = new WeakMap<THREE.Object3D, Known>(); private moving = 0; private busy = true;
  private ready: THREE.Mesh[] = []; private wait = 0;
  constructor(private uniforms: (m: THREE.Material) => Any | undefined) {}

  /** Does this belong with the table? World matrices have to be up to date. */
  static near(o: THREE.Object3D): boolean {
    if (o.castShadow || o.receiveShadow) return true; const m = o as THREE.Mesh, g = m.geometry; if ((m as THREE.SkinnedMesh).isSkinnedMesh) return false;
    const see = ([m.material].flat() as THREE.Material[]).some((x) => x.transparent), i = m as THREE.InstancedMesh; if (i.isInstancedMesh) { if (!i.count) return false; if (i.boundingBox === null || i.userData['boxed'] !== i.instanceMatrix.version) { i.computeBoundingBox(); i.userData['boxed'] = i.instanceMatrix.version; } BOX.copy(i.boundingBox!); } else { if (!g.boundingBox) g.computeBoundingBox(); BOX.copy(g.boundingBox!); }
    if (BOX.isEmpty()) return false; BOX.applyMatrix4(o.matrixWorld); if (!see && Math.hypot(BOX.max.x - BOX.min.x, BOX.max.y - BOX.min.y, BOX.max.z - BOX.min.z) > 1.2) return false; return BOX.intersectsBox(HERE);
  }

  /** Sorts the room onto its layers. True: something in it looks different from the last time. */
  sort(scene: THREE.Scene, room: THREE.Object3D): boolean {
    H = 3; scene.traverseVisible((o) => { const l = o as THREE.SpotLight; if (!l.isLight) return; l.layers.mask |= ALL; const s = l.shadow as THREE.LightShadow | undefined; if (l.castShadow && s) s.camera.layers.mask = ALL; put(l.color); num(l.intensity); num(l.matrixWorld.elements[12]!); num(l.matrixWorld.elements[13]!); num(l.matrixWorld.elements[14]!); num(l.angle ?? 0); });
    put(scene.environment); num(scene.environmentIntensity); const lamps = H; let all = 0; this.busy = false; this.ready.length = 0;
    const go = (o: THREE.Object3D, table: boolean) => {
      if (!o.visible) return; table ||= TABLE.has(o.name); const m = o as THREE.Mesh;
      if ((m.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) && o.layers.mask !== 0 /* rooms/film.ts: its figure is on film */) {
        if (table || (!(o as THREE.Sprite).isSprite && Backdrop.near(o))) o.layers.mask = NEAR; else {
          const own = o.onBeforeRender !== HOOK || (m as THREE.SkinnedMesh).isSkinnedMesh || !!m.morphTargetInfluences, k = mark(m, lamps, this.uniforms); let was = this.known.get(o);
          if (!was) this.known.set(o, (was = { mark: k, same: 0, need: 12 })); else if (was.mark === k) was.same++; else { was.mark = k; was.same = 0; }
          if (own) this.busy = true; H = all; num(k); num(o.id); all = H; o.layers.mask = this.set.has(m) ? STILL : MOVES;
          if (m.isMesh && !own && !([m.material].flat() as THREE.Material[]).some((x) => x.transparent) && was.same >= was.need) this.ready.push(m);
        }
      }
      for (const c of o.children) go(c, table);
    };
    go(room, false); const other = this.busy || all !== this.moving; this.moving = all; return other;
  }

  /** After sort: is the kept picture of the still things right? */
  get holds(): boolean { if (!this.set.size) return false; for (const [m, k] of this.set) { let v: THREE.Object3D | null = m; while (v && v.visible && v.parent) v = v.parent; const q = this.known.get(m); if (!v?.visible || !(v as THREE.Scene).isScene || m.layers.mask !== STILL || q?.mark !== k) { if (q) q.need = Math.min(960, q.need * 2); /* it will not be trusted again so soon */ return false; } } return true; }
  /** Worth drawing anew: enough stands still now that is not in it. */
  get more(): boolean { let n = 0; for (const m of this.ready) if (!this.set.has(m)) n += weight(m); let have = 0; for (const m of this.set.keys()) have += weight(m); return n > 1500 + have * 0.1 && ++this.wait > 30; }
  get worth(): boolean { let n = 0; for (const m of this.ready) n += weight(m); return n > 1500; }
  /** What stands still goes to its own layer, to be drawn once. */
  freeze() { this.thaw(); this.wait = 0; for (const m of this.ready) { this.set.set(m, this.known.get(m)!.mark); m.layers.mask = STILL; } }
  thaw() { for (const m of this.set.keys()) if (m.layers.mask === STILL) m.layers.mask = MOVES; this.set.clear(); }
  get kept() { return this.set.size; }
}
const weight = (m: THREE.Mesh) => ((m.geometry.index?.count ?? m.geometry.attributes['position']?.count ?? 0) / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1) + 200; // a call costs as much as a few hundred triangles
