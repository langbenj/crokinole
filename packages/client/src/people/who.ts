/** Who can be chosen to sit across the table. Small, for the menu: everything else about them is in cast.ts and comes with the 3D. */
export const WHO_IDS = ['ray', 'vera', 'milo'] as const;
export type WhoId = (typeof WHO_IDS)[number];
export const WHO_NAMES: Record<WhoId, string> = { ray: 'Ray', vera: 'Vera', milo: 'Milo' };
