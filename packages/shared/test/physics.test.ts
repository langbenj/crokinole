import { describe, expect, test } from 'vitest';
import {
  BOARD, DISC, HOLE_TIP_R, PEGS, PHYS, PLACE_MAX, SHOT, clampPlace, firstContact, nearestFreePlace, placePosition, powerToSpeed, resolveShot, shotVelocity,
  simulate, simulateWith, speedToPower, type Body, type Disc, type Seat, type SimResult,
} from '../src/index.ts';
import { datan2, dpow, dsincos } from '../src/dmath.ts';
import { buildFrictionTable, frictionIntegral, lookup } from '../src/friction.ts';
import { deg, gauss, lcg, randomBoard, run, until } from './util.ts';

const R = DISC.r, D = 2 * R, L = BOARD.outerLineR, MUG = PHYS.mu * PHYS.g;
const shoot = (speed: number, aim = 0, board: Disc[] = [], place = 0): SimResult => simulate(board, 0, { place, aim, power: speedToPower(speed) }, 99);
const energy = (b: Iterable<Body>): number => { let e = 0; for (const q of b) e += 0.5 * (q.vx ** 2 + q.vz ** 2) + 0.25 * R * R * q.w ** 2; return e; };
/** Momentum and angular momentum about the origin, per unit mass. */
const moment = (b: Iterable<Body>): [number, number, number] => { let x = 0, z = 0, l = 0; for (const q of b) { x += q.vx; z += q.vz; l += q.z * q.vx - q.x * q.vz + 0.5 * R * R * q.w; } return [x, z, l]; };
const FAR = 0.22; // an empty stretch of board away from hole and pegs

describe('own maths', () => {
  test('sin, cos and pow agree with the library', () => {
    for (let x = -7; x < 7; x += 0.0137) { const [s, c] = dsincos(x); expect(Math.abs(s - Math.sin(x))).toBeLessThan(1e-14); expect(Math.abs(c - Math.cos(x))).toBeLessThan(1e-14); }
    for (let x = 0.001; x <= 1; x += 0.0073) for (const p of [1.6, 0.625, 2.5]) expect(Math.abs(dpow(x, p) / x ** p - 1)).toBeLessThan(1e-12);
    for (let a = -3.14; a < 3.14; a += 0.0171) expect(Math.abs(datan2(2 * Math.sin(a), 2 * Math.cos(a)) - a)).toBeLessThan(1e-14);
    expect(dpow(0, 1.6)).toBe(0); expect(dpow(1, 1.6)).toBeCloseTo(1, 14);
  });
});

describe('sliding and spinning', () => {
  test('friction table matches a fine numeric integral', () => {
    const inner = PHYS.ringInner / PHYS.ringOuter, tab = buildFrictionTable(inner);
    for (let s = 0.013; s < 1; s += 0.0277) {
      const [f, g] = frictionIntegral(s, inner, 160, 1440);
      expect(Math.abs(lookup(tab.f, s) - f)).toBeLessThan(2e-3); expect(Math.abs(lookup(tab.g, s) - g)).toBeLessThan(2e-3);
    }
  });
  test('without spin the disc stops after v^2 / 2 mu g', () => {
    for (const v of [0.5, 0.7, 1]) { const r = shoot(v); expect(L - r.rest[0]!.z).toBeCloseTo((v * v) / (2 * MUG), 4); expect(r.rest[0]!.x).toBe(0); }
  });
  test('about 1.15 m/s just reaches the centre', () => { expect(Math.sqrt(2 * MUG * L)).toBeCloseTo(1.15, 2); });
  test('a spinning disc slides further, more so with more spin, against an independent integration', () => {
    const slide = (w: number) => { const r = run([{ id: 1, x: -0.1, z: FAR, vx: 0.8, w }]); return r.rest[0]!.x + 0.1; };
    // Independent fourth-order integration of the same law with the integral itself.
    const ref = (v: number, w: number): number => {
      const inner = PHYS.ringInner / PHYS.ringOuter, Ro = PHYS.ringOuter;
      const d = (a: number, b: number): [number, number] => { const [f, g] = frictionIntegral(a / (a + b * Ro), inner, 12, 90); return [-MUG * f, (-MUG * g * Ro * 2) / (R * R)]; };
      let x = 0; const h = 1 / 4000;
      while (v > 0.002 && w >= 0) {
        const k1 = d(v, w), k2 = d(v + (h / 2) * k1[0], w + (h / 2) * k1[1]), k3 = d(v + (h / 2) * k2[0], w + (h / 2) * k2[1]), k4 = d(v + h * k3[0], Math.max(0, w + h * k3[1]));
        const v1 = v + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); x += (h * (v + v1)) / 2; v = v1; w = Math.max(0, w + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]));
      }
      return x;
    };
    const d0 = slide(0), d40 = slide(40), d80 = slide(80);
    expect(d40).toBeGreaterThan(d0 * 1.03); expect(d80).toBeGreaterThan(d40 * 1.05);
    expect(d40).toBeCloseTo(ref(0.8, 40), 4); expect(d80).toBeCloseTo(ref(0.8, 80), 4);
    expect(slide(-80)).toBeCloseTo(d80, 6);
  });
  test('slide and spin stop together', () => {
    let v = 0, w = 0, tv = 0, tw = 0;
    run([{ id: 1, x: -0.1, z: FAR, vx: 0.7, w: 45 }], { dt: 1 / 3840, record: false, probe: (t, b) => { v = b[0]!.vx; w = b[0]!.w; if (v > 0) tv = t; if (w !== 0) tw = t; } });
    expect(v).toBe(0); expect(w).toBe(0); expect(Math.abs(tv - tw)).toBeLessThan(0.002);
  });
});

describe('disc on disc', () => {
  const ideal = { discE: 1, discMu: 0, mu: 0 };
  const cutShot = (cut: number, v: number, opt = {}, w = 0) => {
    // Object disc at (0, FAR); striker comes along +x with contact normal `cut` radians off its path.
    const x = -D * Math.cos(cut), z = FAR - D * Math.sin(cut), back = 0.02;
    return until([{ id: 1, x: x - back, z, vx: v, w }, { id: 2, x: 0, z: FAR }], (b) => b[1]!.vx !== 0 || b[1]!.vz !== 0, { ...opt });
  };
  test('elastic, frictionless: the two leave at 90 degrees, cut angle exact at every speed', () => {
    for (const v of [0.4, 1.3, 4.5]) for (const cut of [0.1, 0.5, 0.9, 1.3]) {
      const m = cutShot(cut, v, { ideal }), a = m.get(1)!, b = m.get(2)!;
      expect(Math.abs(a.vx * b.vx + a.vz * b.vz) / (v * v)).toBeLessThan(1e-7);
      expect(Math.atan2(b.vz, b.vx)).toBeCloseTo(cut, 6);
      expect(Math.hypot(b.vx, b.vz)).toBeCloseTo(v * Math.cos(cut), 6);
      expect(energy(m.values())).toBeCloseTo(0.5 * v * v, 9);
    }
  });
  test('momentum and angular momentum are kept, energy never grows', () => {
    for (const w of [-70, 0, 70]) for (const cut of [-1.2, -0.4, 0, 0.7]) {
      const v = 2, m0 = until([{ id: 1, x: -D * Math.cos(cut) - 0.02, z: FAR - D * Math.sin(cut), vx: v, w }, { id: 2, x: 0, z: FAR }], () => true, { ideal: { mu: 0 } });
      const m1 = cutShot(cut, v, { ideal: { mu: 0 } }, w), p0 = moment(m0.values()), p1 = moment(m1.values());
      for (let k = 0; k < 3; k++) expect(p1[k]!).toBeCloseTo(p0[k]!, 9);
      expect(energy(m1.values())).toBeLessThan(energy(m0.values()));
    }
  });
  test('restitution is 0.8 to 0.9 and falls with speed', () => {
    let last = 1;
    for (const v of [0.2, 0.6, 1.5, 3, 4.5]) {
      const m = cutShot(0, v, { ideal: { mu: 0 } }), e = (m.get(2)!.vx - m.get(1)!.vx) / v;
      expect(e).toBeLessThan(last); expect(e).toBeGreaterThan(0.78); expect(e).toBeLessThan(0.9); last = e;
    }
  });
  test('throw and spin transfer', () => {
    // A straight hit with spin throws the object disc sideways and spins it the other way.
    const m = cutShot(0, 1.5, { ideal: { mu: 0 } }, 60), b = m.get(2)!, a = m.get(1)!;
    expect(b.w).toBeLessThan(-1); expect(a.w).toBeLessThan(60);
    const thrown = Math.abs(deg(Math.atan2(b.vz, b.vx)));
    expect(thrown).toBeGreaterThan(1); expect(thrown).toBeLessThan(deg(Math.atan(PHYS.discMu)) + 0.1);
    // A cut without spin throws it off the line of centres, by at most the friction angle.
    const c = cutShot(0.6, 1.5, { ideal: { mu: 0 } }).get(2)!, off = 0.6 - Math.atan2(c.vz, c.vx);
    expect(off).toBeGreaterThan(0.01); expect(off).toBeLessThanOrEqual(Math.atan(PHYS.discMu) + 1e-9);
  });
  test('Newton\'s cradle: one in, one out', () => {
    const row = [0, 1, 2, 3].map((k) => ({ id: 2 + k, x: k * D, z: FAR }));
    const m = until([{ id: 1, x: -D - 0.02, z: FAR, vx: 1 }, ...row], (b) => b[4]!.vx > 0, { ideal });
    expect(m.get(5)!.vx).toBeCloseTo(1, 9);
    for (const k of [1, 2, 3, 4]) expect(Math.abs(m.get(k)!.vx)).toBeLessThan(1e-9);
  });
  test('a symmetric break stays symmetric and elastic energy is kept', () => {
    const h = D * Math.sqrt(0.75);
    const bodies = [{ id: 1, x: -0.02 - h, z: FAR, vx: 2 }, { id: 2, x: 0, z: FAR + R }, { id: 3, x: 0, z: FAR - R }];
    const m = until(bodies, (b) => b[1]!.vx > 0, { ideal }), a = m.get(1)!, b = m.get(2)!, c = m.get(3)!;
    expect(b.vx).toBeCloseTo(c.vx, 9); expect(b.vz).toBeCloseTo(-c.vz, 9); expect(Math.abs(a.vz)).toBeLessThan(1e-9);
    expect(energy(m.values())).toBeCloseTo(2, 9);
    const n = until([bodies[0]!, bodies[2]!, bodies[1]!], (q) => q[1]!.vx > 0, { ideal });
    for (const k of [1, 2, 3]) expect(n.get(k)!.vx).toBeCloseTo(m.get(k)!.vx, 9);
  });
});

describe('pegs', () => {
  const peg = PEGS[1]!;
  const hit = (b: number, v: number) => until([{ id: 1, x: peg.x + 0.05, z: peg.z + b, vx: -v }], (q) => q[0]!.vz !== 0 || q[0]!.vx > 0, { ideal: { mu: 0 } }).get(1)!;
  test('rubber: rebound 0.6 to 0.7, falling with speed', () => {
    let last = 1;
    for (const v of [0.3, 1, 2.5, 4.5]) { const e = hit(0, v).vx / v; expect(e).toBeGreaterThan(0.6 - 1e-3); expect(e).toBeLessThan(0.7); expect(e).toBeLessThan(last); last = e; }
  });
  test('a glancing hit turns the disc, and grips more than wood does', () => {
    const q = hit(0.012, 1.5);
    expect(Math.abs(q.w)).toBeGreaterThan(20);
    expect(energy([q])).toBeLessThan(0.5 * 1.5 ** 2);
    expect(PHYS.pegMu).toBeGreaterThan(PHYS.discMu * 2);
  });
});

describe('no tunnelling', () => {
  test('at full speed every aimed disc and peg is hit, however thin the contact', () => {
    const rnd = lcg(11);
    for (let k = 0; k < 400; k++) {
      const board = randomBoard(5, rnd), shot = { place: (rnd() * 2 - 1) * PLACE_MAX, aim: (rnd() - 0.5) * 0.9, power: 1 };
      const place = nearestFreePlace(board, 0, shot.place), want = firstContact(board, 0, place, shot.aim);
      const got = simulate(board, 0, { ...shot, place }, 99).events.find((e) => e.a === 99 || e.b === 99);
      if (want.kind === 'none') { expect(got === undefined || !['disc', 'peg'].includes(got.kind)).toBe(true); continue; }
      // The hole may take a hand first; otherwise the first thing touched is the predicted one.
      if (got?.kind === 'rim') continue;
      expect(got?.kind).toBe(want.kind);
      expect(got!.kind === 'peg' ? got!.b : got!.a === 99 ? got!.b : got!.a).toBe(want.id);
    }
  });
  test('event speed is the true closing speed', () => {
    const r = shoot(2, 0, [{ id: 1, owner: 1, x: 0, z: 0.2 }]), e = r.events[0]!;
    expect(e.kind).toBe('disc'); expect(e.speed).toBeCloseTo(Math.sqrt(4 - 2 * MUG * (L - 0.2 - D)), 4);
    expect(e.z).toBeCloseTo(0.2 + R, 4);
  });
});

describe('the 20 hole', () => {
  const pass = (b: number, v: number, w = 0) => run([{ id: 1, x: b, z: 0.04, vz: -Math.sqrt(v * v + 2 * MUG * 0.04), w }], { record: false });
  /** Fastest sinking speed at an offset. */
  const limit = (b: number): number => { let last = 0; for (let v = 0.05; v < 1.4; v += 0.02) if (pass(b, v).sunk.length) last = v; return last; };
  test('dead centre sinks up to about 0.9 m/s, not much above', () => {
    for (let v = 0.05; v < 0.84; v += 0.05) expect(pass(0, v).sunk).toEqual([1]);
    const top = limit(0); expect(top).toBeGreaterThan(0.82); expect(top).toBeLessThan(0.98);
  });
  test('off centre needs slower', () => {
    const l = [0, 0.001, 0.002, 0.003, 0.005, 0.008].map(limit);
    for (let k = 1; k < l.length; k++) expect(l[k]!).toBeLessThan(l[k - 1]! + 0.03);
    expect(l[3]!).toBeLessThan(0.6); expect(l[5]!).toBeLessThan(0.35); expect(l[5]!).toBeGreaterThan(0.05);
  });
  test('support is lost on the line through the bridging points, inside the lip', () => {
    const lip = BOARD.holeR + PHYS.lipRound, flat = R - PHYS.discRound;
    expect(HOLE_TIP_R).toBeCloseTo(Math.sqrt(lip * lip - flat * flat), 12);
    expect(run([{ id: 1, x: HOLE_TIP_R - 1e-4, z: 0 }]).sunk).toEqual([1]);
    expect(run([{ id: 1, x: HOLE_TIP_R + 1e-4, z: 0 }]).rest).toHaveLength(1);
  });
  test('a disc nudged slowly over it falls, and lies flat on the bottom', () => {
    const r = run([{ id: 1, x: HOLE_TIP_R + 0.002, z: 0, vx: -0.13 }]);
    expect(r.sunk).toEqual([1]);
    const l = r.trajectory.lift![1]!;
    expect(l.at(-3)).toBeCloseTo(-BOARD.holeDepth, 5); expect(l.at(-2)).toBe(0); expect(l.at(-1)).toBe(0);
    expect(r.events.some((e) => e.kind === 'hole')).toBe(true);
  });
  test('too fast: the far lip slows it; off centre it also turns it aside', () => {
    const out = (b: number, v: number) => until([{ id: 1, x: b, z: 0.03, vz: -v }], (q) => q[0]!.z < -0.02 && q[0]!.mode === 0, { ideal: { mu: 0 } }).get(1)!;
    const straight = out(0, 1.2); expect(-straight.vz).toBeLessThan(1); expect(-straight.vz).toBeGreaterThan(0.1); expect(Math.abs(straight.vx)).toBeLessThan(1e-6);
    const side = out(0.003, 1); expect(Math.hypot(side.vx, side.vz)).toBeLessThan(0.95); expect(Math.abs(side.vx)).toBeGreaterThan(0.005);
    expect(pass(0, 1.2).events.some((e) => e.kind === 'rim')).toBe(true);
  });
  test('a disc that partly drops in is turned toward the hole by as much as it has dropped; one that skims over goes straight', () => {
    const pass2 = (b: number, v: number) => { let low = 0; const q = until([{ id: 1, x: b, z: 0.03, vz: -v }], (k) => { low = Math.max(low, Math.hypot(k[0]!.tx, k[0]!.tz) * R - k[0]!.y); return Math.hypot(k[0]!.x, k[0]!.z) > 0.05 && k[0]!.z < 0; }, { ideal: { mu: 0 } }).get(1)!; return { low: low * 1000, turn: (Math.atan2(-q.vx, -q.vz) * 180) / Math.PI }; };
    for (const b of [0.003, 0.004, 0.005, 0.006]) {
      const all = [0.9, 1.1, 1.4, 1.8, 2.5].map((v) => pass2(b, v)); for (const q of all) { if (q.low > 0.2) expect(q.turn).toBeGreaterThan(q.low * 2); expect(q.turn).toBeLessThan(q.low * 9 + 0.5); }
      for (let i = 1; i < all.length; i++) { expect(all[i]!.low).toBeLessThan(all[i - 1]!.low); expect(all[i]!.turn).toBeLessThan(all[i - 1]!.turn); }
      expect(pass2(-b, 1.1).turn).toBeCloseTo(-all[1]!.turn, 2);
    }
    expect(Math.abs(pass2(0.0095, 0.7).turn)).toBeLessThan(1e-6);
  });
  test('a fast disc hops a little over the lip: it is not thrown up, does not cross the ditch in the air and does not sink into the wood', () => {
    for (let v = 1; v <= 4.5; v += 0.25) for (let k = 0; k < 8; k++) {
      let high = 0, deep = 0;
      const r = run([{ id: 1, x: k * 0.0006 + 1e-6, z: 0.03, vz: -v }], { probe: (_t, q) => {
        const d = q[0]!; if (d.mode !== 1) return;
        high = Math.max(high, d.y);
        for (let a = 0; a < 6.28; a += 0.17) {
          const sx = (R - PHYS.discRound) * Math.cos(a), sz = (R - PHYS.discRound) * Math.sin(a);
          if (Math.hypot(d.x + sx, d.z + sz) > BOARD.holeR + 0.001) deep = Math.min(deep, d.y + d.tx * sx + d.tz * sz);
        }
      } });
      expect(high).toBeLessThan(v > 2.5 ? 0.006 : 0.02); expect(deep).toBeGreaterThan(-2e-4);
      const t = r.trajectory.discs[1]!;
      for (let i = 0; i < t.length; i += 3) expect(Math.hypot(t[i]!, t[i + 1]!)).toBeLessThan(BOARD.surfaceR + BOARD.ditchWidth);
    }
  });
  test('a disc still in the air when it reaches the edge falls into the ditch from where it is', () => {
    let last = 0, step = 0, seen = false;
    // Kick a disc that is over the hole upward, so that it is certainly still flying at the edge.
    const r = run([{ id: 1, x: 0, z: 0, vx: 2 }], { probe: (t, q) => {
      const d = q[0]!; if (t < 0.003) { d.vy = 0.9; d.y = 0.002; return; }
      if (d.mode === 2 && !seen) { seen = true; step = Math.abs(d.y - last); }
      last = d.y;
    } });
    expect(seen).toBe(true); expect(step).toBeLessThan(0.004); expect(r.ditched).toEqual([1]);
    expect(Math.hypot(r.trajectory.discs[1]!.at(-3)!, r.trajectory.discs[1]!.at(-2)!)).toBeLessThan(BOARD.surfaceR + BOARD.ditchWidth);
    expect(r.trajectory.lift![1]!.at(-3)).toBeCloseTo(-BOARD.ditchDepth, 5);
  });
  test('nothing hangs half in, whatever the approach', () => {
    const rnd = lcg(3);
    for (let k = 0; k < 1500; k++) {
      const r = pass((rnd() - 0.5) * 0.034, rnd() * 1.4, (rnd() - 0.5) * 100);
      expect(r.duration).toBeLessThan(4);
      for (const d of r.rest) expect(Math.hypot(d.x, d.z)).toBeGreaterThan(HOLE_TIP_R - 2e-5);
    }
  });
  test('lip-outs do not depend on the step either', () => {
    const rnd = lcg(14), diff: number[] = []; let flips = 0;
    for (let k = 0; k < 150; k++) {
      const s = { place: 0, aim: 0.0105 * gauss(rnd), power: speedToPower(1.27 * (1 + 0.05 * gauss(rnd))) };
      const a = simulateWith([], 0, s, 1, { record: false }), b = simulateWith([], 0, s, 1, { record: false, dt: PHYS.dt / 4 });
      if (a.sunk.length !== b.sunk.length) flips++; else if (a.rest[0] && b.rest[0]) diff.push(Math.hypot(a.rest[0].x - b.rest[0].x, a.rest[0].z - b.rest[0].z));
    }
    diff.sort((a, b) => a - b);
    expect(flips).toBeLessThanOrEqual(4); expect(diff[diff.length >> 1]!).toBeLessThan(1e-3); expect(diff[Math.floor(diff.length * 0.9)]!).toBeLessThan(5e-3);
  });
  test('a disc that hits one already in the hole is stopped by it and does not dig it out', () => {
    const rnd = lcg(8);
    for (let k = 0; k < 40; k++) {
      const v = 0.3 + 3 * rnd(), r = run([{ id: 1, x: 0, z: 0 }, { id: 2, x: (rnd() - 0.5) * 0.03, z: 0.15, vz: -v }], { record: false });
      expect(r.sunk).toEqual([1]);
    }
  });
});

describe('edge, ditch and the outer line', () => {
  test('a disc whose centre leaves the surface ends flat in the ditch, clear of board and rail', () => {
    const rnd = lcg(5);
    for (let k = 0; k < 150; k++) {
      const a = rnd() * 6.28, turn = (rnd() - 0.5) * 2, v = 0.1 + rnd() * 4, d = 0.32;
      const r = run([{ id: 1, x: d * Math.sin(a), z: d * Math.cos(a), vx: Math.sqrt(v * v + 0.1) * Math.sin(a + turn), vz: Math.sqrt(v * v + 0.1) * Math.cos(a + turn), w: (rnd() - 0.5) * 100 }]);
      if (!r.events.some((e) => e.kind === 'ditch')) continue;
      expect(r.ditched).toEqual([1]); expect(r.duration).toBeLessThan(4);
      const t = r.trajectory.discs[1]!, e = Math.hypot(t.at(-3)!, t.at(-2)!), l = r.trajectory.lift![1]!;
      expect(e).toBeGreaterThan(BOARD.surfaceR + R - 2e-5); expect(e).toBeLessThan(BOARD.surfaceR + BOARD.ditchWidth - R + 2e-5);
      expect(l.at(-3)).toBeCloseTo(-BOARD.ditchDepth, 5); expect(l.at(-2)).toBe(0);
    }
  });
  test('resting on the line is out; touching it and coming back is in', () => {
    const line = BOARD.outerLineR - R;
    expect(run([{ id: 1, x: line, z: 0 }]).ditched).toEqual([1]);
    expect(run([{ id: 1, x: line - 2e-5, z: 0 }]).rest).toHaveLength(1);
    // Both start across the line and end inside it.
    expect(run([{ id: 1, x: 0, z: L, vz: -0.4 }]).rest).toHaveLength(1);
    expect(shoot(SHOT.minSpeed).rest).toHaveLength(1);
  });
  test('a disc in the ditch never touches play', () => {
    const r = run([{ id: 1, x: 0, z: 0.325, vz: 1 }, { id: 2, x: 0.02, z: 0.26, vz: 0.6 }]);
    expect(r.contacts).toEqual([]);
  });
});

describe('whole boards', () => {
  test('several hundred crowded boards: finite, settled, no overlap, all discs accounted for', () => {
    const rnd = lcg(21);
    for (let k = 0; k < 500; k++) {
      const n = 4 + (k % 12), board = randomBoard(n, rnd), seat = (k % 2) as Seat;
      const r = simulate(board, seat, { place: (rnd() * 2 - 1) * PLACE_MAX, aim: (rnd() - 0.5) * 1.2, power: rnd() }, 99);
      expect([...r.rest.map((d) => d.id), ...r.sunk, ...r.ditched].sort((a, b) => a - b)).toEqual([...board.map((d) => d.id), 99].sort((a, b) => a - b));
      expect(r.duration).toBeLessThan(6);
      const solid = r.rest;
      for (let i = 0; i < solid.length; i++) {
        const a = solid[i]!;
        expect(Number.isFinite(a.x + a.z)).toBe(true);
        for (let j = i + 1; j < solid.length; j++) expect(Math.hypot(a.x - solid[j]!.x, a.z - solid[j]!.z)).toBeGreaterThan(D - 2e-5);
        for (const p of PEGS) expect(Math.hypot(a.x - p.x, a.z - p.z)).toBeGreaterThan(R + BOARD.pegR - 2e-5);
      }
      for (const [id, t] of Object.entries(r.trajectory.discs)) {
        expect(t).toHaveLength(3 * r.trajectory.frames); expect(t.every(Number.isFinite)).toBe(true);
        const d = r.rest.find((q) => q.id === Number(id)); if (d) { expect(t.at(-3)).toBe(d.x); expect(t.at(-2)).toBe(d.z); }
      }
      for (const l of Object.values(r.trajectory.lift ?? {})) expect(l).toHaveLength(3 * r.trajectory.frames);
      for (let i = 1; i < r.events.length; i++) expect(r.events[i]!.t).toBeGreaterThanOrEqual(r.events[i - 1]!.t);
    }
  });
  test('energy never grows on the surface', () => {
    const rnd = lcg(31);
    for (let k = 0; k < 120; k++) {
      let last = Infinity;
      simulateWith(randomBoard(12, rnd), 0, { place: (rnd() * 2 - 1) * 0.7, aim: (rnd() - 0.5) * 0.7, power: 0.3 + 0.7 * rnd() }, 99, {
        record: false, probe: (_t, b) => { if (b.some((q) => q.mode !== 0)) { last = Infinity; return; } const e = energy(b); expect(e).toBeLessThanOrEqual(last * (1 + 1e-9) + 1e-12); last = e; },
      });
    }
  });
  test('a tight pile at rest stays put and a hit on it settles', () => {
    const pile: Disc[] = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j <= i; j++) pile.push({ id: pile.length + 1, owner: 1, x: (j - i / 2) * D, z: 0.24 - i * D * Math.sqrt(0.75) });
    const r = simulate(pile, 0, { place: 0.6, aim: 1.2, power: 0.1 }, 99);
    for (const d of r.rest) if (d.id !== 99) { const o = pile[d.id - 1]!; expect([d.x, d.z]).toEqual([Math.round(o.x * 1e5) / 1e5, Math.round(o.z * 1e5) / 1e5]); }
    const s = simulate(pile, 0, { place: 0, aim: 0, power: 0.9 }, 99); expect(s.duration).toBeLessThan(5);
  });
  test('impossible boards still end: discs on top of each other, on pegs, off the board', () => {
    const heap: Disc[] = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, owner: (i % 2) as Seat, x: i < 12 ? 0.02 : PEGS[1]!.x, z: i < 12 ? 0.15 : PEGS[1]!.z }));
    heap.push({ id: 30, owner: 1, x: 0.5, z: 0.5 }, { id: 31, owner: 1, x: NaN, z: Infinity });
    const r = simulate(heap, 0, { place: 0, aim: 0, power: 1 }, 99);
    expect(r.rest.length + r.sunk.length + r.ditched.length).toBe(23); expect(r.duration).toBeLessThanOrEqual(12.1);
    for (const d of r.rest) expect(Number.isFinite(d.x + d.z)).toBe(true);
  });
  test('halving the step changes nothing that matters', () => {
    const rnd = lcg(41), diff: number[] = [];
    for (let k = 0; k < 200; k++) {
      const b = randomBoard(k % 14, rnd), s = { place: (rnd() * 2 - 1) * PLACE_MAX, aim: (rnd() - 0.5) * 0.8, power: rnd() };
      const a = simulateWith(b, 0, s, 99, { record: false }), c = simulateWith(b, 0, s, 99, { record: false, dt: PHYS.dt / 2 });
      if (JSON.stringify([a.sunk, a.ditched]) !== JSON.stringify([c.sunk, c.ditched])) { diff.push(1); continue; }
      diff.push(Math.max(0, ...a.rest.map((d, i) => Math.hypot(d.x - c.rest[i]!.x, d.z - c.rest[i]!.z))));
    }
    diff.sort((a, b) => a - b);
    expect(diff[100]!).toBeLessThan(1e-5); expect(diff[180]!).toBeLessThan(3e-5); expect(diff[194]!).toBeLessThan(1e-3);
  });
  test('a skilled player makes an open 20 about half the time', () => {
    const rnd = lcg(51); let made = 0;
    for (let k = 0; k < 600; k++) made += shoot(1.25 * (1 + 0.04 * gauss(rnd)), (0.6 * Math.PI * gauss(rnd)) / 180).sunk.length;
    expect(made / 600).toBeGreaterThan(0.35); expect(made / 600).toBeLessThan(0.75);
  });
});

describe('determinism', () => {
  test('same input, same bits; ids and board order do not matter', () => {
    const rnd = lcg(61);
    for (let k = 0; k < 100; k++) {
      const b = randomBoard(10, rnd), s = { place: (rnd() * 2 - 1) * PLACE_MAX, aim: (rnd() - 0.5) * 0.8, power: 0.3 + 0.7 * rnd() };
      const a = simulate(b, 0, s, 99);
      expect(simulate(b, 0, s, 99)).toEqual(a);
      expect(simulate(b.slice().reverse(), 0, s, 99)).toEqual(a);
      const renamed = simulate(b.map((d) => ({ ...d, id: 50 - d.id })), 0, s, 7), key = (r: SimResult) => r.rest.map((d) => `${d.x},${d.z}`).sort();
      expect(key(renamed)).toEqual(key(a));
    }
  });
  test('input noise below the grid makes no difference, and the game state survives JSON', () => {
    const b = randomBoard(9, lcg(62)), s = { place: 0.123456, aim: -0.045678, power: 0.654321 };
    const a = simulate(b, 1, s, 99);
    expect(simulate(b, 1, { place: s.place + 1e-12, aim: s.aim - 1e-12, power: s.power + 1e-12 }, 99)).toEqual(a);
    expect(simulate(JSON.parse(JSON.stringify(b)), 1, JSON.parse(JSON.stringify(s)), 99)).toEqual(a);
  });
  test('golden shot: guards against any silent change of the physics', () => {
    const b: Disc[] = [{ id: 1, owner: 1, x: 0.03, z: 0.09 }, { id: 2, owner: 0, x: -0.05, z: 0.02 }, { id: 3, owner: 1, x: 0.01, z: 0.05 }];
    const r = simulate(b, 0, { place: 0.1, aim: 0.02, power: speedToPower(2.154775) }, 99);
    expect({ rest: r.rest, sunk: r.sunk, ditched: r.ditched, contacts: r.contacts, frames: r.trajectory.frames }).toMatchSnapshot();
  });
  test('only exact operations in the simulation', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../src/physics.ts', import.meta.url), 'utf8'), core = src.slice(src.indexOf('const SURFACE = 0')).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(core.match(/Math\.(sin|cos|tan|atan2?|asin|acos|pow|exp|log|hypot|cbrt|random)\b|\*\*/g)).toBeNull();
  });
});

describe('placing and aiming', () => {
  const right = (seat: Seat): number => (seat === 0 ? 1 : -1);
  test('positive place and aim go to the shooter\'s right, for both seats', () => {
    for (const seat of [0, 1] as const) {
      expect(placePosition(seat, 0.3).x * right(seat)).toBeGreaterThan(0.05);
      const v = shotVelocity(seat, { place: 0, aim: 0.2, power: 0.5 });
      expect(v.x * right(seat)).toBeGreaterThan(0); expect(v.z * right(seat)).toBeLessThan(0);
      const c = shotVelocity(seat, { place: 0.4, aim: 0, power: 0.5 }), p = placePosition(seat, 0.4);
      expect(Math.abs(c.x * p.z - c.z * p.x)).toBeLessThan(1e-12); expect(c.x * p.x + c.z * p.z).toBeLessThan(0);
    }
  });
  test('the two seats play the same game, and left mirrors right', () => {
    const rnd = lcg(71); let same = 0;
    for (let k = 0; k < 100; k++) {
      const b = randomBoard(5, rnd), s = { place: (rnd() * 2 - 1) * 0.7, aim: (rnd() - 0.5) * 0.6, power: rnd() };
      const a = simulate(b, 0, s, 99);
      const o = simulate(b.map((d) => ({ ...d, x: -d.x, z: -d.z })), 1, s, 99), m = simulate(b.map((d) => ({ ...d, x: -d.x })), 0, { ...s, place: -s.place, aim: -s.aim }, 99);
      expect(o.rest.map((d) => [-d.x + 0, -d.z + 0])).toEqual(a.rest.map((d) => [d.x + 0, d.z + 0]));
      if (a.rest.length === m.rest.length && a.rest.every((d, i) => Math.hypot(d.x + m.rest[i]!.x, d.z - m.rest[i]!.z) < 2e-5)) same++;
    }
    expect(same).toBeGreaterThanOrEqual(99);
  });
  test('power runs from the least to the greatest speed and back', () => {
    expect(powerToSpeed(0)).toBe(SHOT.minSpeed); expect(powerToSpeed(1)).toBe(SHOT.maxSpeed);
    for (let p = 0; p <= 1; p += 0.05) expect(speedToPower(powerToSpeed(p))).toBeCloseTo(p, 5);
  });
  test('hostile numbers are made harmless', () => {
    for (const bad of [NaN, Infinity, -Infinity, 1e300, -1e300, undefined, null, 'x', {}] as unknown as number[]) {
      const s = resolveShot([], 0, { place: bad, aim: bad, power: bad });
      expect(Object.values(s).every(Number.isFinite)).toBe(true); expect(Math.abs(s.place)).toBeLessThanOrEqual(PLACE_MAX); expect(s.power).toBeGreaterThanOrEqual(0); expect(s.power).toBeLessThanOrEqual(1);
      const r = simulate([{ id: 1, owner: 1, x: 0.1, z: 0.1 }], 0, { place: bad, aim: bad, power: bad }, 99);
      expect(r.rest.length + r.sunk.length + r.ditched.length).toBe(2);
    }
  });
  test('nearestFreePlace moves off a disc in the way, no further than needed, and is stable', () => {
    const b: Disc[] = [{ id: 1, owner: 1, x: 0, z: L - R - 0.0001 }];
    const p = nearestFreePlace(b, 0, 0), q = placePosition(0, p);
    expect(p).not.toBe(0); expect(nearestFreePlace(b, 0, p)).toBe(p);
    const gap = Math.hypot(q.x - b[0]!.x, q.z - b[0]!.z) - D; expect(gap).toBeGreaterThanOrEqual(0); expect(gap).toBeLessThan(3e-5);
    expect(nearestFreePlace(b, 0, 0.3)).toBe(0.3); expect(nearestFreePlace(b, 1, 0)).toBe(0);
    const rnd = lcg(81);
    for (let k = 0; k < 300; k++) {
      const ring: Disc[] = Array.from({ length: 10 }, (_, i) => { const a = -0.8 + 0.16 * i + 0.05 * rnd(), r = 0.2886; return { id: i + 1, owner: 1, x: r * Math.sin(a), z: r * Math.cos(a) }; });
      const w = clampPlace((rnd() * 2 - 1) * 0.8), f = nearestFreePlace(ring, 0, w), c = placePosition(0, f);
      const free = (t: number) => { const u = placePosition(0, t); return ring.every((o) => Math.hypot(o.x - u.x, o.z - u.z) >= D + 1e-5); };
      let brute = Infinity; for (let t = -PLACE_MAX; t <= PLACE_MAX; t += 5e-4) if (free(t)) brute = Math.min(brute, Math.abs(t - w));
      if (brute === Infinity) continue;
      expect(ring.every((o) => Math.hypot(o.x - c.x, o.z - c.z) >= D)).toBe(true); expect(Math.abs(f - w)).toBeLessThanOrEqual(brute + 5e-5);
    }
  });
});
test('a typical shot takes well under 5 ms', () => {
  const rnd = lcg(91), jobs = Array.from({ length: 120 }, (_, k) => ({ b: randomBoard(k % 14, rnd), s: { place: (rnd() * 2 - 1) * 0.7, aim: (rnd() - 0.5) * 0.6, power: rnd() } }));
  const cost = jobs.map(({ b, s }) => { let best = Infinity; for (let i = 0; i < 6; i++) { const t = performance.now(); simulate(b, 0, s, 99); best = Math.min(best, performance.now() - t); } return best; }).sort((a, b) => a - b);
  expect(cost[60]!).toBeLessThan(5);
});
