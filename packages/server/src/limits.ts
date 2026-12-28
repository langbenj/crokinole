import type { Clock } from './clock.ts';

export class TokenBucket {
  private tokens: number;
  private at: number;
  constructor(private readonly clock: Clock, private readonly perSecond: number, private readonly burst: number) {
    this.tokens = burst;
    this.at = clock.now();
  }
  take(): boolean {
    const now = this.clock.now();
    // Math.max guards against the wall clock stepping backwards.
    this.tokens = Math.min(this.burst, this.tokens + (Math.max(0, now - this.at) / 1000) * this.perSecond);
    this.at = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
  full(): boolean {
    return this.tokens + (Math.max(0, this.clock.now() - this.at) / 1000) * this.perSecond >= this.burst;
  }
}

/** One bucket per key, forgotten once full again. */
export class KeyedBuckets {
  private readonly map = new Map<string, TokenBucket>();
  constructor(private readonly clock: Clock, private readonly perSecond: number, private readonly burst: number) {}
  take(key: string): boolean {
    let b = this.map.get(key);
    if (!b) {
      if (this.map.size > 10_000) this.sweep();
      b = new TokenBucket(this.clock, this.perSecond, this.burst);
      this.map.set(key, b);
    }
    return b.take();
  }
  sweep(): void {
    for (const [k, b] of this.map) if (b.full()) this.map.delete(k);
  }
}
