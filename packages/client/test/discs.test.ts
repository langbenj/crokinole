import { describe, expect, test } from 'vitest';
import { DISC_IDS, type DiscId } from '@crok/shared';
import { DISCS, EDGE, alike, apartness, edgeFor, pairLooks } from '../src/board/discs.ts';
import { SKINS } from '../src/board/skins.ts';

describe('discs to choose from', () => {
  test('ten sets besides the board\'s own', () => { expect(Object.keys(DISCS).length).toBe(10); expect(DISC_IDS.filter((i) => i !== 'board').sort()).toEqual(Object.keys(DISCS).sort()); });
  test('whatever two players choose on whatever board, they can be told apart, and mine is always mine', () => {
    for (const skin of Object.keys(SKINS) as (keyof typeof SKINS)[]) for (const a of DISC_IDS) for (const b of DISC_IDS) for (const keep of [0, 1] as const) {
      const ids: [DiscId, DiscId] = [a, b], l = pairLooks(ids, skin, keep); if (a !== 'board' || b !== 'board') expect(alike(l[0], l[1]), `${skin} ${a} ${b}`).toBe(false);
      const id = ids[keep]; expect(l[keep]).toBe(id === 'board' ? SKINS[skin].discs[keep] : DISCS[id]);
    }
  });
  test('sets that look the same under warm lamps count as alike, and sets with nothing in common do not', () => {
    for (const [a, b] of [['maple', 'ivory'], ['maple', 'brass'], ['cherry', 'paw'], ['brass', 'ebony']] as const) expect(alike(DISCS[a], DISCS[b]), `${a} ${b}`).toBe(true);
    for (const [a, b] of [['maple', 'ebony'], ['cherry', 'ivory'], ['marble', 'cherry'], ['segment', 'ivory'], ['flower', 'maple']] as const) expect(alike(DISCS[a], DISCS[b]), `${a} ${b} ${apartness(DISCS[a], DISCS[b])}`).toBe(false);
    for (const [name, k] of Object.entries(SKINS)) expect(alike(k.discs[0], k.discs[1]), name).toBe(false);
  });
  test('pale discs get a dark edge on pale boards, dark ones a pale edge on dark boards, and nothing is stained that shows up by itself', () => {
    for (const s of ['maple', 'quilt', 'terrazzo'] as const) for (const d of [DISCS.maple, DISCS.ivory]) { const e = edgeFor(d, s); expect(e.tone, s).toBe('dark'); expect(e.amount, s).toBeGreaterThan(0.8); }
    for (const s of ['walnut', 'neon', 'glass'] as const) { const e = edgeFor(DISCS.ebony, s); expect(e.tone, s).toBe('pale'); expect(e.amount, s).toBeGreaterThan(0.8); }
    expect(edgeFor(DISCS.ivory, 'walnut').amount).toBeLessThan(0.1); expect(edgeFor(DISCS.ebony, 'maple').amount).toBeLessThan(0.1);
    for (const s of Object.keys(SKINS) as (keyof typeof SKINS)[]) expect(edgeFor(DISCS.glow, s).amount).toBe(0);
    for (const [s, t] of [['maple', 'dark'], ['quilt', 'dark'], ['terrazzo', 'dark'], ['walnut', 'pale'], ['neon', 'pale'], ['glass', 'pale']] as const) expect(edgeFor(DISCS.ebony, s).line, s).toBe(t);
    expect(EDGE.dark).toBeLessThan(EDGE.pale);
  });
});
