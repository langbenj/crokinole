import type { SkinId } from '@crok/shared';

/** Colours are sRGB hex. Amounts are 0..1 unless noted. */
export interface DiscLook {
  light: number; dark: number;      // timber tone range
  mark: number;                     // inlay at the centre
  worn: number; wear: number;       // what shows through on the edges, and how much
  rough: number; coat: number; metal?: number;
  band?: number;                    // inlaid ring at the bead, half width in metres
  glow?: number; opacity?: number;  // lit acrylic
  art?: number;                     // drawing on the face, discs.ts; none = plug for seat 0, ring for seat 1
}
export interface Skin {
  bounce: number;                   // average colour of the surface, for light it throws on pegs and discs
  /** The main colours a disc can lie on, sRGB: discs.ts picks the edges of the discs by them. */ ground: number[];
  surface: { bump: number; coat: number; coatRough: number; rough: number; tint?: number; metalSpec?: number };
  lines: { colors: [fifteen: number, ten: number, outer: number, divider: number]; rough: number; metal: number; glow: number; depth: number; wear: number; shade?: number; /** a thin veil of one colour over the artwork beside the lines, and weaker inside the 15 ring: colour, amount at the line, amount in the middle */ veil?: [number, number, number] };
  wear: { scratch: number; dust: number; dustColor: number };
  /** depth of the clear layer over the inner texture, metres */
  inner?: { depth: number; amount: number };
  /** Water shut in under a clear sheet (water.ts). */ water?: boolean;
  /** a leaded rose out to the 10 line, lit from beneath: lamp strength, and how much of it reaches things standing near */
  glass?: { lamp: number; spill: number };
  rail: { bump: number; coat: number; coatRough: number; tint: number; strip?: { color: number; color2: number; glow: number; v: number; half: number } };
  ditch: { tint: number; coat: number; dust: number; dustColor: number };
  peg: { kind: 'sleeve' | 'post' | 'capped'; body: number; bodyRough: number; bodyMetal: number; pin: number; pinRough: number; pinMetal: number; glow?: [number, number] };
  discs: [DiscLook, DiscLook];
}

const BLACK = 0x15120f;
export const SKINS: Record<SkinId, Skin> = {
  maple: {
    bounce: 0xcb975a, ground: [0xdcac6e, 0xd19e60, 0xc28d52],
    surface: { bump: 0.00006, coat: 0.75, coatRough: 0.2, rough: 1 },
    lines: { colors: [BLACK, BLACK, BLACK, BLACK], rough: 0.5, metal: 0, glow: 0, depth: 0.00006, wear: 0.04 },
    wear: { scratch: 1, dust: 0.10, dustColor: 0xfff4e2 },
    rail: { bump: 0.00008, coat: 0.45, coatRough: 0.28, tint: 0xffffff },
    ditch: { tint: 0xc8bdb4, coat: 0.12, dust: 0.05, dustColor: 0xfff4e2 },
    peg: { kind: 'sleeve', body: 0x2a2724, bodyRough: 0.55, bodyMetal: 0, pin: 0xd9b46a, pinRough: 0.26, pinMetal: 1 },
    discs: [
      { light: 0xf4e6ca, dark: 0xdfc59c, mark: 0x4a2c18, worn: 0xf6ead0, wear: 0.15, rough: 0.5, coat: 0.25 },
      { light: 0x2a2725, dark: 0x121110, mark: 0xd9b98a, worn: 0x6b4c30, wear: 0.30, rough: 0.5, coat: 0.35 },
    ],
  },
  walnut: {
    bounce: 0x4f3423, ground: [0x5d3e27, 0x513420, 0x6a4a31],
    surface: { bump: 0.00007, coat: 0.5, coatRough: 0.22, rough: 1 },
    lines: { colors: [0xd9ab58, 0xd9ab58, 0xd9ab58, 0xd9ab58], rough: 0.34, metal: 0.7, glow: 0, depth: 0.00004, wear: 0.02, veil: [0x1c110a, 0.4, 0] },
    wear: { scratch: 1, dust: 0.05, dustColor: 0xf4e6d0 },
    rail: { bump: 0.00008, coat: 0.5, coatRough: 0.25, tint: 0xffffff, strip: { color: 0xd9ab58, color2: 0xd9ab58, glow: 0, v: 0.0492, half: 0.0012 } },
    ditch: { tint: 0x9c9088, coat: 0.12, dust: 0.03, dustColor: 0xf4e6d0 },
    peg: { kind: 'post', body: 0xe0ba6c, bodyRough: 0.24, bodyMetal: 1, pin: 0x14110d, pinRough: 0.6, pinMetal: 0 },
    discs: [
      { light: 0xf1e8d2, dark: 0xd9c8a4, mark: 0xb98638, worn: 0xf6efdd, wear: 0.1, rough: 0.38, coat: 0.45 },
      { light: 0xb4262a, dark: 0x85171c, mark: 0xeac268, worn: 0xc46a4c, wear: 0.25, rough: 0.42, coat: 0.45 },
    ],
  },
  pond: {
    bounce: 0xbdd0da, ground: [0x2f8088, 0x1f6070, 0x49a0a2],
    surface: { bump: 0.00001, coat: 1, coatRough: 0.05, rough: 1 },
    lines: { colors: [0xb3222c, 0x0b2c6a, 0x0b2c6a, 0x0b2c6a], rough: 0.4, metal: 0, glow: 0, depth: 0, wear: 0.02, shade: 0, veil: [0xa9d6d4, 0.12, 0] },
    wear: { scratch: 0.35, dust: 0.02, dustColor: 0xf4f8fc },
    water: true,
    rail: { bump: 0.0011, coat: 0, coatRough: 0.6, tint: 0xf2ece4 },
    ditch: { tint: 0xc9c2ba, coat: 0, dust: 0.95, dustColor: 0xe6edf4 },
    peg: { kind: 'sleeve', body: 0x2e3238, bodyRough: 0.6, bodyMetal: 0, pin: 0xc4c8cc, pinRough: 0.32, pinMetal: 1 },
    discs: [
      { light: 0x73787c, dark: 0x4b5054, mark: 0xdfe5e8, worn: 0x9aa0a2, wear: 0.3, rough: 0.6, coat: 0.15 },
      { light: 0xbe3431, dark: 0x8d1f20, mark: 0xf2ece2, worn: 0xd98a72, wear: 0.3, rough: 0.5, coat: 0.25 },
    ],
  },
  quilt: {
    bounce: 0xc9b48c, ground: [0xddceab, 0x9f3c31, 0xc4923a, 0x538183, 0x36636f],
    surface: { bump: 0.00022, coat: 0.12, coatRough: 0.45, rough: 1 },
    lines: { colors: [0x1c1714, 0x1c1714, 0x1c1714, 0x1c1714], rough: 0.6, metal: 0, glow: 0, depth: 0.00003, wear: 0.03, veil: [0xefe3c6, 0.16, 0.05] },
    wear: { scratch: 1, dust: 0.08, dustColor: 0xf2ead8 },
    rail: { bump: 0.0008, coat: 0, coatRough: 0.6, tint: 0xf4efe8 },
    ditch: { tint: 0xa8a098, coat: 0, dust: 0.1, dustColor: 0xcfc4b0 },
    peg: { kind: 'sleeve', body: 0x2a2723, bodyRough: 0.6, bodyMetal: 0, pin: 0xb0a99c, pinRough: 0.36, pinMetal: 1 },
    discs: [
      { light: 0xe9ddbe, dark: 0xcdbb92, mark: 0x9a2a28, worn: 0xa98a62, wear: 0.55, rough: 0.6, coat: 0.12 },
      { light: 0x2a4a94, dark: 0x1a3066, mark: 0xeadfc2, worn: 0x7f8794, wear: 0.4, rough: 0.6, coat: 0.12 }, // ink, not red: a red disc was lost on the red points of the star
    ],
  },
  neon: {
    bounce: 0x0e0e12, ground: [0x0d0c11],
    surface: { bump: 0, coat: 1, coatRough: 0.09, rough: 1 },
    lines: { colors: [0x18c8ff, 0xff2fd0, 0x18c8ff, 0x18c8ff], rough: 0.3, metal: 0, glow: 2.6, depth: 0, wear: 0 },
    wear: { scratch: 0.6, dust: 0.004, dustColor: 0x8fa0b8 },
    rail: { bump: 0.00004, coat: 0.45, coatRough: 0.3, tint: 0xffffff, strip: { color: 0x18c8ff, color2: 0xff2fd0, glow: 2.2, v: 0.0200, half: 0.0014 } },
    ditch: { tint: 0x9a9aa4, coat: 0.6, dust: 0, dustColor: 0x000000 },
    peg: { kind: 'sleeve', body: 0x0a1418, bodyRough: 0.25, bodyMetal: 0, pin: 0xaab0b8, pinRough: 0.25, pinMetal: 1, glow: [0x18c8ff, 0xff2fd0] },
    discs: [
      { light: 0x0b7fb0, dark: 0x086a96, mark: 0xd8f8ff, worn: 0x0b7fb0, wear: 0, rough: 0.12, coat: 1, glow: 0.5 },
      { light: 0xb01488, dark: 0x930f72, mark: 0xffe0f8, worn: 0xb01488, wear: 0, rough: 0.12, coat: 1, glow: 0.5 },
    ],
  },
  terrazzo: {
    bounce: 0xddd5c8, ground: [0xdfd8cb, 0xc3aa94],
    surface: { bump: 0.00003, coat: 0.45, coatRough: 0.14, rough: 1 },
    lines: { colors: [0x8a3a1a, 0x8a3a1a, 0x8a3a1a, 0x8a3a1a], rough: 0.4, metal: 0.2, glow: 0, depth: 0.00004, wear: 0.02, veil: [0xe9e2d6, 0.7, 0.3] },
    wear: { scratch: 0.8, dust: 0.05, dustColor: 0xffffff },
    rail: { bump: 0.00014, coat: 0.25, coatRough: 0.35, tint: 0xffffff },
    ditch: { tint: 0xe6ddd2, coat: 0.1, dust: 0.03, dustColor: 0xffffff },
    peg: { kind: 'post', body: 0xd8946c, bodyRough: 0.24, bodyMetal: 1, pin: 0x1a1613, pinRough: 0.6, pinMetal: 0 },
    discs: [
      { light: 0x4d7853, dark: 0x345a3b, mark: 0xf0e8d8, worn: 0xc9b48e, wear: 0.25, rough: 0.55, coat: 0.15 },
      { light: 0xb5522d, dark: 0x8c3a1b, mark: 0xf0e8d8, worn: 0xd9ab80, wear: 0.25, rough: 0.55, coat: 0.15 },
    ],
  },
  glass: {
    bounce: 0x15131c, ground: [0x4f3629, 0x39251b, 0x282c92, 0xa7161e, 0xd98f2f, 0x2f66bb],
    surface: { bump: 0.00006, coat: 0.7, coatRough: 0.16, rough: 1 },
    lines: { colors: [0xe6bd66, 0xe6bd66, 0xe6bd66, 0xe6bd66], rough: 0.32, metal: 0.8, glow: 0, depth: 0.00004, wear: 0.02, veil: [0x0c0908, 0.55, 0] },
    wear: { scratch: 1, dust: 0.03, dustColor: 0xf0e6d8 },
    glass: { lamp: 0.8, spill: 6.0 },
    rail: { bump: 0.00008, coat: 0.5, coatRough: 0.24, tint: 0xffffff, strip: { color: 0xe6bd66, color2: 0xe6bd66, glow: 0, v: 0.0492, half: 0.0010 } },
    ditch: { tint: 0xa09890, coat: 0.12, dust: 0.03, dustColor: 0xf0e6d8 },
    peg: { kind: 'capped', body: 0x08070a, bodyRough: 0.42, bodyMetal: 0, pin: 0xfff6dc, pinRough: 0.5, pinMetal: 0 }, // black with an ivory cap: brass and ivory both took on the colours of the glass and were lost
    discs: [
      { light: 0xf4ecd9, dark: 0xe0d2b4, mark: 0x1c4fc0, worn: 0xf8f2e2, wear: 0.1, rough: 0.36, coat: 0.5, band: 0.00045 },
      { light: 0x232126, dark: 0x100f12, mark: 0xe2a236, worn: 0xa8884e, wear: 0.55, rough: 0.52, coat: 0.3, band: 0.0007 },
    ],
  },
};
