import { describe, expect, test } from 'vitest';
import { DISC_IDS, type DiscId } from '@crok/shared';
import { DISCS, alike, pairLooks } from '../src/board/discs.ts';
import { SKINS } from '../src/board/skins.ts';

describe('discs to choose from', () => {
  test('ten sets besides the board\'s own', () => { expect(Object.keys(DISCS).length).toBe(10); expect(DISC_IDS.filter((i) => i !== 'board').sort()).toEqual(Object.keys(DISCS).sort()); });
  test('whatever two players choose on whatever board, they can be told apart, and mine is always mine', () => {
    for (const skin of Object.keys(SKINS) as (keyof typeof SKINS)[]) for (const a of DISC_IDS) for (const b of DISC_IDS) for (const keep of [0, 1] as const) {
      const ids: [DiscId, DiscId] = [a, b], l = pairLooks(ids, skin, keep); if (a !== 'board' || b !== 'board') expect(alike(l[0], l[1]), `${skin} ${a} ${b}`).toBe(false);
      const id = ids[keep]; expect(l[keep]).toBe(id === 'board' ? SKINS[skin].discs[keep] : DISCS[id]);
    }
  });
});
