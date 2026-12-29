/** Runs one match on screen: takes the server's messages in order, plays each shot, settles on the server's board. */
import { applyShot, resolveShot, scoreRound, type AimPreview, type GameState, type Pose, type Ruling, type Seat, type ServerMsg, type Shot, type SimResult } from './core.ts';
import type { MatchHud, UiApi } from '../contracts.ts';
import type { Session } from '../net.ts';
import type { GameScene } from './scene.ts';
import { safely } from './parts.ts';
import { judgeRound, type Moment } from '../people/moments.ts';

type Play = Extract<ServerMsg, { t: 'state' | 'shot' | 'timeout' }>;
/**
 * Why a shot does not count, whose it was, and what comes off with it. The ruling alone says so; nothing is judged here again.
 * other: the name of the player across the table. No he or she: anybody may sit there. The reason is one line, what comes of it the next.
 */
export function verdictWords(r: Ruling, shooter: number, mine: boolean, other: string): string {
  const more = r.removed.filter((id) => id !== shooter).length, off = more ? `comes off, and so ${more > 1 ? 'do the discs' : 'does the disc'} it moved.` : 'comes off.';
  if (r.reason === 'missed_opponent') return mine ? `You did not touch one of ${other}’s discs.\nYour shot ${off}` : `${other} did not touch one of your discs.\nThe shot ${off}`;
  if (r.reason === 'not_in_fifteen') return `With none of ${mine ? `${other}’s` : 'your'} discs on the board, ${mine ? 'your' : `${other}’s`} shot must stay in the center ring.\nIt ${off}`;
  return timeoutWords(mine, other);
}
export const timeoutWords = (mine: boolean, other: string) => (mine ? 'Out of time. Your disc is lost.' : `${other} ran out of time. The disc is lost.`);
/** How long the table stays with a bad shot of mine before the turn goes over, ms: the discs are marked, then lifted off. Cut short by whatever comes from the other side. */
export const HOLD = 1700;

export class Table {
  state: GameState | null = null; me: Seat = 0; names: [string, string] = ['', '']; connected: [boolean, boolean] = [true, true];
  private seq = -1; private deadline: number | null = null; private queue: Play[] = []; private busy = false; private closed = false;
  /** My shot, already on its way before the server has answered. */
  private guess: { seq: number; shot: Shot; done: Promise<void> } | null = null; private rulingT = 0; rematch: [boolean, boolean] = [false, false];
  /** Where the other player's hand is in the newest turn, which may not be on screen yet: he sends it again only when it moves. */
  private hand: AimPreview | null = null;
  constructor(private scene: GameScene, private ui: UiApi, readonly session: Session, private skew: () => number) {}

  hud(): MatchHud { return { state: this.state!, me: this.me, names: this.names, deadline: this.deadline, clockSkew: this.skew(), connected: this.connected, online: this.session.online }; }
  /** The other player's line dropped or came back. While the one to move is away the server stops the clock and says no more about it. */
  peer(on: boolean) { this.connected = [...this.connected]; this.connected[this.me === 0 ? 1 : 0] = on; if (!on && this.state && this.state.turn !== this.me) this.deadline = null; this.refresh(); }
  refresh() { if (this.state && !this.closed) safely('ui.hud', () => this.ui.hud(this.hud())); }
  /** The other player asks for a rematch. */
  get wanted() { return this.rematch[this.me === 0 ? 1 : 0]; }
  pose(pose: Pose, aim?: AimPreview) { if (aim) this.hand = aim; this.scene.setOpponent(aim ? { pose, aim } : { pose }); }
  /** The match is decided, even if the last shot is still being shown. */
  get over() { return (this.queue[this.queue.length - 1]?.state ?? this.state)?.phase === 'game_end' || this.ending; }
  private ending = false;
  close() { this.closed = true; this.queue = []; this.skip?.(); clearTimeout(this.rulingT); this.scene.setTurn(false, null); }

  take(m: Play) {
    // Nothing has changed since: somebody's line came back. What I did last may have been lost with it, so say it again; the number keeps it from counting twice.
    if (m.t === 'state' && m.seq === this.seq) { this.deadline = m.deadline; if (this.guess) this.session.shot(m.seq, this.guess.shot); this.refresh(); return; }
    this.hand = null;
    if (m.state.phase === 'game_end') this.ending = true; else this.ending = false;
    // A snapshot replaces everything that was waiting: this is a new round or a return after a lost line.
    if (m.t === 'state') this.queue = [];
    this.queue.push(m); this.skip?.(); void this.run();
  }
  private async run() {
    if (this.busy) return; this.busy = true;
    try { while (this.queue.length && !this.closed) { const m = this.queue.shift()!; try { await this.one(m); } catch (e) { console.error('[game] message', e); if (!this.closed) this.settle(m); } } } finally { this.busy = false; }
  }
  private async one(m: Play) {
    const g = this.guess;
    if (m.t === 'shot') {
      this.seq = m.seq;
      if (g && m.seat === this.me && m.seq === g.seq + 1 && g.shot.place === m.shot.place && g.shot.aim === m.shot.aim && g.shot.power === m.shot.power && g.shot.wax === m.shot.wax) { await g.done; this.guess = null; }
      else {
        this.guess = null; const before = this.state; if (!before) { this.settle(m); return; }
        const r = applyShot(before, m.shot); this.watch(m.seat, r.sim, m.ruling); await this.scene.play(before.board, m.seat, before.nextDiscId, r.sim, m.ruling, m.shot.wax);
      }
      if (this.closed) return; this.verdict(m);
      // My own next turn never waits for this: the clock is running, and the message stays up over it.
      if (!m.ruling.valid && !(m.state.phase === 'aiming' && m.state.turn === this.me)) { safely('ui.hud', () => this.ui.hud({ ...this.hud(), state: m.state, deadline: m.deadline })); await this.hold(HOLD); if (this.closed) return; }
    } else { this.guess = null; this.seq = m.seq; if (m.t === 'timeout') this.say(timeoutWords(m.seat === this.me, this.other), m.seat); }
    this.settle(m);
  }
  /** The server's word is final. */
  private settle(m: Play) {
    const st = m.state, was = this.state; this.state = st; this.seq = m.seq; this.deadline = m.deadline; this.scene.setTally(st.twenties, st.shotsLeft); this.scene.setBoard(st.board); this.arm();
    if (m.t === 'state' && (was?.phase === 'game_end' || !was)) this.rematch = [false, false];
    if (m.t === 'state' || !this.lastSaid) this.ui.ruling(null); else this.ui.ruling(...this.lastSaid); this.lastSaid = null; this.ui.show('match'); this.refresh();
    if (st.phase === 'round_end' && was?.phase !== 'round_end') { const sc = st.history[st.history.length - 1] ?? scoreRound(st); this.ui.roundEnd(sc, this.hud()); this.scene.showScoring(sc, st); this.feel(judgeRound(sc, this.me === 0 ? 1 : 0)); } else if (st.phase !== 'round_end') this.scene.endScoring?.();
    if (st.phase === 'aiming' && was?.phase === 'round_end') { const r = st.history[st.history.length - 1], m = r && judgeRound(r, this.me === 0 ? 1 : 0); if (m && m.much > 0.5) this.feel({ ...m, kind: 'after' }); } // the eyes come back to him
    if (st.phase === 'game_end') this.finish();
  }
  private lastSaid: [string, Seat?] | null = null;
  /** who: the player it is about, if it is about one. */
  private say(t: string | null, who?: Seat) { this.lastSaid = t ? [t, who] : null; this.ui.ruling(t, who); clearTimeout(this.rulingT); if (t) this.rulingT = window.setTimeout(() => this.ui.ruling(null), who === undefined ? 3600 : 4400); }
  rename(n: [string, string]) { this.names = n; this.refresh(); }
  private get other() { return this.names[this.me === 0 ? 1 : 0]; }
  private skip: (() => void) | null = null;
  private hold(ms: number) { return this.queue.length ? Promise.resolve() : new Promise<void>((ok) => { const go = () => { clearTimeout(id); this.skip = null; ok(); }, id = setTimeout(go, ms); this.skip = go; }); }
  private arm() {
    const st = this.state!, live = st.phase === 'aiming'; this.scene.setTurn(live && st.turn === this.me, live ? st.nextDiscId : null);
    this.scene.setOpponent({ aim: live && st.turn !== this.me ? this.hand : null, mood: live ? (st.turn === this.me ? 'waiting' : 'aiming') : 'waiting' });
  }
  private watch(seat: Seat, sim: SimResult, ruling: Ruling) { this.scene.setOpponent({ aim: null, mood: 'watching' }); void seat; void sim; void ruling; }
  private verdict(m: Extract<Play, { t: 'shot' }>) {
    const r = m.ruling, t = r.twenties[0] + r.twenties[1];
    if (!r.valid && r.reason) this.say(verdictWords(r, m.state.nextDiscId - 1 /* the disc just shot */, m.seat === this.me, this.other), m.seat); else if (t) this.say('Twenty!'); else this.say(null);
  }
  /** The man across the table has his own view of it. */
  private feel(m: Moment | null) { if (m) this.scene.setOpponent({ moment: m }); }
  finish() { const st = this.state!; if (st.winner !== undefined) this.scene.celebrate(); // no winner = a drawn game
    this.ui.gameEnd(this.hud(), this.wanted); this.scene.setOpponent({ mood: st.winner === undefined ? 'waiting' : st.winner === this.me ? 'gutted' : 'happy' }); if (st.winner !== undefined && st.endReason !== 'forfeit') this.feel({ kind: 'match', own: st.winner !== this.me, much: 1 }); }

  /** My release. The disc leaves at once; the server's answer is checked against it when it comes. */
  shoot(raw: Shot) {
    const st = this.state; if (!st || st.phase !== 'aiming' || st.turn !== this.me || this.guess || this.closed) return;
    const shot = resolveShot(st.board, this.me, raw), r = applyShot(st, shot); this.watch(this.me, r.sim, r.ruling);
    // The guess has to stand before the shot is sent: an answer can come back within this very call, and would otherwise play the shot a second time and cut the first one off.
    const seq = this.seq; this.guess = { seq, shot, done: this.scene.play(st.board, this.me, st.nextDiscId, r.sim, r.ruling, shot.wax) }; this.session.shot(seq, shot);
  }
  /** The server would not have it: put everything back as it was. */
  refused() {
    if (!this.guess || !this.state || this.guess.seq !== this.seq || this.queue.length) return; // answered already
    this.guess = null; this.scene.setTurn(false, null); /* or the disc that flew would not be laid out again */ this.scene.setTally(this.state.twenties, this.state.shotsLeft); this.scene.setBoard(this.state.board); this.arm(); this.refresh();
  }
}
