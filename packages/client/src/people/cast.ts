/**
 * Who can sit across the table. One record each: where his files are, where eyes and mouth lie in his photographs, his colours, and how he takes things.
 * Everything that is the same for all (skeleton, springs, hands on discs) stays in opponent.ts, face.ts, materials.ts; everything that makes one of them somebody is here or in the file of that person.
 */
import type { Mood } from '../contracts.ts';
import type { Move, Rest } from './moves.ts';
import type { Tailoring } from './shirt.ts';
import { MOODS, SCRIPTS, type MoodLook, type Script } from './face.ts';

export type { WhoId } from './who.ts';
import type { WhoId } from './who.ts';
import type { HairGive } from './sway.ts';
export interface Character {
  id: WhoId; name: string;
  /** models/people/<file>_<quality>.glb */ file: string;
  /** textures/people/<dir>head_color_<quality>.webp and so on; '' for Ray */ dir: string;
  /** Places in the face photograph, 1168 pixels wide: pupils (left x, right x, y), middle of the mouth, where the brow half goes over into the mouth half, and the square of the expression tiles (left, top, side; shares of the picture). */
  face: { /** Half the width of the iris, metres; without it 0.0065. */ iris?: number; /** How open the eyes are in a calm look: the share of the upper half of the iris that shows; without it 0.84. */ open?: number; /** How much lower on the iris the upper lid comes as the eyes look down, halves of an iris for every radian; without it 0.75. */ droop?: number; eyes: [number, number, number]; mouth: [number, number]; split: [number, number]; tile: [number, number, number]; /** How far each pupil turns in beyond what the distance asks, radians; without it 0.03. */ inward?: number; /** How the upper lids go down with the eyes: at rest, for every radian of looking down, and how far wide eyes keep them from it; without it 0.25, 1.7, 0.6. */ lids?: [number, number, number] };
  colors: { /** His overshirt's twill (textures/people/<dir>twill), a tile this wide in metres; his cloth then carries how open to the room each point is. */ twill?: number; haircard: number; lash: number; neckband: number; sheen: [number, number, number]; /** How dull the hair is; without it 0.52. */ hairRough?: number; /** and how much of a highlight it takes; without it 1 */ hairShine?: number; /** Silver hair takes on every lamp's color: how much of it is taken out again, 0..1; without it 0. */ hairCool?: number; /** The picture of the hair says where every strand ends: what is clear in it is cut away. */ hairCut?: boolean; /** Locks that thin out into strands where the mesh says so. */ hairFray?: boolean; /** Rope twists: the picture of one turn of the winding, over and over along every cord. */ twists?: boolean; /** The shirt is denim: its threads lie over the cloth's picture wherever that is this blue; how strongly, 0..1. */ denim?: number; /** The shirt's weave, a picture that joins at its edges (textures/people/<dir>weave), laid over the cloth where it has this shirt's color, and how many metres it is across; pale cloth under it is knitted in fine ribs. */ weave?: number; /** without them Ray's */ teeth?: number; mouth?: number };
  /** How far and how fast his hair swings (sway.ts), and how it shines: the pale light on it, the deep one in it, and how much light reaches the roots. */ hair: HairGive & { shine: { pale: number; deep: number; root: number } };
  /** The bare forearms: hair, veins and muscle, 0..1, and how thick they are beside Ray's. */ arms: { hair: number; veins: number; muscle: number; size: number | [number, number] };
  /**
   * How big he is and how he sits. hipH: hip joint over the loaded seat; cheek: middle of the hips to its edge; seatUp: how much higher than the chair he sits (a cushion, his knees);
   * head: where his eyes are from where the player's would be in that place, metres up and toward the board; reach: how far a wrist goes from its shoulder; hem: least distance of a resting wrist from the middle of the board.
   */ build: { hipH: number; cheek: number; seatUp: number; head: [number, number]; reach: number; hem: number; /** belly and chest: how far they reach forward of the spine, room for the arm included; without it 0.215 */ front?: number; /** how much higher than in the file the arm turns in the shoulder, metres: the files have it 7 cm under the top of the shirt, where a body has 5 */ joint?: number; /** short arms: he leans over to the disc he picks up or shoots, by this share of its way from the middle and so many metres nearer */ follow?: [number, number] };
  /** The armhole of his shirt as it came, if it has to be cut to size: shirt.ts. */ shirt: Tailoring | null;
  /** Resting places of the hands that differ from the usual: opponent.ts RESTS. */ rests?: Record<string, { r: Rest; l: Rest }>;
  /** His smiles are the photographs' own: nothing is added to them (smile.ts). */ ownSmile?: boolean;
  scripts: Record<string, Script[]>; moods: Record<Mood, MoodLook>; /** While a disc is still on its way to the hole; without it Ray's look (face.ts TENSE). */ tense?: MoodLook;
  /** Gestures and habits of his own, over those of moves.ts; `often: 0` takes a habit away. */ moves?: Record<string, Move>;
}

export const RAY: Character = {
  id: 'ray', name: 'Ray', file: 'man', dir: '',
  face: { open: 0.72, eyes: [698.5, 465.6, 494], mouth: [582, 700], split: [540, 630], tile: [0.2294521, 0.2568493, 0.5410959] },
  colors: { haircard: 0x8c755c, hairCut: true, hairRough: 0.6, hairShine: 0.6, lash: 0x4a2f1d, neckband: 0x9a9a9c, teeth: 0xcfc3b1, sheen: [0.35, 0.42, 0.5], denim: 0.55 }, ownSmile: true, arms: { hair: 1, veins: 1, muscle: 1, size: 1 },
  hair: { give: 0.09, pace: 19, fall: 0.02, shine: { pale: 0.06, deep: 0.3, root: 0.8 } }, build: { hipH: 0.092, cheek: 0.13, seatUp: 0, head: [0, 0], reach: 0.512, hem: 0.41, joint: 0.02 }, shirt: { x: 0.195, top: 1.475, foot: 1.24, up: 0.09, in: 0.022 },
  scripts: SCRIPTS, moods: MOODS,
};
/** Each has a file of its own, fetched when he or she sits down. */
export async function character(id: WhoId): Promise<Character> { return id === 'vera' ? (await import('./vera.ts')).VERA : id === 'milo' ? (await import('./milo.ts')).MILO : RAY; }
