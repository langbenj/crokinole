/** What the hand feels, on phones that can: very short, and only for what the player himself does. Whether it may is the engine's business. */
import { speedToPower } from '@crok/shared';

/** Milliseconds. Many motors do not even start in less than ten. */
export const buzzMs = (kind: string, speed: number): number => (kind === 'down' ? 10 : kind === 'flick' ? Math.round(12 + 14 * Math.min(1, Math.max(0, speedToPower(Number.isFinite(speed) ? speed : 0)))) : kind === 'hole' ? 32 : kind === 'notch' ? (speed >= 1 ? 22 : 11) : 0);
export function buzz(kind: string, speed: number): void {
  const ms = buzzMs(kind, speed); if (!ms) return;
  try { if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(ms); } catch { /* some browsers forbid it: then nothing */ }
}
