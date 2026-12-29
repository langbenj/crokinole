/** Who can be chosen to sit across the table. Small, for the menu: everything else about them is in cast.ts and comes with the 3D. */
export const WHO_IDS = ['ray', 'vera', 'milo'] as const;
export type WhoId = (typeof WHO_IDS)[number];
export const WHO_NAMES: Record<WhoId, string> = { ray: 'Ray', vera: 'Vera', milo: 'Milo' };
/** How well each of them plays, and a few words for the card one picks them from. */
export const WHO_LEVELS: Record<WhoId, 'easy' | 'medium' | 'hard'> = { milo: 'easy', ray: 'medium', vera: 'hard' };
export const WHO_WORDS: Record<WhoId, string> = { milo: 'Still learning, and all in', ray: 'Steady, with a dry sense of humor', vera: 'All smiles, hardly ever misses' };
/** In the order of the cards: from easy to hard. */
export const WHO_CARDS: readonly WhoId[] = ['milo', 'ray', 'vera'];
