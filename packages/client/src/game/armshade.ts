/**
 * Where an arm or a hand lies on the table or hangs low over it, the light from the room does not get under it. Each arm is six round sticks (forearm, palm, four fingers);
 * how much of the sky they hide from a point of the table is worked out for that point, so the shadow is tight under a fingertip and wide under a raised wrist.
 * Cost: one draw call of at most three flat squares, cut to what the sticks reach; six short sums a pixel, no picture. An arm high above the table is not drawn at all.
 */
import * as THREE from 'three';

/** The strengths. dark: how dark it gets at most. over: a stick this much counts for more than a ball of its thickness. reach: how far out from a stick it still shades, metres. */
export const SHADE = { dark: 0.72, over: 1.15, reach: 0.06 } as const;
export const TOP = -0.052, HALF = 0.549;
/** From bone to bone, and how thick, metres. */
const STICKS = [['lowerarm', 'hand', 0.034], ['hand', 'middle_01', 0.023], ['index_01', 'index_04', 0.0085], ['middle_01', 'middle_04', 0.009], ['pinky_01', 'pinky_04', 0.0078], ['thumb_02', 'thumb_04', 0.01]] as const, N = STICKS.length, ARMS = 3;

/** Share of the sky that a stick from a to b hides from a point of the table (heights over the table). The shader does the same sum. */
export function hides(px: number, pz: number, a: readonly [number, number, number], b: readonly [number, number, number], r: number): number {
  const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2], t = Math.min(1, Math.max(0, ((px - a[0]) * vx - a[1] * vy + (pz - a[2]) * vz) / (vx * vx + vy * vy + vz * vz + 1e-9))), x = a[0] + vx * t - px, h = Math.max(a[1] + vy * t, r * 0.8), z = a[2] + vz * t - pz, l = x * x + h * h + z * z;
  return Math.min(0.85, (SHADE.over * r * r * h) / (l * Math.sqrt(l)));
}

interface Arm { root: THREE.Object3D; sticks: [THREE.Object3D, THREE.Object3D, number][] }
export class ArmShade {
  readonly mesh: THREE.Mesh; private readonly geo = new THREE.InstancedBufferGeometry(); private readonly arms = new Map<string, Arm[]>();
  private readonly A = Array.from({ length: N * ARMS }, () => new THREE.Vector4()); private readonly B = Array.from({ length: N * ARMS }, () => new THREE.Vector4()); private readonly box = Array.from({ length: ARMS }, () => new THREE.Vector4());
  constructor() {
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0]), 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]); this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: { uA: { value: this.A }, uB: { value: this.B }, uBox: { value: this.box } }, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      vertexShader: `uniform vec4 uBox[${ARMS}]; varying vec2 p; varying float arm; void main(){ vec4 b = uBox[gl_InstanceID]; p = mix(b.xy, b.zw, position.xz); arm = float(gl_InstanceID); gl_Position = projectionMatrix * viewMatrix * vec4(p.x, ${(TOP + 0.0003).toFixed(5)}, p.y, 1.); }`,
      fragmentShader: `uniform vec4 uBox[${ARMS}], uA[${N * ARMS}], uB[${N * ARMS}]; varying vec2 p; varying float arm;
void main(){ float k = 1.; int at = int(arm + .5) * ${N};
  for (int i = 0; i < ${N}; i++) { vec4 a = uA[at + i]; vec3 v = uB[at + i].xyz - a.xyz, q = vec3(p.x, 0., p.y) - a.xyz; vec3 d = a.xyz + v * clamp(dot(q, v) / (dot(v, v) + 1e-9), 0., 1.) - vec3(p.x, 0., p.y); d.y = max(d.y, a.w * .8); float l = dot(d, d); k *= 1. - min(.85, ${SHADE.over.toFixed(3)} * a.w * a.w * d.y / (l * sqrt(l))); }
  vec2 e = (${HALF} - abs(p)) / .006; vec4 b = uBox[int(arm + .5)]; vec2 s = min(p - b.xy, b.zw - p) / .02; // the table ends, and so does the square: softly
  gl_FragColor = vec4(0., 0., 0., ${SHADE.dark} * (1. - k) * clamp(min(e.x, e.y), 0., 1.) * clamp(min(s.x, s.y), 0., 1.)); }`,
    }));
    this.mesh.name = 'arm-shadows'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false;
  }
  /** Whose arms: a name for the place at the table, the person (or null), and which sides. */
  set(key: string, root: THREE.Object3D | null, sides: readonly ('l' | 'r')[] = ['l', 'r']): void {
    if (!root) { this.arms.delete(key); return; }
    this.arms.set(key, sides.flatMap((s) => { const st = STICKS.map(([a, b, r]) => [root.getObjectByName(`${a}_${s}`), root.getObjectByName(`${b}_${s}`), r] as const); return st.every(([a, b]) => a && b) ? [{ root, sticks: st as unknown as Arm['sticks'] }] : []; }));
  }
  /** Once a picture, after everybody has moved. */
  update(): void {
    let n = 0; const e = SHADE.reach;
    for (const list of this.arms.values()) for (const { root, sticks } of list) {
      if (n === ARMS) break; if (!root.visible) continue; const box = this.box[n]!; box.set(9, 9, -9, -9); let low = false;
      sticks.forEach(([a, b, r], i) => {
        const p = this.A[n * N + i]!, q = this.B[n * N + i]!, m = a.matrixWorld.elements, o = b.matrixWorld.elements; p.set(m[12]!, m[13]! - TOP, m[14]!, r); q.set(o[12]!, o[13]! - TOP, o[14]!, 0);
        if (Math.min(p.y, q.y) > e + r || (Math.min(Math.abs(p.x), Math.abs(q.x)) > HALF + e) || (Math.min(Math.abs(p.z), Math.abs(q.z)) > HALF + e)) return; low = true;
        box.x = Math.min(box.x, p.x - e, q.x - e); box.y = Math.min(box.y, p.z - e, q.z - e); box.z = Math.max(box.z, p.x + e, q.x + e); box.w = Math.max(box.w, p.z + e, q.z + e);
      });
      if (!low) continue; box.x = Math.max(box.x, -HALF); box.y = Math.max(box.y, -HALF); box.z = Math.min(box.z, HALF); box.w = Math.min(box.w, HALF); if (box.z > box.x && box.w > box.y) n++;
    }
    this.geo.instanceCount = n; this.mesh.visible = n > 0;
  }
  dispose(): void { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
