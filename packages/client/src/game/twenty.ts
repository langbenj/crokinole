/** A twenty that counts: the lip of the hole glows warmly for under a second. The light itself is in the surface shader (board/materials.ts, uTwenty). */
export const GLOW = { rise: 0.1, stay: 0.3, end: 0.85, still: 0.6 } as const;

export class TwentyGlow {
  private t: number = GLOW.end;
  start(): void { this.t = 0; }
  /** How strong it is now, 0..1. still: one quiet light, on and off, without swelling or fading. */
  update(dt: number, still = false): number {
    if (this.t >= GLOW.end) return 0; this.t += dt; const t = this.t; if (t >= GLOW.end) return 0; if (still) return GLOW.still;
    const k = t < GLOW.rise ? t / GLOW.rise : t < GLOW.stay ? 1 : 1 - (t - GLOW.stay) / (GLOW.end - GLOW.stay); return k * k * (3 - 2 * k);
  }
}
