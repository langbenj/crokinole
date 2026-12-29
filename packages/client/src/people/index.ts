export { character, RAY, type Character, type WhoId } from './cast.ts';
import type { Quality } from '../contracts.ts';
import { character, type WhoId } from './cast.ts';
import { createOpponent as make, type Opponent } from './opponent.ts';
export type { Opponent, OpponentOptions } from './opponent.ts';
/** Whoever sits across the table. */
export const createOpponent = async (quality: Quality, who: WhoId = 'ray'): Promise<Opponent> => make(quality, { who: await character(who) });
export { createHand, type PlayerHand } from './hand.ts';
export { FaceLight, EXPR } from './materials.ts';
export { CROK_MAP, MIXAMO_MAP, resolveMap, type BoneMap } from './bonemap.ts';
