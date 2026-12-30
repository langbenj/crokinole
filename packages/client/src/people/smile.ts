/**
 * What the photographs of a smile have and the shapes made from them had lost: the corners of the mouth go UP, not only apart, and the cheeks rise under the eyes.
 * Without it every smile was a wide flat line, a grimace. Added to the shapes once, when he is loaded.
 */
import type * as THREE from 'three';

/** Metres at full strength: corner up, corner out, corner back, cheek up, middle of the mouth down. */
export interface Lift { up: number; out: number; back: number; cheek: number; dip: number }
export const LIFT: Lift = { up: 0.0046, out: 0.0004, back: 0.0008, cheek: 0.0026, dip: 0.0009 };
/** How much of it goes with each look. */
const SHARE: Record<string, number> = { smile_L: 1, grin_L: 1, laugh_L: 0.9 };

export function liftSmile(meshes: THREE.Mesh[], k: Lift = LIFT): void {
  const named = (n: string) => meshes.filter((m) => m.morphTargetDictionary && (m.name === n || (m.material as THREE.Material)?.name === n)), skin = named('skin')[0], bag = named('mouth')[0]; if (!skin || !bag) return;
  // the edge of the lips is where the inside of the mouth is sewn to the skin
  const S = skin.geometry.getAttribute('position'), B = bag.geometry.getAttribute('position'), key = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => `${Math.round(a.getX(i) * 2e4)},${Math.round(a.getY(i) * 2e4)},${Math.round(a.getZ(i) * 2e4)}`, own = new Set<string>(); for (let i = 0; i < S.count; i++) own.add(key(S, i));
  let y0 = Infinity; const rim: number[] = []; for (let i = 0; i < B.count; i++) if (own.has(key(B, i))) { rim.push(i); y0 = Math.min(y0, B.getY(i)); }
  const lips = rim.filter((i) => B.getY(i) < y0 + 0.025); if (lips.length < 6) return; // the rest of the seam belongs to the eyes
  const at = (i: number) => [B.getX(i), B.getY(i), B.getZ(i)] as const, r = at(lips.reduce((a, b) => (B.getX(b) > B.getX(a) ? b : a))), l = at(lips.reduce((a, b) => (B.getX(b) < B.getX(a) ? b : a))), mid = [(r[0] + l[0]) / 2, (r[1] + l[1]) / 2, Math.max(...lips.map((i) => B.getZ(i)))] as const;
  const bell = (d2: number, w: number) => Math.exp(-d2 / (w * w));
  const sewn = new Set(rim);
  for (const m of [skin, bag]) {
    const p = m.geometry.getAttribute('position');
    for (const n in SHARE) {
      const t = m.morphTargetDictionary![n]; if (t === undefined) continue; const a = m.geometry.morphAttributes.position![t]!, s = SHARE[n]!;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (Math.abs(y - mid[1]) > 0.09 || z < mid[2] - 0.075) continue;
        let dx = 0, dy = 0, dz = 0;
        for (const c of [r, l]) {
          const sg = Math.sign(c[0] - mid[0]), w = bell((x - c[0]) ** 2 * 0.75 + (y - c[1]) ** 2 * 0.9 + (z - c[2]) ** 2 * 0.4, 0.0165), h = bell((x - c[0] - sg * 0.008) ** 2 + (y - c[1] - 0.031) ** 2 + (z - c[2]) ** 2 * 0.3, 0.0175);
          dy += k.up * w + k.cheek * h; dx += sg * k.out * w; dz -= k.back * w; dz += 0.0011 * h;
        }
        dy -= k.dip * bell((x - mid[0]) ** 2 + (y - mid[1]) ** 2 * 0.8 + (z - mid[2]) ** 2 * 0.4, 0.013);
        if (m === bag && !sewn.has(i)) dz -= 0.0028 * bell(((x - mid[0]) / 2.2) ** 2 + (y - mid[1]) ** 2, 0.02); // stretched lips are thinner: what lies behind them makes room
        if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 1e-5) a.setXYZ(i, a.getX(i) + dx * s, a.getY(i) + dy * s, a.getZ(i) + dz * s);
      }
      a.needsUpdate = true;
    }
  }
  // lips drawn tight over the lower teeth in a closed smile: teeth, gum and tongue give way
  for (const m of [...named('gum'), ...named('teeth'), ...named('tongue')]) {
    const t = m.morphTargetDictionary!['smile_L'], p = m.geometry.getAttribute('position'); if (t === undefined) continue; const a = m.geometry.morphAttributes.position![t]!;
    for (let i = 0; i < p.count; i++) { const w = Math.min(1, Math.max(0, (mid[1] + 0.001 - p.getY(i)) / 0.004)); if (w > 0) a.setZ(i, a.getZ(i) - 0.0026 * w); } a.needsUpdate = true;
  }
}
