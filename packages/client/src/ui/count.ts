/** The count at the end of a round: which row, which disc, when. No page and no picture in here, so that it can be tested; ui/index.ts draws it. */
import { RULES, nextRound, type GameState, type RoundScore, type Seat } from '@crok/shared';
import type { Lit } from '../contracts.ts';
import type { Row } from './score.ts';

/** ms. The whole of it stays well inside RULES.roundPauseMs, after which the next round comes by itself. */
const LOOK = 1050 /* the eyes go over the board */, DISC = 95, ROW = 430, NONE = 260, TOTALS = 380, POINTS = 650;
export interface CountOut {
  /** So many of this row are counted; done: that is all of them. */
  row(i: number, n: [number, number], done: boolean): void;
  light(l: Lit | null): void; knock(pitch: number, gain: number): void;
  totals(): void; points(): void;
}
/** Runs the count, or hurries it: what is left is then done at once and in the same order, only without lights and knocks. */
export class Count {
  private beats: Array<{ wait: number; run(quiet: boolean): void }> = []; private at = 0; private timer: ReturnType<typeof setTimeout> | undefined; /** When it came to its end. */ ended = 0;
  constructor(list: Row[], me: Seat, out: CountOut, still = false) {
    let wait = LOOK;
    list.forEach((r, i) => {
      const seats: Seat[] = [me, me === 0 ? 1 : 0], n: [number, number] = [0, 0], ids: number[] = [], all = r.n[0] + r.n[1], tray = r.each === 20, whole = still || r.each === 1; let k = 0;
      const lit = (): Lit => ({ ids: [...ids], trays: tray ? [n[0], n[1]] : [0, 0] });
      const show = (pitch: number) => { const at: [number, number] = [n[0], n[1]], l = lit(), last = at[0] === r.n[0] && at[1] === r.n[1]; return (quiet: boolean) => { out.row(i, at, last); if (!quiet) { out.light(all ? l : null); out.knock(pitch, 1); } }; };
      if (!all) { this.beats.push({ wait, run: (quiet) => { out.row(i, [0, 0], true); if (!quiet) { out.light(null); out.knock(0.8, 0.45); } } }); wait = NONE; return; }
      if (whole) { n[0] = r.n[0]; n[1] = r.n[1]; ids.push(...r.ids[0], ...r.ids[1]); this.beats.push({ wait, run: show(1 + i * 0.05) }); wait = ROW + 200; return; }
      for (const s of seats) for (let j = 0; j < r.n[s]; j++) { n[s]++; if (!tray) ids.push(r.ids[s][j]!); this.beats.push({ wait: k ? DISC : wait, run: show((s === me ? 1 : 0.88) * (1 + k * 0.025)) }); k++; }
      wait = ROW;
    });
    this.beats.push({ wait: wait + TOTALS - ROW, run: (quiet) => { out.light(null); out.totals(); if (!quiet) out.knock(0.62, 1.5); } }, { wait: POINTS, run: () => { out.points(); } });
  }
  /** ms from the start to the last word. */
  get length() { return this.beats.reduce((a, b) => a + b.wait, 0); }
  start() { const b = this.beats[this.at]; if (!b) { this.ended = Date.now(); return; } this.timer = setTimeout(() => { this.at++; b.run(false); this.start(); }, b.wait); }
  /** To the end at once. False if it is there already. */
  hurry(): boolean { clearTimeout(this.timer); if (this.ended) return false; while (this.at < this.beats.length) this.beats[this.at++]!.run(true); this.ended = Date.now(); return true; }
  stop() { clearTimeout(this.timer); }
}

/** The match score as far as it may be told: what the last round brings is held back until the count has come to it. counted: so many rounds have been. */
export function known(s: GameState, counted: number): [number, number] { const r = s.phase === 'round_end' && s.history.length > counted ? s.history[s.history.length - 1]!.points : [0, 0]; return [s.points[0] - r[0]!, s.points[1] - r[1]!]; }

/** Whose column it is: always You, with the name below it if there is one. */
export const column = (names: [string, string], me: Seat, s: Seat): [string, string] => (s !== me ? [names[s], ''] : ['You', names[s] === 'Guest' || names[s] === 'You' ? '' : names[s]]);

/** Who takes the round, and what it means for the match: the rules themselves say whether that was the last one. */
export function verdict(score: RoundScore, st: GameState, me: Seat, other: string): string {
  const them: Seat = me === 0 ? 1 : 0, p = score.points, pt = (n: number) => `${n} point${n === 1 ? '' : 's'}`, round = p[me] === p[them] ? `The round is a tie: ${pt(p[me])} each.` : `${p[me] > p[them] ? 'You take' : `${other} takes`} the round and ${pt(Math.max(p[0], p[1]))}.`;
  if (st.phase !== 'round_end') return round; const n = nextRound(st), twenties = st.points[0] === st.points[1] ? ' on twenties' : '';
  if (n.phase === 'game_end') return `${round}\n${n.winner === undefined ? 'The match is a draw.' : n.winner === me ? `You win the match${twenties}.` : `${other} wins the match${twenties}.`}`;
  return st.round >= RULES.roundsPerGame ? `${round}\nLevel on points, so a tie-break comes next.` : round;
}
