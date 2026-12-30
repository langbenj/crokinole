import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { callNames, decoders, facing, oneByOne, readManifest, shareDecoders } from '../src/rooms/film.plan.ts';

const DIR = new URL('../public/films/', import.meta.url);

describe('filmed people', () => {
  it('every manifest is complete and every file it names is there', () => {
    for (const f of readdirSync(DIR).filter((n) => n.endsWith('.json'))) {
      const raw = JSON.parse(readFileSync(new URL(f, DIR), 'utf8')) as { actors: unknown[] }, list = readManifest(raw, -0.79);
      expect(list.length, f).toBe(raw.actors.length);
      for (const a of list) for (const src of [...a.idle, ...a.gags.map((g) => g.src), a.poster!]) expect(existsSync(new URL(src, DIR)), src).toBe(true);
    }
  });
  it('leaves out an actor with a mistake, so that the 3D person stays', () => {
    const w = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(readManifest({ actors: [{ id: 'a', idle: 'x.mp4', pos: [0, 1], size: [0, 1] }, { id: 'b', pos: [0, 1], size: [1, 1] }] }, 0)).toEqual([]); expect(readManifest(null, 0)).toEqual([]); w.mockRestore();
  });
  it('turns only a little', () => {
    const s = { pos: [0, 0, -3] as [number, number, number], yaw: 0, turn: 0.2, follow: 0.5 };
    expect(facing(s, { x: 5, z: -3 })).toBeCloseTo(0.2); expect(facing(s, { x: 0, z: 1 })).toBeCloseTo(0);
  });
  it('shares out the decoders: gags first, never more than there are', () => {
    const on = { wants: true, gag: false, plays: false };
    expect(shareDecoders([on, { ...on, plays: true }, { ...on, gag: true }], 2)).toEqual([false, true, true]);
    expect(decoders({ low: false, touch: true })).toBeLessThanOrEqual(4); expect(decoders({ low: false, touch: true, saveData: true })).toBe(0);
  });
  it('wakes them one after another, and never stops who plays', () => { expect(oneByOne([true, false, false], [true, true, true], [0, 0, 0], true)).toEqual([true, true, false]); expect(oneByOne([true, false], [true, true], [0, 0], false)).toEqual([true, false]); expect(oneByOne([true, true], [false, true], [0, 0], true)).toEqual([false, true]); expect(oneByOne([false, false], [true, true], [5, 2], true)).toEqual([false, true]); });
  it('knows a 3D person by the name the gags use', () => expect(callNames('actor-../../hall/hall-caretaker')).toContain('caretaker'));
});
