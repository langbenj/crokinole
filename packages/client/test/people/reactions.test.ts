/// <reference types="node" />
/** What he watches, what he makes of a shot, and that his hands stay down whatever he feels. */
import { describe, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { applyShot, gradeShot, newGame, type AimPreview, type Disc, type GameState, type Shot } from '@crok/shared';
import { Gaze, type Seen } from '../../src/people/gaze.ts';
import { Face, LOOKS } from '../../src/people/face.ts';
import { judgeRound, judgeShot } from '../../src/people/moments.ts';
import { discAt } from '../../src/people/aimpose.ts';
import { TABLE_TOP } from '../../src/people/motion.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
const EYE = new THREE.Vector3(0, 0.46, 0.66), at = (id: number, x: number, z: number): Seen => ({ id, x, y: 0.005, z });

describe('his eyes', () => {
  test('jump after a fast disc and never glide along with it', () => {
    const g = new Gaze(() => 0.5), dt = 1 / 60; let was = new THREE.Vector3(), jumps = 0, late = 0;
    for (let i = 0; i < 90; i++) { const s = at(1, 0, -0.3 + Math.min(0.6, i * dt * 1.2)); g.step(dt, [s], EYE); const d = g.at.distanceTo(was); if (i > 0 && d > 0.02) jumps++; else if (i > 12) expect(d / dt).toBeLessThan(0.75); was.copy(g.at); if (i > 55) late = Math.max(late, g.at.distanceTo(new THREE.Vector3(s.x, s.y, s.z))); }
    expect(jumps).toBeGreaterThanOrEqual(2); expect(jumps).toBeLessThan(8); expect(late).toBeLessThan(0.07);
  });
  test('go first to the disc that was shot, then to the one that is sent off, and leave when all is still', () => {
    const g = new Gaze(() => 0.5), dt = 1 / 60; let a = -0.3, b = 0; const seen: number[] = [];
    for (let i = 0; i < 180; i++) { if (a < -0.032) a += dt * 1.5; else if (b < 0.3) b += dt * 1.2; g.step(dt, [at(1, 0, a), at(2, 0, b), at(3, 0.2, 0.1)], EYE); if (g.on && seen[seen.length - 1] !== g.focus) seen.push(g.focus); }
    expect(seen.filter((x) => x >= 0)).toEqual([1, 2]); expect(g.on).toBe(false);
  });
  test('do not start when a new round is laid out', () => { const g = new Gaze(() => 0.5); g.step(1 / 60, [at(1, 0, 0.3)], EYE); g.step(1 / 60, [at(1, 0, -0.3)], EYE); expect(g.on).toBe(false); });
});

describe('what a shot was', () => {
  const board = (...d: [0 | 1, number, number][]): Disc[] => d.map(([owner, x, z], id) => ({ id, owner, x, z }));
  const shoot = (discs: Disc[], shot: Shot) => { const st: GameState = { ...newGame(0), board: discs, nextDiscId: 50 }, r = applyShot(st, shot); return judgeShot(discs, 0, 50, r.ruling, r.sim, gradeShot(discs, 0, r.ruling, r.sim), false); };
  test('an open twenty is good, one off his disc is better', () => {
    let open = null; for (let p = 0.3; p < 0.6 && !open; p += 0.01) { const m = shoot([], { place: 0, aim: 0, power: p }); if (m.kind === 'twenty') open = m; }
    expect(open?.much).toBeCloseTo(0.5);
  });
  test('missing an open disc is worse than missing a hidden one', () => {
    const open = shoot(board([1, 0, 0.18]), { place: 0, aim: 0.6, power: 0.4 }), hid = shoot(board([1, 0, -0.2], [0, 0, 0.2]), { place: 0, aim: 0.6, power: 0.4 });
    expect(open.kind).toBe('miss'); expect(hid.kind).toBe('miss'); expect(open.much).toBeGreaterThan(hid.much);
  });
  test('two off at once counts as several', () => {
    const before = board([1, 0.1, 0.2], [1, -0.1, 0.2]), g = { q: 1, label: 'brilliant' as const, twenty: false, nearMiss: false, takeouts: 2 };
    expect(judgeShot(before, 0, 50, { valid: true, board: [], removed: [], twenties: [0, 0] }, { rest: [], sunk: [], ditched: [0, 1], contacts: [], events: [], trajectory: { fps: 60, frames: 0, discs: {} }, duration: 1 }, g, false)).toEqual({ kind: 'many', own: false, much: 0.65 });
  });
  test('rounds: close ones count more, level ones are nobody\'s', () => {
    const s = (a: number, b: number) => ({ onBoard: [a, b], twenties: [0, 0], total: [a, b], points: [0, 0] }) as never;
    expect(judgeRound(s(25, 30), 1)).toEqual({ kind: 'round', own: true, much: 0.9 }); expect(judgeRound(s(80, 30), 1)).toEqual({ kind: 'round', own: false, much: 0.35 }); expect(judgeRound(s(30, 30), 1)).toBeNull();
  });
});

describe('his face', () => {
  test('ordinary shots mostly pass without a word, twenties never, and no look comes twice running', () => {
    const f = new Face(); let shown = 0; for (let i = 0; i < 200; i++) if (f.feel({ kind: 'plain', own: i % 2 > 0, much: 0.1 })) shown++; expect(shown).toBeLessThan(50);
    let was = -1; for (let i = 0; i < 40; i++) { expect(f.feel({ kind: 'twenty', own: true, much: 0.7 })).toBe(true); expect(f.now.variant).not.toBe(was); was = f.now.variant; }
  });
});

test('whatever he feels, his hands stay low, and a shot of his is never held up', { timeout: 3e5 }, async () => {
  const { createOpponent } = await import('../../src/people/opponent.ts'), man = await createOpponent('low'), A: AimPreview = { place: 0.2, aim: 0.05, drag: 0.3 };
  man.root.rotation.y = Math.PI;
  for (const { key, n } of LOOKS) for (let i = 0; i < n; i++) {
    man.face.play(key, 1, i); for (let t = 0; t < 2; t += 1 / 30) { man.update(1 / 30); for (const s of ['r', 'l'] as const) expect(man.rig.at(`hand_${s}`).y, `${key} ${i}`).toBeLessThan(TABLE_TOP + 0.166); }
    man.setAim(A); man.settle(1.1); const s = man.arms.r.wrist.z < man.arms.l.wrist.z ? 'r' : 'l', tip = man.rig.at(`index4_${s}`), D = discAt(A.place); expect(Math.hypot(tip.x - D.x, tip.z - D.z), `${key} ${i} reaches`).toBeLessThan(0.055); man.setAim(null); man.settle(0.8);
  }
});
test('before he shoots his nail is at the height of the disc', { timeout: 1e5 }, async () => {
  const { createOpponent } = await import('../../src/people/opponent.ts'), man = await createOpponent('low');
  for (const place of [-0.6, 0, 0.6]) for (const aim of [-0.4, 0, 0.4]) for (const drag of [0, 1]) { man.setAim({ place, aim, drag }); man.settle(1.6); const s = man.arms.r.wrist.z < man.arms.l.wrist.z ? 'r' : 'l'; expect(man.rig.at(`index4_${s}`).y, `${place} ${aim} ${drag}`).toBeLessThan(drag ? 0.028 : 0.017); }
});
test('he asks for the moment it takes to reach for his next disc, for longer after a gesture, never for long, and for none with reduced motion', { timeout: 1e5 }, async () => {
  const { createOpponent } = await import('../../src/people/opponent.ts'), man = await createOpponent('low'); expect(man.pause!()).toBeLessThan(0.5); man.settle(3);
  man.face.play('lostMany', 1, 1); expect(man.pause!()).toBeGreaterThan(1); man.settle(6); expect(man.pause!()).toBeLessThan(0.5); man.settle(3);
  man.setStill!(true); man.face.play('lostMany', 1, 1); expect(man.pause!()).toBe(0); const w = man.arms.r.wrist.clone(); man.settle(1.4); expect(man.arms.r.wrist.distanceTo(w)).toBeLessThan(0.02);
});
