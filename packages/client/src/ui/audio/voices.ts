/** Who may sound: a rack of discs that breaks up is one clatter and not forty sounds on top of each other. Plain bookkeeping, no audio in here. */
export const VOICES = 14;
/** So many of one kind at once; a further one takes the place of the faintest. */
export const SAME = 5;
/** Two of a kind closer together than this are one to the ear, seconds. */
export const MERGE = 0.012;
/** After this long a knock has lost most of what it had, seconds. */
const FADE = 0.06;

interface Voice { kind: string; force: number; at: number; end: number }
export class Voices {
  private all: Array<Voice | null> = Array.from({ length: VOICES }, () => null);
  /** The place to play in, or null if nobody would hear it. cut: when whatever is still in that place has to stop. */
  ask(kind: string, force: number, at: number, length: number): { slot: number; cut: number } | null {
    const put = (slot: number, cut: number) => { this.all[slot] = { kind, force, at, end: at + length }; return { slot, cut }; };
    const twin = this.all.findIndex((v) => v?.kind === kind && Math.abs(v.at - at) < MERGE);
    if (twin >= 0) { const v = this.all[twin]!; return force > v.force ? put(twin, Math.min(at, v.at)) : null; } // the harder one stands for both
    const live = this.all.flatMap((v, i) => (v && v.end > at ? [i] : [])), same = live.filter((i) => this.all[i]!.kind === kind), full = same.length >= SAME;
    if (!full && live.length < VOICES) return put(this.all.findIndex((v) => !v || v.end <= at), at);
    const left = (i: number) => { const v = this.all[i]!; return v.force * Math.exp(-Math.max(0, at - v.at) / FADE); };
    const faint = (full ? same : live).reduce((a, i) => (left(i) < left(a) ? i : a));
    return left(faint) < force ? put(faint, at) : null;
  }
  /** How many sound at this moment. */
  live(at: number) { return this.all.filter((v) => v && v.at <= at && v.end > at).length; }
}
