import { Color } from 'three';
import type { DiscId, Seat } from '@crok/shared';
import { SKINS, type DiscLook } from './skins';

/** What is drawn on the face, see discMaterial(): 0 plug or ring, then as named. */
export const ART = { star: 1, segment: 2, paw: 3, marble: 4, flower: 5, turned: 6, rings: 7 } as const;
/** The ten sets a player can bring to any board. */
export const DISCS: Record<Exclude<DiscId, 'board'>, DiscLook> = {
  maple: { light: 0xf0d6a8, dark: 0xcda06a, mark: 0x6b3417, worn: 0xf6e4c2, wear: 0.12, rough: 0.46, coat: 0.35, band: 0.0004, art: 0 },
  ebony: { light: 0x26221f, dark: 0x0e0c0b, mark: 0xe0b052, worn: 0x5c4630, wear: 0.14, rough: 0.4, coat: 0.5, band: 0.0007, art: ART.rings },
  cherry: { light: 0xa33a22, dark: 0x6d1d12, mark: 0xf6ead0, worn: 0xc97a55, wear: 0.14, rough: 0.4, coat: 0.5, art: ART.star },
  ivory: { light: 0xf7f0dd, dark: 0xefe4c8, mark: 0x1f56b8, worn: 0xfffaf0, wear: 0.06, rough: 0.3, coat: 0.6, art: ART.rings },
  segment: { light: 0xe8c896, dark: 0xc3935c, mark: 0x4a2413, worn: 0xd8b98c, wear: 0.1, rough: 0.44, coat: 0.45, art: ART.segment },
  paw: { light: 0xd9863a, dark: 0xb9611f, mark: 0x1c120c, worn: 0xf0b878, wear: 0.12, rough: 0.46, coat: 0.4, band: 0.0005, art: ART.paw },
  marble: { light: 0x1f6b4c, dark: 0x124430, mark: 0xe9e2c4, worn: 0x5ba585, wear: 0.05, rough: 0.2, coat: 0.9, art: ART.marble },
  flower: { light: 0x2a5fb0, dark: 0x1c4488, mark: 0xfff3cf, worn: 0x86aee0, wear: 0.1, rough: 0.32, coat: 0.7, band: 0.0005, art: ART.flower },
  brass: { light: 0xe9c070, dark: 0xd8aa55, mark: 0x5a3c12, worn: 0xfbe3a6, wear: 0.2, rough: 0.3, coat: 0.1, metal: 0.95, art: ART.turned },
  glow: { light: 0x18c79a, dark: 0x18c79a, mark: 0xeafff6, worn: 0xb8ffe8, wear: 0.02, rough: 0.12, coat: 1, glow: 0.55, art: ART.star },
};
/** How much of the face the drawing covers, by ART. */
const COVER = [0.04, 0.32, 0.45, 0.22, 0.25, 0.28, 0.3, 0.3];
type Lab = [number, number, number];
/** CIE Lab as the eye gets it at the table: every room has warm lamps, and those bring blue, green and brown nearer to each other. */
function lab(c: Color): Lab {
  const r = c.r, g = c.g * 0.8, b = c.b * 0.55, k = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = k(0.4124 * r + 0.3576 * g + 0.1805 * b), y = k(0.2126 * r + 0.7152 * g + 0.0722 * b), z = k(0.0193 * r + 0.1192 * g + 0.9505 * b); return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const apart = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ground = (d: DiscLook) => new Color(d.light).lerp(new Color(d.dark), 0.5).multiplyScalar(d.metal ? 0.4 : 1); // metal shows the dim room more than its own colour
const wide = (d: DiscLook) => ground(d).lerp(new Color(d.mark), COVER[d.art ?? 0]!); // from across the table the drawing and its ground run together
/** How far apart two sets look, in Lab units: half their timber, half what is left of it from a distance. */
export const apartness = (a: DiscLook, b: DiscLook) => 0.5 * apart(lab(ground(a)), lab(ground(b))) + 0.5 * apart(lab(wide(a)), lab(wide(b))) + (!!a.glow !== !!b.glow ? 12 : 0) + ((a.art === ART.segment) !== (b.art === ART.segment) ? 22 : 0);
/** Whether two sets can be told apart at a glance on the table. */
export const alike = (a: DiscLook, b: DiscLook) => a === b || apartness(a, b) < 31;

/** Stained nearly black, or left as pale wood: what a turner has for the edge of a disc. Honey, not cream: with a cream edge a dark disc looked like an ivory one from afar. */
export const EDGE = { dark: 0x2c1a0f, pale: 0xdcab68 } as const;
const ramp = (x: number, a: number, b: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/** The edge of a disc on a board: the tone that stands out from both, and how strongly it is stained. Nothing where the disc shows up by itself. */
export function edgeFor(d: DiscLook, skin: keyof typeof SKINS): { tone: keyof typeof EDGE; amount: number; /** for 'clearer pieces': the tone that stands out from this board, whatever the disc */ line: keyof typeof EDGE } {
  const own = lab(ground(d)), under = SKINS[skin].ground.map((h) => lab(new Color(h))), near = (l: Lab) => Math.min(...under.map((u) => apart(l, u)));
  const worth = (t: keyof typeof EDGE) => { const l = lab(new Color(EDGE[t])); return Math.min(apart(l, own), near(l)); }, tone = worth('dark') >= worth('pale') ? 'dark' : 'pale';
  const need = (l: Lab) => 1 - ramp(near(l), 26, 46), lost = Math.max(need(own), tone === 'dark' ? 0.5 * need(lab(wide(d))) : 0);      // a pale drawing can hide a dark disc on a pale board too
  const far = (t: keyof typeof EDGE) => near(lab(new Color(EDGE[t])));
  return { tone, line: far('dark') >= far('pale') ? 'dark' : 'pale', amount: d.glow ? 0 : 0.92 * lost * ramp(worth(tone), 6, 20) };
}
/** The two looks in play. keep: the player whose own choice always stands; the other gets something else if they cannot be told apart. */
export function pairLooks(ids: readonly [DiscId, DiscId], skin: keyof typeof SKINS, keep: Seat): [DiscLook, DiscLook] {
  const get = (i: Seat) => (ids[i] === 'board' ? SKINS[skin].discs[i] : DISCS[ids[i] as keyof typeof DISCS]) as DiscLook, out: [DiscLook, DiscLook] = [get(0), get(1)], o = (1 - keep) as Seat;
  if (ids[0] === 'board' && ids[1] === 'board') return out;
  if (alike(out[0], out[1])) { const free = [SKINS[skin].discs[o], SKINS[skin].discs[keep], DISCS.ebony, DISCS.maple, DISCS.cherry, DISCS.flower]; out[o] = free.find((d) => !alike(d, out[keep])) ?? free.reduce((p, d) => (apartness(d, out[keep]) > apartness(p, out[keep]) ? d : p)); }
  return out;
}
