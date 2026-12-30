/** Grandma's work table and everything on it, made in code: dough that gives, cookies, pin, bowls, flour that flies. */
import * as THREE from 'three';
import { FLOOR, type AmbientCube, type Kit } from './kit.ts';
import { Parts } from './bar.props.ts';
import { contact } from './beast.ts';

type RGBA = [number, number, number, number];
const H = (h: number) => FLOOR + h, hex = (c: number, a = 1): RGBA => { const k = new THREE.Color(c); return [k.r, k.g, k.b, a]; };
export const TABLE = { x: 1.28, z: -1.60, w: 0.94, d: 0.50, top: 0.865 };
export const BOWL: [number, number, number] = [0.98, TABLE.top, -1.57], TRAY: [number, number, number] = [1.58, TABLE.top, -1.58], DOUGH: [number, number, number] = [1.27, TABLE.top, -1.58];
/** Step stool under Pip. */
export const STOOL = { x: 0.60, z: -1.60, h: 0.21 };
export const COOKIES = 8;

/** Puffs: soft round clouds, one draw call. */
export class Puffs {
  readonly points: THREE.Points; private pos: Float32Array; private sz: Float32Array; private al: Float32Array;
  constructor(kit: Kit, root: THREE.Object3D, readonly n: number, color: number) {
    const g = kit.keep(new THREE.BufferGeometry()); this.pos = new Float32Array(n * 3); this.sz = new Float32Array(n); this.al = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.sz, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(this.al, 1));
    const c = new THREE.Color(color);
    this.points = new THREE.Points(g, kit.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: c }, h: { value: 700 } },
      vertexShader: 'attribute float size, alpha; varying float vA; uniform float h; void main(){ vA = alpha; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = alpha > .002 ? size * h * projectionMatrix[1][1] / -p.z : 0.; }',
      fragmentShader: 'varying float vA; uniform vec3 c; void main(){ vec2 q = gl_PointCoord - .5; float d = 1. - smoothstep(.05, .5, length(q)); gl_FragColor = vec4(c, vA * d * d);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })));
    this.points.frustumCulled = false; this.points.renderOrder = 6; const size = new THREE.Vector2(); this.points.onBeforeRender = (r) => { ((this.points.material as THREE.ShaderMaterial).uniforms['h'] as { value: number }).value = (r.getRenderTarget()?.height ?? r.getDrawingBufferSize(size).y) / 2; }; root.add(this.points); this.points.visible = false;
  }
  set(i: number, x: number, y: number, z: number, size: number, alpha: number): void { this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.sz[i] = size; this.al[i] = alpha; }
  show(on: boolean): void { this.points.visible = on; if (on) for (const k of ['position', 'size', 'alpha']) this.points.geometry.getAttribute(k).needsUpdate = true; }
}

/** Dough: ball .. flat, with dents where the hands push. */
export class Dough {
  readonly mesh: THREE.Mesh; private rest: Float32Array;
  constructor(kit: Kit) { const g = kit.keep(new THREE.SphereGeometry(1, 28, 18)); this.rest = new Float32Array(g.getAttribute('position').array); this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xf0dcb4, roughness: 0.75 })); this.mesh.frustumCulled = false; }
  /** flat 0..1; push -1..1 = heel of the hand going forward and back. */
  shape(flat: number, push = 0): void {
    const p = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, r = 0.082 + 0.085 * flat, h = 0.040 * (1 - flat) + 0.0045 * flat;
    for (let i = 0; i < p.count; i++) {
      const x = this.rest[i * 3]!, y = this.rest[i * 3 + 1]!, z = this.rest[i * 3 + 2]!, a = Math.atan2(z, x), wob = 1 + (0.03 + 0.05 * flat) * Math.sin(a * 3 + 1) + 0.025 * Math.sin(a * 5), dent = (1 - flat) * 0.30 * Math.max(0, y) * Math.exp(-((x * x) * 2 + (z - 0.3 - 0.4 * push) ** 2 * 4));
      p.setXYZ(i, x * r * wob * (1 - 0.10 * push * (1 - flat)), h + h * Math.sign(y) * Math.abs(y) ** (1 - 0.6 * flat) * (1 - dent), z * r * wob * (flat > 0.5 ? 0.92 : 1) * (1 + 0.22 * push * (1 - flat)));
    }
    p.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}

export interface KitchenProps { table: THREE.Group; dough: Dough; pin: THREE.Mesh; cutter: THREE.Mesh; tray: THREE.Mesh; cookies: THREE.InstancedMesh; bowl: THREE.Mesh; spoon: THREE.Mesh; stool: THREE.Mesh; flour: Puffs; steam: Puffs; setCookie(i: number, p: [number, number, number] | null, baked?: number, turn?: number): void }

export function kitchenProps(kit: Kit, root: THREE.Object3D, cube: AmbientCube): KitchenProps {
  const lit = <T extends THREE.Object3D>(o: T, spec = 0.5): T => { kit.ambient(o, cube, spec); root.add(o); return o; }, mat = (rough: number, metal = 0) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side: THREE.DoubleSide });
  const mesh = (p: Parts, m: THREE.Material) => new THREE.Mesh(kit.keep(p.geometry()), m);
  const { x, z, w, d, top } = TABLE, white = hex(0xe9e4d4), beech = hex(0xc79a63), dark = hex(0xa8794a), steel = hex(0xc9ccd0);
  // the table: scrubbed beech top of glued staves on a painted frame, a rail with a cloth, a shelf with a basket
  const t = new Parts(), N = 9; for (let i = 0; i < N; i++) { const k = 0.90 + 0.13 * Math.sin(i * 7.3), s = d / N; t.box(w, 0.038, s - 0.0008, [beech[0] * k, beech[1] * k, beech[2] * k, 1], x, H(top - 0.019), z - d / 2 + (i + 0.5) * s); }
  t.box(w - 0.10, 0.085, d - 0.09, white, x, H(top - 0.081), z); t.box(0.20, 0.010, 0.010, hex(0x8a6a3a), x, H(top - 0.08), z + d / 2 - 0.036);
  for (const a of [-1, 1]) for (const b of [-1, 1]) t.box(0.052, top - 0.04, 0.052, white, x + a * (w / 2 - 0.06), H((top - 0.04) / 2), z + b * (d / 2 - 0.055));
  t.box(w - 0.14, 0.022, d - 0.12, white, x, H(0.20), z);
  t.lathe([[0, 0], [0.135, 0], [0.165, 0.13], [0.170, 0.135], [0.160, 0.135], [0.13, 0.01], [0, 0.01]], hex(0xb98d55), new THREE.Matrix4().makeTranslation(x - 0.18, H(0.211), z)); for (let i = 0; i < 7; i++) t.add(new THREE.SphereGeometry(0.040, 14, 10), i % 3 ? hex(0x7d2015) : hex(0x6b7430), new THREE.Matrix4().makeTranslation(x - 0.18 + 0.085 * Math.cos(i * 2.4) * (i ? 1 : 0), H(0.335 + (i ? 0 : 0.03)), z + 0.085 * Math.sin(i * 2.4) * (i ? 1 : 0)));
  t.lathe([[0, 0], [0.055, 0], [0.057, 0.16], [0.045, 0.18], [0.047, 0.19], [0, 0.19]], hex(0x4c6a74), new THREE.Matrix4().makeTranslation(x + 0.12, H(0.211), z + 0.03)).lathe([[0, 0], [0.065, 0], [0.067, 0.12], [0.052, 0.14], [0, 0.145]], hex(0xd8c9a4), new THREE.Matrix4().makeTranslation(x + 0.28, H(0.211), z - 0.03));
  // flour bag with a rolled lip, flour on the board, two eggs in a cup
  t.lathe([[0, 0], [0.050, 0], [0.054, 0.02], [0.052, 0.13], [0.056, 0.145], [0.050, 0.15], [0.046, 0.135], [0, 0.128]], hex(0xe8dcc0), new THREE.Matrix4().makeTranslation(1.43, H(top), -1.765), 9).lathe([[0.0525, 0.05], [0.0528, 0.095]], hex(0x3f6f86), new THREE.Matrix4().makeTranslation(1.43, H(top), -1.765), 9);
  t.lathe([[0, 0.0012], [0.13, 0.0008]].reverse() as [number, number][], [0.93, 0.89, 0.80, 1], new THREE.Matrix4().makeTranslation(DOUGH[0], H(top), DOUGH[2]).multiply(new THREE.Matrix4().makeScale(1.35, 1, 1)), 24);
  const body = lit(mesh(t, mat(0.62)), 0.6), table = new THREE.Group(); root.remove(body); table.add(body); root.add(table); const sh = contact(kit, w * 1.25, d * 1.7, 0.55); sh.position.set(x, H(0.005), z); table.add(sh);

  const dough = new Dough(kit); lit(dough.mesh, 0.25); dough.mesh.position.set(DOUGH[0], H(top), DOUGH[2]); dough.shape(0);
  const pin = lit(mesh(new Parts().lathe([[0, -0.235], [0.012, -0.233], [0.0135, -0.20], [0.010, -0.150], [0.022, -0.146], [0.0245, -0.14], [0.0245, 0.14], [0.022, 0.146], [0.010, 0.150], [0.0135, 0.20], [0.012, 0.233], [0, 0.235]], dark, undefined, 22), mat(0.5)));
  const cutter = lit(mesh(new Parts().lathe([[0.031, 0], [0.031, 0.024], [0.034, 0.026], [0.029, 0.026], [0.0295, 0]], steel, undefined, 26).tube([[-0.029, 0.026, 0], [-0.018, 0.046, 0], [0.018, 0.046, 0], [0.029, 0.026, 0]], 0.0035, hex(0xb02a1c), 14), mat(0.3, 0.6)), 1.2);
  const tray = lit(mesh(new Parts().box(0.30, 0.004, 0.22, hex(0x55585c), 0, 0.006, 0).box(0.31, 0.013, 0.006, hex(0x6c7075), 0, 0.010, 0.112).box(0.31, 0.013, 0.006, hex(0x6c7075), 0, 0.010, -0.112).box(0.006, 0.013, 0.22, hex(0x6c7075), 0.152, 0.010, 0).box(0.006, 0.013, 0.22, hex(0x6c7075), -0.152, 0.010, 0).box(0.285, 0.0012, 0.205, hex(0xd9c9a6), 0, 0.0088, 0), mat(0.45, 0.3)), 0.9); tray.position.set(TRAY[0], H(top), TRAY[2]);
  const ck = new Parts().lathe([[0, 0], [0.028, 0], [0.0335, 0.003], [0.0325, 0.0075], [0.024, 0.0105], [0, 0.0115]], [1, 1, 1, 1], undefined, 20); for (let i = 0; i < 7; i++) { const r = i ? 0.018 : 0, a = i * 1.05; ck.add(new THREE.SphereGeometry(0.0043, 7, 5), [0.10, 0.045, 0.02, 1], new THREE.Matrix4().makeTranslation(r * Math.cos(a), 0.0105 - 0.002 * (i ? 1 : 0), r * Math.sin(a))); }
  const cookies = new THREE.InstancedMesh(kit.keep(ck.geometry()), mat(0.8), COOKIES); cookies.frustumCulled = false; cookies.setColorAt(0, new THREE.Color(1, 1, 1)); lit(cookies, 0.2);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), S0 = new THREE.Vector3(0, 0, 0), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), raw = new THREE.Color(0xecd6ac), gold = new THREE.Color(0xc98436), C = new THREE.Color();
  const setCookie = (i: number, p: [number, number, number] | null, baked = 0, turn = 0): void => { cookies.setMatrixAt(i, M.compose(p ? V.set(...p) : V.set(0, 0, 0), Q.setFromAxisAngle(UP, turn + i), p ? S1 : S0)); cookies.setColorAt(i, C.copy(raw).lerp(gold, baked)); cookies.instanceMatrix.needsUpdate = true; if (cookies.instanceColor) cookies.instanceColor.needsUpdate = true; };
  for (let i = 0; i < COOKIES; i++) setCookie(i, null);
  const bowl = lit(mesh(new Parts().lathe([[0, 0.05], [0.055, 0.052], [0.098, 0.058]], hex(0xf0d9a4), undefined, 32).lathe([[0, 0], [0.050, 0], [0.056, 0.008], [0.098, 0.050], [0.118, 0.098], [0.122, 0.102], [0.115, 0.102], [0.094, 0.055], [0.05, 0.014], [0, 0.012]], hex(0xdfe9ee), undefined, 40).lathe([[0.1105, 0.080], [0.1165, 0.092]], hex(0x3a6ea8), undefined, 40), mat(0.25)), 0.9); bowl.position.set(BOWL[0], H(top), BOWL[2]);
  const spoon = lit(mesh(new Parts().lathe([[0, 0.31], [0.0065, 0.308], [0.0055, 0.18], [0.0055, 0.06]], beech, undefined, 10).add(new THREE.SphereGeometry(1, 16, 10), dark, new THREE.Matrix4().makeTranslation(0, 0.035, 0).scale(new THREE.Vector3(0.024, 0.036, 0.007))), mat(0.6)));
  const st = new Parts().box(0.34, 0.026, 0.28, hex(0xb5473a), 0, STOOL.h - 0.013, 0); for (const a of [-1, 1]) st.box(0.024, STOOL.h - 0.026, 0.25, hex(0xb5473a), a * 0.13, (STOOL.h - 0.026) / 2, 0); st.box(0.25, 0.05, 0.02, hex(0x9a3a30), 0, 0.10, 0);
  const stool = lit(mesh(st, mat(0.5)), 0.5); stool.position.set(STOOL.x, FLOOR, STOOL.z); const s2 = contact(kit, 0.5, 0.44, 0.5); s2.position.set(0, 0.005, 0); stool.add(s2);
  for (const [o, n] of [[dough.mesh, 'dough'], [pin, 'pin'], [cutter, 'cutter'], [tray, 'oven-tray'], [cookies, 'cookies'], [bowl, 'batter-bowl'], [spoon, 'spoon'], [stool, 'stool'], [table, 'work-table']] as const) o.name = n; // film.ts takes them away with whoever holds them
  return { table, dough, pin, cutter, tray, cookies, bowl, spoon, stool, flour: new Puffs(kit, root, 46, 0xd8cfbb), steam: new Puffs(kit, root, 16, 0xffffff), setCookie };
}
