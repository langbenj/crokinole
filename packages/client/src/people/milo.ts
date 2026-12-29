/** Milo, across the table: nine years old, all enthusiasm. See cast.ts for what each entry means. He sits on a cushion, close to the table. */
import { RAY, type Character } from './cast.ts';

export const MILO: Character = {
  ...RAY, id: 'milo', name: 'Milo', file: 'milo', dir: 'milo/',
  face: { eyes: [698.5, 465.6, 495], mouth: [582, 722], split: [545, 635], tile: [0.2294521, 0.2568493, 0.5410959], inward: 0.012 },
  colors: { haircard: 0x4a3222, lash: 0x1d130d, neckband: 0x1c2744, sheen: [0.2, 0.3, 0.16], hairRough: 0.76 }, arms: { hair: 0, veins: 0, muscle: 0.12, size: 0.66 },
  build: { hipH: 0.072, cheek: 0.085, seatUp: 0.13, head: [-0.06, 0.065], reach: 0.424, hem: 0.41 }, shirt: null,
};
