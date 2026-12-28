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
const mid = (d: DiscLook) => new Color(d.light).lerp(new Color(d.dark), 0.5).getHSL({ h: 0, s: 0, l: 0 });
/** Whether two sets can be told apart at a glance on the table. */
export function alike(a: DiscLook, b: DiscLook): boolean {
  if (a === b) return true; const p = mid(a), q = mid(b), dh = Math.min(Math.abs(p.h - q.h), 1 - Math.abs(p.h - q.h)) * 2 * Math.min(p.s, q.s);
  return Math.abs(Math.sqrt(p.l) - Math.sqrt(q.l)) < 0.17 && dh < 0.12 && !(a.art === ART.segment || b.art === ART.segment) && !!a.glow === !!b.glow && !!a.metal === !!b.metal;
}
/** The two looks in play. keep: the player whose own choice always stands; the other gets something else if they cannot be told apart. */
export function pairLooks(ids: readonly [DiscId, DiscId], skin: keyof typeof SKINS, keep: Seat): [DiscLook, DiscLook] {
  const get = (i: Seat) => (ids[i] === 'board' ? SKINS[skin].discs[i] : DISCS[ids[i] as keyof typeof DISCS]) as DiscLook, out: [DiscLook, DiscLook] = [get(0), get(1)], o = (1 - keep) as Seat;
  if (ids[0] === 'board' && ids[1] === 'board') return out;
  if (alike(out[0], out[1])) out[o] = [SKINS[skin].discs[o], SKINS[skin].discs[keep], DISCS.ebony, DISCS.maple, DISCS.cherry].find((d) => !alike(d!, out[keep]))!;
  return out;
}
