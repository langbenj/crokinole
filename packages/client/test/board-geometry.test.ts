import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { BOARD, DISC, IN } from '@crok/shared';
import { BASE_Y, DITCH_Y, RAIL_IN, LINE_WIDTH, RAIL_OUT, SURFACE_EXT, discGeometry, ditchGeometry, dividerDirections, pegGeometry, pegPositions, railGeometry, surfaceGeometry } from '../src/board/geometry';
import { discMaterial, discUniforms, surfaceMaterial, surfaceUniforms } from '../src/board/materials';

const verts = (g: BufferGeometry) => { const a = g.attributes.position!.array; return Array.from({ length: a.length / 3 }, (_, i) => ({ x: a[i * 3]!, y: a[i * 3 + 1]!, z: a[i * 3 + 2]!, r: Math.hypot(a[i * 3]!, a[i * 3 + 2]!) })); };
const max = (n: number[]) => n.reduce((a, b) => Math.max(a, b), -Infinity), min = (n: number[]) => n.reduce((a, b) => Math.min(a, b), Infinity);

/** Every face must agree with its normals, or lighting and culling go wrong. */
function outward(g: BufferGeometry) {
  const p = g.attributes.position!.array, n = g.attributes.normal!.array, x = g.index!.array; let bad = 0;
  for (let i = 0; i < x.length; i += 3) {
    const [a, b, c] = [x[i]! * 3, x[i + 1]! * 3, x[i + 2]! * 3], u = [0, 1, 2].map((k) => p[b + k]! - p[a + k]!), v = [0, 1, 2].map((k) => p[c + k]! - p[a + k]!);
    const f = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    if (Math.hypot(...f) > 1e-13 && [0, 1, 2].reduce((s, k) => s + f[k]! * (n[a + k]! + n[b + k]! + n[c + k]!), 0) < 0) bad++;
  }
  return bad;
}

describe('board geometry', () => {
  it('is a regulation 26 inch surface, flat at y = 0', () => {
    const v = verts(surfaceGeometry(256)), top = v.filter((q) => q.y === 0);
    expect(max(v.map((q) => q.r))).toBeCloseTo(13 * IN, 6); expect(max(v.map((q) => q.y))).toBe(0);
    expect(max(top.map((q) => q.r))).toBeGreaterThan(BOARD.outerLineR + 0.02);          // flat well past the shooting line
  });
  it('has a 1 3/8 inch hole a quarter inch deep', () => {
    const v = verts(surfaceGeometry(256)), bore = v.filter((q) => q.y < -0.001 && q.y > -0.0055 && q.r < 0.05);
    expect(bore.length).toBeGreaterThan(0); for (const q of bore) expect(q.r * 2).toBeCloseTo(1.375 * IN, 6);
    expect(min(v.filter((q) => q.r < 0.01).map((q) => q.y))).toBeCloseTo(-0.25 * IN, 7);
    expect(min(v.filter((q) => q.y === 0).map((q) => q.r))).toBeLessThan(BOARD.holeR + 0.001);  // chamfer stays small
  });
  it('stands eight pegs on the 4 inch ring, 22.5 degrees either side of each centre line', () => {
    const p = pegPositions(); expect(p).toHaveLength(8);
    for (const q of p) {
      expect(Math.hypot(q.x, q.z)).toBeCloseTo(4 * IN, 9);
      const a = (Math.atan2(q.x, q.z) * 180) / Math.PI; expect(Math.abs((((a % 90) + 90) % 90) - 45)).toBeCloseTo(22.5, 6);
    }
    for (const kind of ['sleeve', 'post'] as const) {
      const g = pegGeometry(kind, 24), v = [...verts(g.body), ...verts(g.pin)];
      expect(max(v.map((q) => q.y))).toBeCloseTo(BOARD.pegHeight, 6); expect(min(v.map((q) => q.y))).toBeGreaterThanOrEqual(-1e-9);
      const reach = v.map((q) => min(p.map((c) => Math.hypot(c.x - q.x, c.z - q.z)))); expect(max(reach)).toBeLessThan(BOARD.pegR + 0.0007);
      const struck = verts(g.body).filter((q) => q.y > 0.003 && q.y < 0.0086).map((q) => min(p.map((c) => Math.hypot(c.x - q.x, c.z - q.z)))); expect(max(struck)).toBeCloseTo(BOARD.pegR, 6);
      expect(outward(g.body) + outward(g.pin)).toBe(0);
    }
  });
  it('runs the dividing lines at 45 degrees', () => { for (const d of dividerDirections()) expect(Math.abs(d.x)).toBeCloseTo(Math.abs(d.z), 9); });
  it('has the ditch and rail the physics expects, down to the table', () => {
    const v = verts(railGeometry(128)), d = verts(ditchGeometry(64));
    expect(RAIL_IN).toBeCloseTo(BOARD.surfaceR + BOARD.ditchWidth, 9); expect(max(v.map((q) => q.r))).toBeCloseTo(RAIL_OUT, 6);
    expect(max(v.map((q) => q.y))).toBeCloseTo(BOARD.railHeight, 6); expect(min(v.map((q) => q.y))).toBeCloseTo(BASE_Y, 6); expect(BASE_Y).toBe(-0.052);
    for (const q of d) expect(q.y).toBeCloseTo(DITCH_Y, 9);
    expect(min(v.map((q) => q.r))).toBeCloseTo(RAIL_IN, 6);
  });
  it('makes 32 x 10 mm discs centred on their origin', () => {
    const v = verts(discGeometry(64, 6)); expect(max(v.map((q) => q.r))).toBeCloseTo(DISC.r, 7); expect(max(v.map((q) => q.y))).toBeCloseTo(0.005, 7); expect(min(v.map((q) => q.y))).toBeCloseTo(-0.005, 7);
  });
  it('faces everything the right way', () => { for (const g of [surfaceGeometry(64), railGeometry(64), ditchGeometry(64), discGeometry(32, 4)]) expect(outward(g)).toBe(0); });
  it('lays the texture square to the board, undistorted', () => {
    const g = surfaceGeometry(64), uv = g.attributes.uv!.array;
    verts(g).forEach((q, i) => { if (q.y === 0 && q.r < BOARD.outerLineR) { expect((uv[i * 2]! - 0.5) * SURFACE_EXT).toBeCloseTo(q.x, 6); expect((uv[i * 2 + 1]! - 0.5) * SURFACE_EXT).toBeCloseTo(q.z, 6); } });
  });
  it('writes the shared line radii into the surface shader', () => {
    const s = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>' };
    surfaceMaterial(surfaceUniforms(), true).onBeforeCompile(s as never, null as never);
    for (const r of [BOARD.line15R, BOARD.line10R, BOARD.outerLineR]) expect(s.fragmentShader).toContain(`R - ${r}`);
    expect(s.fragmentShader).toContain(`HW = ${LINE_WIDTH / 2}`);
    expect(LINE_WIDTH).toBeLessThanOrEqual(IN / 8);                                    // regulation maximum
    expect(discMaterial(discUniforms(), true)).toBeTruthy();
  });
});
