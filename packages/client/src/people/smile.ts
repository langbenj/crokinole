/**
 * Keeps a smile the size of a real one. The shapes made from the first photographs pulled the mouth far too wide and the corners far too high (a grimace, then a clown).
 * Measured on photographs of the same three people, a closed smile widens the mouth by only 3 to 5 percent, a smile with teeth by 10 to 16, a laugh by 14 to 26, and the corners rise two millimetres.
 * The corners of each shape are moved to those measures once, when the person is loaded, and the skin around follows softly.
 */
import type * as THREE from 'three';

/** Where the corners go at full strength, as shares of the width of the resting mouth: wider in all, and up. */
export interface Smile { wide: number; up: number }
export const SMILES: Record<string, Smile> = { smile_L: { wide: 0.045, up: 0.034 }, grin_L: { wide: 0.12, up: 0.034 }, laugh_L: { wide: 0.16, up: 0.036 } };

export function fitSmile(meshes: THREE.Mesh[], to: Record<string, Smile> = SMILES): void {
  const named = (n: string) => meshes.filter((m) => m.morphTargetDictionary && (m.name === n || (m.material as THREE.Material)?.name === n)), skin = named('skin')[0], bag = named('mouth')[0]; if (!skin || !bag) return;
  // the edge of the lips is where the inside of the mouth is sewn to the skin
  const S = skin.geometry.getAttribute('position'), B = bag.geometry.getAttribute('position'), key = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => `${Math.round(a.getX(i) * 2e4)},${Math.round(a.getY(i) * 2e4)},${Math.round(a.getZ(i) * 2e4)}`, own = new Set<string>(); for (let i = 0; i < S.count; i++) own.add(key(S, i));
  let y0 = Infinity; const rim: number[] = []; for (let i = 0; i < B.count; i++) if (own.has(key(B, i))) { rim.push(i); y0 = Math.min(y0, B.getY(i)); }
  const lips = rim.filter((i) => B.getY(i) < y0 + 0.025); if (lips.length < 6) return; // the rest of the seam belongs to the eyes
  const at = (i: number) => [B.getX(i), B.getY(i), B.getZ(i)] as const, r = at(lips.reduce((a, b) => (B.getX(b) > B.getX(a) ? b : a))), l = at(lips.reduce((a, b) => (B.getX(b) < B.getX(a) ? b : a))), mid = [(r[0] + l[0]) / 2, (r[1] + l[1]) / 2, Math.max(...lips.map((i) => B.getZ(i)))] as const;
  const bell = (d2: number, w: number) => Math.exp(-d2 / (w * w));
  const sewn = new Set(rim);
  const wide = r[0] - l[0], near = (c: readonly number[]) => rim.filter((i) => Math.hypot(B.getX(i) - c[0]!, B.getY(i) - c[1]!, B.getZ(i) - c[2]!) < 0.0025), ends = [near(r), near(l)] as const;
  for (const n in to) {
    const tb = bag.morphTargetDictionary![n]; if (tb === undefined) continue; const from = bag.geometry.morphAttributes.position![tb]!, w = to[n]!;
    // what each corner does now, and what it lacks
    const lack = ([r, l] as const).map((c, e) => { const k = ends[e]!, mean = (g: (i: number) => number) => k.reduce((a, i) => a + g(i), 0) / k.length, sg = e ? -1 : 1; return { c, dx: sg * w.wide * wide / 2 - mean((i) => from.getX(i)), dy: w.up * wide - mean((i) => from.getY(i)) }; });
    for (const m of [skin, bag]) {
      const t = m.morphTargetDictionary![n]; if (t === undefined) continue; const p = m.geometry.getAttribute('position'), a = m.geometry.morphAttributes.position![t]!;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (Math.abs(y - mid[1]) > 0.09 || z < mid[2] - 0.075) continue;
        let dx = 0, dy = 0; const dz = m === bag && !sewn.has(i) ? -0.0028 * bell(((x - mid[0]) / 2.2) ** 2 + (y - mid[1]) ** 2, 0.02) : 0; // stretched lips are thinner: what lies behind them makes room
        for (const { c, dx: u, dy: v } of lack) { const k = bell((x - c[0]) ** 2 * 0.8 + (y - c[1]) ** 2 * 0.8 + (z - c[2]) ** 2 * 0.3, 0.021); dx += u * k; dy += v * k; }
        if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 1e-5) a.setXYZ(i, a.getX(i) + dx, a.getY(i) + dy, a.getZ(i) + dz);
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
