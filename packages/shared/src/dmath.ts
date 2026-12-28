/**
 * Deterministic maths. IEEE-754 fixes the result of + - * / and Math.sqrt exactly, but not of Math.sin, Math.pow and friends, which differ in the
 * last bits between engines. Everything the simulation depends on is therefore built from the exact operations only.
 */
const PI_2 = Math.PI / 2;

function sinPoly(x: number): number {
  const q = x * x;
  let term = x, sum = x;
  for (let k = 1; k <= 9; k++) { term = (-term * q) / (2 * k * (2 * k + 1)); sum += term; }
  return sum;
}
function cosPoly(x: number): number {
  const q = x * x;
  let term = 1, sum = 1;
  for (let k = 1; k <= 9; k++) { term = (-term * q) / ((2 * k - 1) * (2 * k)); sum += term; }
  return sum;
}
/** [sin x, cos x] */
export function dsincos(x: number): [number, number] {
  const k = Math.round(x / PI_2);
  const y = x - k * PI_2;
  const s = sinPoly(y), c = cosPoly(y);
  switch (((k % 4) + 4) % 4) {
    case 0: return [s, c];
    case 1: return [c, -s];
    case 2: return [-s, -c];
    default: return [-c, s];
  }
}

/** Angle of (x, y), as Math.atan2(y, x). Halve the angle until it is small, then the series. */
export function datan2(y: number, x: number): number {
  const r = Math.sqrt(x * x + y * y);
  if (r === 0) return 0;
  if (x < 0) return (y < 0 ? -Math.PI : Math.PI) + datan2(-y, -x);
  let t = y / (r + x);
  for (let k = 0; k < 3; k++) t = t / (1 + Math.sqrt(1 + t * t));
  const q = t * t;
  let term = t, sum = t;
  for (let k = 3; k <= 21; k += 2) { term = -term * q; sum += term / k; }
  return 16 * sum;
}

/** x^p for x >= 0, by square-root range reduction and series. Relative error about 1e-13. */
export function dpow(x: number, p: number): number {
  if (!(x > 0)) return 0;
  let y = x, k = 1;
  while (y < 0.9 || y > 1.1) { y = Math.sqrt(y); k *= 2; }
  const z = (y - 1) / (y + 1), z2 = z * z;
  let t = z, ln = 0;
  for (let i = 1; i <= 21; i += 2) { ln += t / i; t *= z2; }
  let e = 2 * ln * k * p, m = 0;
  while (e > 0.5 || e < -0.5) { e /= 2; m++; }
  let term = 1, sum = 1;
  for (let i = 1; i <= 16; i++) { term = (term * e) / i; sum += term; }
  for (; m > 0; m--) sum *= sum;
  return sum;
}

/** Round to a decimal grid; never returns -0. */
export function grid(v: number, perUnit: number): number { return Math.round(v * perUnit) / perUnit + 0; }
export function clamp(v: number, lo: number, hi: number): number { return v < lo ? lo : v > hi ? hi : v; }
/** NaN, infinities and non-numbers become 0. */
export function finite(v: unknown): number { return typeof v === 'number' && Number.isFinite(v) ? v : 0; }
