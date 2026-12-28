/** Runs one match on screen: takes the server's messages in order, plays each shot, settles on the server's board. */
import { applyShot, resolveShot, scoreRound, type AimPreview, type GameState, type Pose, type Ruling, type Seat, type ServerMsg, type Shot, type SimResult } from './core.ts';
import type { MatchHud, UiApi } from '../contracts.ts';
import type { Session } from '../net.ts';
import type { GameScene } from './scene.ts';
import { safely } from './parts.ts';

type Play = Extract<ServerMsg, { t: 'state' | 'shot' | 'timeout' }>;
const REASON = { missed_opponent: 'No opposing disc touched. The shot comes off.', not_in_fifteen: 'With no opposing disc on the board, the shot must stay in the centre ring.', timeout: 'Out of time.' } as const;

export class Table {
  state: GameState | null = null; me: Seat = 0; names: [string, string] = ['', '']; connected: [boolean, boolean] = [true, true];
  private seq = -1; private deadline: number | null = null; private queue: Play[] = []; private busy = false; private closed = false;
  /** My shot, already on its way before the server has answered. */
  private guess: { seq: number; shot: Shot; done: Promise<void> } | null = null; private rulingT = 0; rematch: [boolean, boolean] = [false, false];
  /** The state in which I went off my chair. */
  private fell = -1;
  /** Where the other player's hand is in the newest turn, which may not be on screen yet: he sends it again only when it moves. */
  private hand: AimPreview | null = null;
  constructor(private scene: GameScene, private ui: UiApi, readonly session: Session, private skew: () => number) {}

  hud(): MatchHud { return { state: this.state!, me: this.me, names: this.names, deadline: this.deadline, clockSkew: this.skew(), connected: this.connected }; }
  /** The other player's line dropped or came back. While the one to move is away the server stops the clock and says no more about it. */
  peer(on: boolean) { this.connected = [...this.connected]; this.connected[this.me === 0 ? 1 : 0] = on; if (!on && this.state && this.state.turn !== this.me) this.deadline = null; this.refresh(); }
  refresh() { if (this.state && !this.closed) safely('ui.hud', () => this.ui.hud(this.hud())); }
  /** The other player asks for a rematch. */
  get wanted() { return this.rematch[this.me === 0 ? 1 : 0]; }
  pose(pose: Pose, aim?: AimPreview) { if (aim) this.hand = aim; this.scene.setOpponent(aim ? { pose, aim } : { pose }); }
  /** The match is decided, even if the last shot is still being shown. */
  get over() { return (this.queue[this.queue.length - 1]?.state ?? this.state)?.phase === 'game_end' || this.ending; }
  private ending = false;
  close() { this.closed = true; this.queue = []; clearTimeout(this.rulingT); this.scene.setTurn(false, null); }

  take(m: Play) {
    // Nothing has changed since: somebody's line came back. What I did last may have been lost with it, so say it again; the number keeps it from counting twice.
    if (m.t === 'state' && m.seq === this.seq) { this.deadline = m.deadline; if (this.guess) this.session.shot(m.seq, this.guess.shot); else if (this.fell === m.seq) this.session.scratch(m.seq); this.refresh(); return; }
    this.hand = null;
    if (m.state.phase === 'game_end') this.ending = true; else this.ending = false;
    // A snapshot replaces everything that was waiting: this is a new round or a return after a lost line.
    if (m.t === 'state') this.queue = [];
    this.queue.push(m); void this.run();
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
      if (this.closed) return; this.verdict(m.seat, m.ruling);
    } else { this.guess = null; this.seq = m.seq; if (m.t === 'timeout') this.say(m.why === 'scratch' ? (m.seat === this.me ? 'Both cheeks left the chair. You lose the disc and the turn.' : `${this.names[m.seat]} fell off the chair. Scratch.`) : m.seat === this.me ? 'Out of time. The disc is lost.' : `${this.names[m.seat]} ran out of time.`); if (m.t === 'timeout' && m.why === 'scratch' && m.seat !== this.me) { await this.scene.tumble(); if (this.closed) return; } }
    this.settle(m);
  }
  /** The server's word is final. */
  private settle(m: Play) {
    const st = m.state, was = this.state; this.state = st; this.seq = m.seq; this.deadline = m.deadline; this.scene.setTally(st.twenties, st.shotsLeft); this.scene.setBoard(st.board); this.arm();
    if (m.t === 'state' && (was?.phase === 'game_end' || !was)) this.rematch = [false, false];
    this.ui.ruling(m.t === 'state' ? null : this.lastSaid); this.lastSaid = null; this.ui.show('match'); this.refresh();
    if (st.phase === 'round_end' && was?.phase !== 'round_end') { const sc = st.history[st.history.length - 1] ?? scoreRound(st); this.ui.roundEnd(sc, this.hud()); void this.scene.showScoring(sc, st); }
    if (st.phase === 'game_end') this.finish();
  }
  private lastSaid: string | null = null;
  private say(t: string | null) { this.lastSaid = t; this.ui.ruling(t); clearTimeout(this.rulingT); if (t) this.rulingT = window.setTimeout(() => this.ui.ruling(null), 3600); }
  private arm() {
    const st = this.state!, live = st.phase === 'aiming'; this.scene.setTurn(live && st.turn === this.me, live ? st.nextDiscId : null);
    this.scene.setOpponent({ aim: live && st.turn !== this.me ? this.hand : null, mood: live ? (st.turn === this.me ? 'waiting' : 'aiming') : 'waiting' });
  }
  private watch(seat: Seat, sim: SimResult, ruling: Ruling) { this.scene.setOpponent({ aim: null, mood: 'watching' }); void seat; void sim; void ruling; }
  private verdict(seat: Seat, r: Ruling) {
    const t = r.twenties[0] + r.twenties[1]; void seat;
    if (!r.valid && r.reason) this.say(REASON[r.reason]); else if (t) this.say('Twenty!'); else this.say(null);
  }
  finish() { const st = this.state!; if (st.winner !== undefined) this.scene.celebrate(); // no winner = a drawn game
    this.ui.gameEnd(this.hud(), this.wanted); this.scene.setOpponent({ mood: st.winner === undefined ? 'waiting' : st.winner === this.me ? 'gutted' : 'happy' }); }

  /** My release. The disc leaves at once; the server's answer is checked against it when it comes. */
  shoot(raw: Shot) {
    const st = this.state; if (!st || st.phase !== 'aiming' || st.turn !== this.me || this.guess || this.fell === this.seq || this.closed) return;
    const shot = resolveShot(st.board, this.me, raw), r = applyShot(st, shot); this.watch(this.me, r.sim, r.ruling);
    // The guess has to stand before the shot is sent: an answer can come back within this very call, and would otherwise play the shot a second time and cut the first one off.
    const seq = this.seq; this.guess = { seq, shot, done: this.scene.play(st.board, this.me, st.nextDiscId, r.sim, r.ruling, shot.wax) }; this.session.shot(seq, shot);
  }
  /** Off the chair: the turn goes to the other player. */
  scratch() { const st = this.state; if (st?.phase === 'aiming' && st.turn === this.me && !this.guess && !this.closed) { this.fell = this.seq; this.session.scratch(this.seq); } }
  /** The server would not have it: put everything back as it was. */
  refused() {
    if (!this.guess || !this.state || this.guess.seq !== this.seq || this.queue.length) return; // answered already
    this.guess = null; this.scene.setTurn(false, null); /* or the disc that flew would not be laid out again */ this.scene.setTally(this.state.twenties, this.state.shotsLeft); this.scene.setBoard(this.state.board); this.arm(); this.refresh();
  }
}
