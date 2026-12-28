import { describe, expect, it } from 'vitest';
import { SideTable } from '../../src/rooms/hall.game.ts';

describe('hall side tables', () => {
  it('play for ten minutes: turns change, discs stay on the board or in the ditch, none overlap at rest', () => {
    const t = new SideTable(0, 0, 21); let turns = 0, last = t.s.turn, twenties = 0, was = 99;
    for (let i = 0; i < 20 * 600; i++) {
      t.update(0.05, i % 400 < 100); if (t.s.turn !== last) { turns++; last = t.s.turn; } if (t.s.twenty < was) twenties++; was = t.s.twenty;
      for (const d of t.discs) { expect(Number.isFinite(d.x + d.z + d.vx + d.vz)).toBe(true); if (d.state !== 'off') expect(Math.hypot(d.x, d.z)).toBeLessThan(0.36); }
      const on = t.discs.filter((d) => d.state === 'on'); if (on.every((d) => d.vx === 0 && d.vz === 0)) for (let a = 0; a < on.length; a++) for (let b = a + 1; b < on.length; b++) expect(Math.hypot(on[a]!.x - on[b]!.x, on[a]!.z - on[b]!.z)).toBeGreaterThan(0.026);
    }
    expect(turns).toBeGreaterThan(60); expect(twenties).toBeGreaterThan(0);
  });
});
