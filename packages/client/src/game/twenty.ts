/** A twenty that counts: the lip of the hole glows warmly for under a second. The light itself is in the surface shader (board/materials.ts, uTwenty). */
export const GLOW = { rise: 0.1, stay: 0.3, end: 0.85, still: 0.6, /** Under the fountain it burns on as long as the sparks fly. */ long: { stay: 1.7, end: 2.9 } } as const;

export class TwentyGlow {
  private t: number = GLOW.long.end; private stay: number = GLOW.stay; private end: number = GLOW.end;
  start(long = false): void { this.t = 0; ({ stay: this.stay, end: this.end } = long ? GLOW.long : GLOW); }
  /** How strong it is now, 0..1. still: one quiet light, on and off, without swelling or fading. */
  update(dt: number, still = false): number {
    if (this.t >= this.end) return 0; this.t += dt; const t = this.t; if (t >= this.end) return 0; if (still) return GLOW.still;
    const k = t < GLOW.rise ? t / GLOW.rise : t < this.stay ? 1 : 1 - (t - this.stay) / (this.end - this.stay); return k * k * (3 - 2 * k);
  }
}
