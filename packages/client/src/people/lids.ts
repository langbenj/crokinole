/**
 * Where the edges of his eyelids really are, read from the model itself: the edge of every lid is followed through all the shapes of the face,
 * so the lids can be told to lie on the iris wherever the eye has turned. No white ever shows above it, whatever he feels.
 */
import * as THREE from 'three';
import type { Rig } from './rig.ts';

type P3 = [number, number, number];
interface Edge { at: P3; by: Record<string, P3> }
interface Side { c: P3; up: Edge; low: Edge; r: number }
/** How strongly each shape is on. */
export type Weights = (set: (name: string, w: number) => void) => void;

export class Lids {
  readonly sides: [Side, Side] | null;
  /** Half the width of the iris as seen from the middle of the eye, radians. */
  readonly iris: number;
  constructor(meshes: THREE.Mesh[], rig: Rig, iris = 0.0065) {
    const m = meshes.find((x) => x.morphTargetDictionary && ((x.material as THREE.Material)?.name === 'wet' || x.name === 'wet')); this.sides = null; this.iris = 0.53; if (!m || !rig.has('eye_l')) return;
    const p = m.geometry.getAttribute('position') as THREE.BufferAttribute, D = m.morphTargetDictionary!, morph = m.geometry.morphAttributes.position as THREE.BufferAttribute[], made: Side[] = [];
    for (const n of ['eye_l', 'eye_r']) {
      const b = rig.bind(n), c: P3 = [-b.x, b.y, -b.z], ids: number[] = []; let ys = 0; // files face +z, the rig faces -z
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - c[0]) < 0.003 && Math.abs(p.getY(i) - c[1]) < 0.02) { ids.push(i); ys += p.getY(i); }
      if (ids.length < 4) return; const mid = ys / ids.length, edge = (up: boolean): Edge => {
        // the outermost ring is the lid's own edge, the ones inside it lie on the ball
        const own = ids.filter((i) => p.getY(i) > mid === up).sort((a, z) => (p.getY(z) - p.getY(a)) * (up ? 1 : -1)), some = own.slice(0, Math.max(1, Math.round(own.length / 3))), mean = (a: THREE.BufferAttribute): P3 => { const s: P3 = [0, 0, 0]; for (const i of some) { s[0] += a.getX(i); s[1] += a.getY(i); s[2] += a.getZ(i); } return s.map((x) => x / some.length) as P3; };
        return { at: mean(p), by: Object.fromEntries(Object.entries(D).map(([k, i]) => [k, mean(morph[i]!)])) };
      };
      const up = edge(true), low = edge(false); made.push({ c, up, low, r: Math.hypot(up.at[1] - c[1], up.at[2] - c[2]) });
    }
    this.sides = made as [Side, Side]; this.iris = Math.asin(Math.min(0.9, iris / made[0]!.r));
  }
  /** How high the edge of the upper (or lower) lid stands, radians above straight ahead as seen from the middle of the eye. */
  edge(side: 0 | 1, up: boolean, w: Weights): number {
    const s = this.sides![side], e = up ? s.up : s.low; let y = e.at[1], z = e.at[2];
    w((n, k) => { const d = e.by[n]; if (d && k) { y += d[1] * k; z += d[2] * k; } }); return Math.atan2(y - s.c[1], z - s.c[2]);
  }
}
