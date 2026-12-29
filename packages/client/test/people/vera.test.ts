/// <reference types="node" />
/** Vera's manner: hers throughout, never uncanny, and her hands stay on the table. */
import { describe, expect, test, vi } from 'vitest';
import { Face, SCRIPTS, type Beat } from '../../src/people/face.ts';
import { MOVES } from '../../src/people/moves.ts';
import { discAt } from '../../src/people/aimpose.ts';
import { TABLE_TOP } from '../../src/people/motion.ts';
import { VERA, VERA_MOVES, VERA_SCRIPTS } from '../../src/people/vera.ts';
vi.mock('../../src/people/materials.ts', () => import('./node-man.ts'));
vi.mock('../../src/people/load.ts', () => import('./node-man.ts'));
const all = (): [string, Beat[]][] => Object.entries(VERA_SCRIPTS).flatMap(([k, set]) => set.map((s, i) => [`${k} ${i}`, s(() => 0.5, 1)] as [string, Beat[]]));
const moved = (set: Record<string, ((r: () => number, k: number) => Beat[])[]>) => { let s = 0, n = 0; for (const k in set) for (const f of set[k]!) { let most = 0; for (const b of f(() => 0.5, 1)) most = Math.max(most, Math.abs(b.body?.pitch ?? 0) + Math.abs(b.body?.roll ?? 0) + Math.abs(b.body?.yaw ?? 0)); s += most; n++; } return s / n; };

describe('Vera', () => {
  test('has an answer to everything Ray has, at least three each, none of them his', () => {
    expect(Object.keys(VERA_SCRIPTS).sort()).toEqual(Object.keys(SCRIPTS).sort());
    const his = new Set(Object.values(SCRIPTS).flat().map((s) => JSON.stringify(s(() => 0.5, 1))));
    for (const k in VERA_SCRIPTS) { expect(VERA_SCRIPTS[k]!.length, k).toBeGreaterThanOrEqual(3); for (const s of VERA_SCRIPTS[k]!) expect(his.has(JSON.stringify(s(() => 0.5, 1))), k).toBe(false); }
  });
  test('beats run forward in time, looks stay inside what the photographs bear, every gesture exists', () => {
    for (const [n, beats] of all()) {
      beats.forEach((b, i) => { if (i) expect(b.at, n).toBeGreaterThan(beats[i - 1]!.at); if (b.do) expect({ ...MOVES, ...VERA_MOVES }[b.do], `${n} ${b.do}`).toBeTruthy(); for (const m of [b.u, b.l]) expect(Object.values(m ?? {}).reduce((s, x) => s + x!, 0), n).toBeLessThanOrEqual(1.1); });
      expect(beats[beats.length - 1]!.at, n).toBeLessThan(4.6);
    }
  });
  test('is the calmer of the two, and laughs aloud only when she laughs', () => {
    expect(moved(VERA_SCRIPTS)).toBeLessThan(moved(SCRIPTS) * 0.75);
    for (const [n, beats] of all()) if (!n.startsWith('laugh')) expect(beats.some((b) => (b.laugh ?? 0) > 0), n).toBe(false);
  });
  test('hardly blinks at a twenty of her own', () => {
    for (let i = 0; i < 2; i++) { const f = new Face(VERA.scripts, VERA.moods); f.play('ownTwenty', 1, i ? 2 : 0); f.settle(0.6); expect(Math.abs(f.body.pitch) + Math.abs(f.body.roll) + Math.abs(f.body.lean)).toBeLessThan(0.02); }
  });
  test('whatever she feels or does, her hands stay low, and her shot is never held up', { timeout: 4e5 }, async () => {
    const { createOpponent } = await import('../../src/people/opponent.ts'), she = await createOpponent('low', { who: VERA }), A = { place: 0.2, aim: 0.05, drag: 0.3 }; she.root.rotation.y = Math.PI;
    const low = (n: string) => { for (const s of ['r', 'l'] as const) expect(she.rig.at(`hand_${s}`).y, n).toBeLessThan(TABLE_TOP + 0.16); };
    for (const [key, i] of Object.keys(VERA_SCRIPTS).flatMap((k) => VERA_SCRIPTS[k]!.map((_, i) => [k, i] as const))) { she.face.play(key, 1, i); for (let t = 0; t < 2; t += 1 / 30) { she.update(1 / 30); low(`${key} ${i}`); } }
    for (const n in VERA_MOVES) for (const flip of [false, true]) { she.move(n, flip); for (let t = 0; t < VERA_MOVES[n]!.len; t += 1 / 30) { she.update(1 / 30); low(n); } she.setAim(A); she.settle(1.1); const s = she.arms.r.wrist.z < she.arms.l.wrist.z ? 'r' : 'l', tip = she.rig.at(`index4_${s}`), D = discAt(A.place); expect(Math.hypot(tip.x - D.x, tip.z - D.z), `${n} reaches`).toBeLessThan(0.055); she.setAim(null); she.settle(0.8); }
  });
});
