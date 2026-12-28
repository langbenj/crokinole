import type { HandView, Quality } from '../contracts.ts';
export type PlayerHand = HandView;
export async function createHand(_q: Quality): Promise<PlayerHand> { throw new Error('not yet'); }
