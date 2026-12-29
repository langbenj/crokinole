/**
 * Board, peg and disc geometry, built straight from the shared constants. Metres. Nothing here may rotate or rescale the board.
 * Angles run from +z towards +x, the same way as BOARD.pegPhase.
 */
import { BufferAttribute, BufferGeometry, InstancedBufferGeometry } from 'three';
import { BOARD, DISC } from '@crok/shared';

export const BASE_Y = -0.052;                                       // table top
export const DITCH_Y = -BOARD.ditchDepth;
export const RAIL_IN = BOARD.surfaceR + BOARD.ditchWidth;
export const RAIL_OUT = RAIL_IN + BOARD.railWidth;
/** Side of the square the surface textures cover, and profile length the rail textures cover (tools/blender/board). */
export const SURFACE_EXT = 0.7044;
export const RAIL_V = 0.14;
/** Drawn width of the regulation lines: centred on the exact radii, wider than BOARD.lineWidth so they carry to the far side (1/8 in is allowed). */
export const LINE_WIDTH = 0.0024;
export const EDGE_ROUND = 0.0016;
/** The lip of the hole is rounded over this far, and the turner's tool left this much of a cove round its floor. */
export const HOLE_CHAMFER = 0.00095, HOLE_COVE = 0.0008;

/** Centres of the pegs, index as in SimEvent.b. */
export const pegPositions = () => Array.from({ length: BOARD.pegCount }, (_, i) => {
  const a = BOARD.pegPhase + (i * 2 * Math.PI) / BOARD.pegCount;
  return { x: Math.sin(a) * BOARD.line15R, z: Math.cos(a) * BOARD.line15R };
});

/** Unit directions of the four dividing lines. They run from line10R to outerLineR only. */
export const dividerDirections = () => [0, 1, 2, 3].map((i) => {
  const a = Math.PI / 4 + (i * Math.PI) / 2;
  return { x: Math.sin(a), z: Math.cos(a) };
});

type P = [r: number, y: number];
type Radius = (r: number, theta: number, row: number) => number;

export function arc(cr: number, cy: number, r: number, from: number, to: number, n: number, ry = r): P[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / n;
    return [cr + r * Math.cos(t), cy + ry * Math.sin(t)] as P;
  });
}

interface Loft { paths: P[][]; segs: number; uv?: (r: number, y: number, theta: number, s: number) => [number, number]; radius?: Radius; at?: { x: number; z: number }; attrs?: (r: number, y: number) => number }

/** Sweeps smooth profile pieces round the y axis; pieces meet in hard edges. Going outwards along the top faces up. */
export function loft(o: Loft): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], ao: number[] = [];
  const at = o.at ?? { x: 0, z: 0 }, rad: Radius = o.radius ?? ((r) => r);
  let row0 = 0, s = 0, base = 0;
  for (const path of o.paths) {
    const n = path.length, W = o.segs + 1;
    for (let i = 0; i < n; i++, row0++) {
      const [r, y] = path[i]!;
      if (i) s += Math.hypot(r - path[i - 1]![0], y - path[i - 1]![1]);
      const a = path[Math.max(0, i - 1)]!, b = path[Math.min(n - 1, i + 1)]!;
      for (let j = 0; j < W; j++) {
        const t = (j / o.segs) * Math.PI * 2, sn = j === o.segs ? 0 : Math.sin(t), cs = j === o.segs ? 1 : Math.cos(t);
        const R = rad(r, t, row0), Ra = rad(a[0], t, row0), Rb = rad(b[0], t, row0), e = 1e-3;
        const dR = r > 0 ? (rad(r, t + e, row0) - rad(r, t - e, row0)) / (2 * e) / Math.max(R, 1e-9) : 0;
        // tangents: along the profile (dr, dy) and round it
        let nr = -(b[1] - a[1]), ny = Rb - Ra, nt = -dR * nr;
        const l = Math.hypot(nr, ny, nt) || 1; nr /= l; ny /= l; nt /= l;
        pos.push(at.x + R * sn, y, at.z + R * cs);
        nor.push(nr * sn + nt * cs, ny, nr * cs - nt * sn);
        const q = o.uv ? o.uv(r, y, t, s) : [j / o.segs, s]; uv.push(q[0]!, q[1]!);
        ao.push(o.attrs ? o.attrs(r, y) : 1);
        if (i < n - 1 && j < o.segs) {
          const k = base + i * W + j;
          if (path[i]![0] > 1e-7) idx.push(k, k + W, k + 1);
          if (path[i + 1]![0] > 1e-7) idx.push(k + 1, k + W, k + W + 1);
        }
      }
    }
    base += n * W;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('aData', new BufferAttribute(new Float32Array(ao), 1));
  g.setIndex(idx);
  return g;
}

export function merge(list: BufferGeometry[]): BufferGeometry {
  const g = new BufferGeometry(), idx: number[] = [];
  let off = 0;
  for (const l of list) { for (const i of l.index!.array) idx.push(i + off); off += l.attributes.position!.count; }
  for (const k of ['position', 'normal', 'uv', 'aData']) {
    const size = list[0]!.attributes[k]!.itemSize, out = new Float32Array(off * size);
    let p = 0; for (const l of list) { out.set(l.attributes[k]!.array, p); p += l.attributes[k]!.array.length; }
    g.setAttribute(k, new BufferAttribute(out, size));
  }
  g.setIndex(idx); list.forEach((l) => l.dispose());
  return g;
}

/** Playing surface with its bored hole and rounded edge, one mesh. Texture is a plan view that carries on down the walls. */
export function surfaceGeometry(segs: number): BufferGeometry {
  const { surfaceR: R, holeR: H, holeDepth: D } = BOARD, e = EDGE_ROUND, c = HOLE_CHAMFER, v = HOLE_COVE;
  return loft({
    segs,
    paths: [
      [[0, -D], [H * 0.6, -D], [H - v, -D]],
      [[H - v, -D + 1e-6], ...arc(H - v, -D + v, v, -Math.PI / 2, 0, 4).slice(1), [H, -D * 0.5], ...arc(H + c, -c, c, Math.PI, Math.PI / 2, 7)],
      [[H + c, 0], [0.05, 0], [BOARD.line15R, 0], [BOARD.line10R, 0], [BOARD.outerLineR, 0], [R - e, 0],
        ...arc(R - e, -e, e, Math.PI / 2, 0, 6).slice(1), [R, DITCH_Y * 0.5], [R, DITCH_Y]],
    ],
    uv: (r, y, t) => {
      if (y <= -D && r < H) return [0.31 + (r * Math.cos(t)) / SURFACE_EXT, 0.37 + (r * Math.sin(t)) / SURFACE_EXT];     // the floor is a separate piece, grain crossed
      const q = r > BOARD.outerLineR ? r - y : y > -D ? r + y : r;
      return [0.5 + (q * Math.sin(t)) / SURFACE_EXT, 0.5 + (q * Math.cos(t)) / SURFACE_EXT];
    },
  });
}

/** Same curve as rail_profile() in build_textures.py. */
export function railProfile(): P[] {
  const w = BOARD.railWidth, h = BOARD.railHeight;
  return [[RAIL_IN, DITCH_Y],
    ...arc(RAIL_IN + 0.007, h - 0.006, 0.007, Math.PI, Math.PI / 2, 8, 0.006),
    ...arc(RAIL_IN + w - 0.008, h - 0.008, 0.008, Math.PI / 2, 0, 8),
    ...arc(RAIL_IN + w - 0.003, BASE_Y + 0.003, 0.003, 0, -Math.PI / 2, 4)];
}
const railU = (t: number) => (t * 3) / (Math.PI * 2) + 0.125;       // joints at 15 degrees, never on a player's centre line
export const railGeometry = (segs: number) => loft({ segs, paths: [railProfile()], uv: (_r, _y, t, s) => [railU(t), s / RAIL_V] });

export function ditchGeometry(segs: number): BufferGeometry {
  return loft({ segs, paths: [[[BOARD.surfaceR - 0.001, DITCH_Y], [BOARD.surfaceR + BOARD.ditchWidth / 2, DITCH_Y], [RAIL_IN + 0.0005, DITCH_Y]]],
    uv: (r, _y, t) => [railU(t) + 1 / 12, (0.062 + (r - BOARD.surfaceR)) / RAIL_V] });
}

const HEAD = 0.0040, SLEEVE = 0.0122;
const hex = (across: number, t: number) => across / Math.cos((((t % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3)) - Math.PI / 6);

/** Rubber sleeves over button-head cap screws (kind 'sleeve'), or solid turned posts (kind 'post'), or those with a cap of another colour ('capped'). aData = 1 on odd pegs. */
export function pegGeometry(kind: 'sleeve' | 'post' | 'capped', segs: number): { body: BufferGeometry; pin: BufferGeometry } {
  const R = BOARD.pegR, T = BOARD.pegHeight, body: BufferGeometry[] = [], pin: BufferGeometry[] = [];
  pegPositions().forEach((at, i) => {
    const alt = () => i % 2;
    if (kind === 'sleeve') {
      body.push(loft({ segs, at, attrs: alt, paths: [[[HEAD - 0.0010, SLEEVE - 0.0003], [R - 0.0009, SLEEVE],
        ...arc(R - 0.0009, SLEEVE - 0.0009, 0.0009, Math.PI / 2, 0, 4).slice(1), [R, SLEEVE * 0.5], [R, 0.0018], [R - 0.00025, 0.0014], [R - 0.00025, 0.0011], [R, 0.0007], [R, 0]]] }));
      const key = 0.00125, wall = T - 0.0024, spin = i * 1.7;
      const dome: P[] = [...arc(HEAD - 0.0020, T - 0.0020, 0.0020, Math.PI / 2, 0, 6), [HEAD, T - 0.0040], ...arc(HEAD - 0.0005, SLEEVE + 0.0007, 0.0005, 0, -Math.PI / 2, 3), [HEAD - 0.0014, SLEEVE - 0.0002]];
      pin.push(loft({ segs, at, attrs: alt, radius: (r, t) => (r === key ? hex(key, t + spin) : r),
        paths: [[[0, wall], [key, wall]], [[key, wall], [key, T - 0.0002]], [[key, T - 0.0002], ...dome]] }));
    } else {
      const p: P[] = [[0, T], [R * 0.45, T - 0.00012], ...arc(R - 0.0016, T - 0.0017, 0.0016, Math.PI / 2, 0, 6), [R - 0.0001, T - 0.0030]];
      const neck: P[] = [[R - 0.0001, T - 0.0030], [R - 0.0009, T - 0.0036], [R - 0.0009, T - 0.0042], [R, T - 0.0048]];
      const cap = kind === 'capped'; body.push(loft({ segs, at, attrs: alt, paths: [...(cap ? [] : [p]), neck, [[R, T - 0.0048], [R, 0.0085], [R, 0.0012]]] })); if (cap) pin.push(loft({ segs, at, attrs: alt, paths: [p] })); // its top is of the second stuff, like the washer
      pin.push(loft({ segs, at, attrs: alt, paths: [[[R - 0.0003, 0.0012], ...arc(R - 0.0001, 0.0006, 0.0006, Math.PI / 2, -Math.PI / 2, 6), [R - 0.0004, 0]]] }));      // rubber washer
    }
  });
  return { body: merge(body), pin: merge(pin) };
}

/** A turned disc: flat field, shallow bead groove, rolled edge. */
export function discGeometry(segs: number, edge: number): BufferGeometry {
  const R = DISC.r, h = DISC.h / 2, e = 0.0022, g = 0.0117;
  const face: P[] = [[0, h], [0.006, h], [g - 0.0005, h], [g - 0.0002, h - 0.00013], [g + 0.0002, h - 0.00013], [g + 0.0005, h], [R - e, h]];
  const half = [...face, ...arc(R - e, h - e, e, Math.PI / 2, 0, edge).slice(1)];
  return loft({ segs, paths: [[...half, ...half.map(([r, y]) => [r, -y] as P).reverse()]] });
}
export const DISC_GROOVE = 0.0117;
/** Flat squares for the shadows of discs beside the board, one per instance; the shader puts them in place. */
export function lowGeometry(half: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-half, 0, -half, -half, 0, half, half, 0, half, half, 0, -half]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g;
}

export const triangles = (g: BufferGeometry) => g.index!.count / 3;
