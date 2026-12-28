import { dsincos } from './dmath.ts';

/**
 * Coulomb friction of a flat ring that slides and spins at once.
 *
 * Every patch of the ring feels friction opposite to ITS OWN velocity, so a spinning disc spends part of its friction on the spin and slides
 * further (Farkas, Bartels, Unger, Wolf, Phys. Rev. Lett. 90, 248302, 2003). For uniform pressure over inner..outer (inner given as a fraction
 * of the outer radius Ro), with s = v / (v + |w| Ro):
 *     F = mu m g * force(s)          against the velocity
 *     T = mu m g Ro * torque(s)      against the spin
 * force(1) = 1, torque(1) = 0 (pure slide); force(0) = 0, torque(0) = mean radius / Ro (pure spin).
 */
export function frictionIntegral(s: number, inner: number, rings: number, angles: number): [number, number] {
  return integrate(s, inner, rings, halfCircle(angles));
}
type Pairs = ReadonlyArray<readonly [number, number]>;
function halfCircle(n: number): Pairs {
  const out: Array<[number, number]> = [];
  for (let j = 0; j < n; j++) out.push(dsincos((Math.PI * (j + 0.5)) / n));
  return out;
}
function integrate(s: number, inner: number, rings: number, sc: Pairs): [number, number] {
  const u = 1 - s, angles = sc.length;
  let f = 0, g = 0, area = 0;
  for (let i = 0; i < rings; i++) {
    const q = inner + ((1 - inner) * (i + 0.5)) / rings;
    let rf = 0, rg = 0;
    for (let j = 0; j < angles; j++) {
      const p = sc[j]!, a = s + u * q * p[1], b = u * q * p[0];
      const len = Math.sqrt(a * a + b * b);
      if (len < 1e-14) continue;
      rf += a / len;
      rg += (q * (u * q + s * p[1])) / len;
    }
    f += (q * rf) / angles; g += (q * rg) / angles; area += q;
  }
  return [f / area, g / area];
}

const N = 512;
export interface FrictionTable { f: Float64Array; g: Float64Array }

export function buildFrictionTable(inner: number): FrictionTable {
  const sc = halfCircle(72);
  const f = new Float64Array(N + 2), g = new Float64Array(N + 2);
  for (let k = 0; k <= N; k++) { const r = integrate(k / N, inner, 20, sc); f[k] = r[0]; g[k] = r[1]; }
  f[0] = 0; f[N] = 1; g[N] = 0; f[N + 1] = 1; g[N + 1] = 0;
  return { f, g };
}

export function lookup(tab: Float64Array, s: number): number {
  const x = s * N, i = x | 0;
  const a = tab[i]!;
  return a + (tab[i + 1]! - a) * (x - i);
}
