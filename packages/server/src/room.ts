import { applyShot, applyTimeout, forfeit, newGame, nextRound, resolveShot } from '@crok/shared';
import type { AimPreview, DiscId, EnvironmentId, GameState, PlayerInfo, Pose, Reaction, Seat, ServerMsg, Shot, SkinId } from '@crok/shared';
import type { Clock } from './clock.ts';
import type { GameConfig } from './config.ts';

/** What a room or the lobby needs from a connection. The WebSocket gateway and the tests each implement it. */
export interface Peer {
  readonly ip: string;
  send(msg: ServerMsg): void;
  isOpen(): boolean;
  /** Ends the connection because the same seat was opened elsewhere. */
  replace(): void;
  /** Checks that the other end really answers. */
  probe(timeoutMs: number, done: (alive: boolean) => void): void;
}

interface Slot {
  token: string;
  name: string;
  disc: DiscId;
  peer: Peer | null;
  graceUntil: number | null;
  cancelGrace: (() => void) | null;
  wantsRematch: boolean;
}

export interface RoomDeps {
  clock: Clock;
  cfg: GameConfig;
  newToken: () => string;
  /** Who starts the first game. */
  pickStarter: () => Seat;
  onClosed: (room: Room) => void;
}

const other = (s: Seat): Seat => (s === 0 ? 1 : 0);
const SEATS: readonly Seat[] = [0, 1];

/** One table: two seats, one game at a time, all clocks. Knows nothing about sockets. */
export class Room {
  readonly slots: [Slot | null, Slot | null] = [null, null];
  /** null until both players have been present. */
  state: GameState | null = null;
  /** Number of the current state. Grows with every change of state, also across rematches. */
  seq = 0;
  deadline: number | null = null;
  closed = false;

  private gameStarter: Seat | null = null;
  /** Time left for the player to move while the clock is stopped. */
  private pausedMs: number | null = null;
  private pausesThisTurn = 0;
  private idleTurns = 0;
  /** Someone has gone for good, so the game is over and the room only waits to tell the other player. */
  private abandoned = false;
  /** The one running timer for the turn, the round pause or idleness. */
  private cancelTimer: (() => void) | null = null;

  constructor(readonly code: string, readonly skin: SkinId, readonly env: EnvironmentId, private readonly deps: RoomDeps) {}

  // ---- seats ----

  /** One player at an open table, nothing begun. */
  get waiting(): boolean {
    return !this.closed && !this.abandoned && !this.state && this.slots.filter(Boolean).length === 1;
  }

  /** Seats a player without telling anyone. Call announce() when everyone who arrives together is seated. */
  seat(peer: Peer, name: string, disc: DiscId = 'board'): Seat | null {
    const seat = SEATS.find((s) => !this.slots[s]);
    if (this.closed || this.state || this.abandoned || seat === undefined) return null;
    this.slots[seat] = { token: this.deps.newToken(), name, disc, peer, graceUntil: null, cancelGrace: null, wantsRematch: false };
    return seat;
  }

  announce(): void {
    for (const s of SEATS) this.sendRoom(s);
    for (const s of SEATS) this.sendPeerIfAway(s);
    this.startIfReady();
    if (!this.state) this.setTimer(this.deps.cfg.waitingIdleMs, () => this.close('idle'));
  }

  /** The connection of this seat is gone. Ignored when a newer connection already holds the seat. */
  drop(seat: Seat, peer: Peer): void {
    const slot = this.slots[seat];
    if (this.closed || !slot || slot.peer !== peer) return;
    slot.peer = null;
    const hold = this.state ? this.deps.cfg.reconnectMs : this.deps.cfg.waitingHoldMs;
    slot.graceUntil = this.deps.clock.now() + hold;
    slot.cancelGrace = this.deps.clock.after(hold, () => this.gone(seat));
    this.pauseIfAway(seat);
    this.send(other(seat), { t: 'peer', connected: false, graceUntil: slot.graceUntil });
  }

  /** A player is back, or asks again from another tab. The newest connection wins. */
  resume(seat: Seat, peer: Peer): void {
    const slot = this.slots[seat];
    if (this.closed || !slot) return;
    const old = slot.peer;
    const wasAway = old === null;
    slot.peer = peer;
    slot.cancelGrace?.();
    slot.cancelGrace = null;
    slot.graceUntil = null;
    if (old && old !== peer) old.replace();

    this.sendRoom(seat);
    if (this.abandoned) {
      this.sendState(seat);
      this.close('peer_left');
      return;
    }
    const restarted = this.restartClock(seat);
    if (this.state) this.sendState(seat);
    this.sendPeerIfAway(seat);
    for (const s of SEATS) if (this.slots[s]?.wantsRematch) peer.send({ t: 'rematch_wanted', seat: s });
    if (wasAway) this.send(other(seat), { t: 'peer', connected: true });
    // Same seq as before: the other player only learns the deadline, which they stopped showing when the line went.
    if (restarted || wasAway) this.sendState(other(seat));
    this.startIfReady();
  }

  leave(seat: Seat): void {
    if (!this.closed && this.slots[seat]) this.gone(seat);
  }

  close(reason: 'peer_left' | 'idle' | 'server_shutdown'): void {
    if (this.closed) return;
    this.closed = true;
    this.stopTimer();
    for (const slot of this.slots) {
      slot?.cancelGrace?.();
      slot?.peer?.send({ t: 'closed', reason });
    }
    this.deps.onClosed(this);
  }

  /** Left on purpose, or did not come back in time. */
  private gone(seat: Seat): void {
    const slot = this.slots[seat];
    if (this.closed || !slot) return;
    slot.cancelGrace?.();
    this.slots[seat] = null;
    const rest = this.slots[other(seat)];
    if (this.state && this.state.phase !== 'game_end') {
      this.stopTimer();
      this.stopClock();
      this.setState(forfeit(this.state, seat));
      this.abandoned = true;
      this.sendState(other(seat));
      // The winner is away too: keep the result until they return or their own hold runs out.
      if (rest && !rest.peer) return;
    }
    this.close('peer_left');
  }

  // ---- play ----

  shot(seat: Seat, seq: number, wanted: Shot): void {
    const st = this.state;
    if (this.closed || !st || st.phase !== 'aiming') return this.fail(seat, 'not_your_turn', 'No shot can be taken now');
    if (seq !== this.seq) return this.fail(seat, 'stale', 'The game has moved on');
    if (st.turn !== seat) return this.fail(seat, 'not_your_turn', 'It is not your turn');
    const now = this.deps.clock.now();
    if (this.deadline !== null && now >= this.deadline + this.deps.cfg.deadlineGraceMs) {
      this.timeOut();
      return this.fail(seat, 'stale', 'Out of time');
    }
    // What is really played: moved off any disc in the way. The opponent sees the hand in the right place.
    const shot = resolveShot(st.board, seat, wanted);
    const { state, sim, ruling } = applyShot(st, shot);
    this.idleTurns = 0;
    this.setState(state);
    this.schedule(now + sim.duration * 1000 + this.deps.cfg.settleMs);
    this.broadcast({ t: 'shot', seq: this.seq, seat, shot, ruling, state, deadline: this.deadline, serverNow: now });
  }

  /** The player to move fell off the chair. Too late or out of turn it means nothing. */
  scratch(seat: Seat, seq: number): void {
    const st = this.state;
    if (this.closed || !st || st.phase !== 'aiming' || seq !== this.seq || st.turn !== seat) return;
    this.idleTurns = 0;
    this.loseTurn('scratch');
  }

  pose(seat: Seat, pose: Pose, aim?: AimPreview): void {
    const mayAim = aim && this.state?.phase === 'aiming' && this.state.turn === seat;
    this.send(other(seat), mayAim ? { t: 'pose', pose, aim } : { t: 'pose', pose });
  }

  react(seat: Seat, r: Reaction): void {
    this.send(other(seat), { t: 'react', r });
  }

  rematch(seat: Seat): void {
    const slot = this.slots[seat];
    if (this.closed || !slot || this.state?.phase !== 'game_end' || slot.wantsRematch) return;
    slot.wantsRematch = true;
    this.broadcast({ t: 'rematch_wanted', seat });
    this.startIfReady();
  }

  // ---- game flow ----

  private startIfReady(): void {
    const [a, b] = this.slots;
    if (this.closed || this.abandoned || !a?.peer || !b?.peer) return;
    if (this.state && !(this.state.phase === 'game_end' && a.wantsRematch && b.wantsRematch)) return;
    a.wantsRematch = b.wantsRematch = false;
    this.gameStarter = this.gameStarter === null ? this.deps.pickStarter() : other(this.gameStarter);
    this.idleTurns = 0;
    this.setState(newGame(this.gameStarter));
    this.schedule(this.deps.clock.now());
    for (const s of SEATS) this.sendState(s);
  }

  private setState(state: GameState): void {
    this.state = state;
    this.seq++;
    this.pausesThisTurn = 0;
  }

  /** Arms whatever comes next. readyAt = when both players have finished watching the last shot. */
  private schedule(readyAt: number): void {
    const { clock, cfg } = this.deps;
    this.stopTimer();
    this.stopClock();
    const st = this.state!;
    if (st.phase === 'aiming') {
      this.runClock(readyAt + cfg.shotClockMs);
      this.pauseIfAway(st.turn);
    } else if (st.phase === 'round_end') {
      this.setTimer(readyAt + cfg.roundPauseMs - clock.now(), () => {
        this.setState(nextRound(this.state!));
        this.schedule(clock.now());
        for (const s of SEATS) this.sendState(s);
      });
    } else {
      this.setTimer(cfg.endedIdleMs, () => this.close('idle'));
    }
  }

  private runClock(deadline: number): void {
    this.deadline = deadline;
    this.pausedMs = null;
    this.setTimer(deadline + this.deps.cfg.deadlineGraceMs - this.deps.clock.now(), () => this.timeOut());
  }

  private timeOut(): void {
    this.idleTurns++;
    this.loseTurn();
    if (this.idleTurns >= this.deps.cfg.maxIdleTurns) this.close('idle');
  }

  private loseTurn(why?: 'scratch'): void {
    const seat = this.state!.turn;
    this.setState(applyTimeout(this.state!));
    const now = this.deps.clock.now();
    this.schedule(why === 'scratch' ? now + this.deps.cfg.tumbleMs : now);
    this.broadcast({ t: 'timeout', seq: this.seq, seat, ...(why ? { why } : {}), state: this.state!, deadline: this.deadline, serverNow: now });
  }

  private pauseIfAway(seat: Seat): void {
    if (this.state?.phase !== 'aiming' || this.state.turn !== seat || this.slots[seat]?.peer || this.deadline === null) return;
    if (++this.pausesThisTurn > this.deps.cfg.maxPausesPerTurn) return;
    this.pausedMs = this.deadline - this.deps.clock.now();
    this.deadline = null;
    this.stopTimer();
  }

  /** True when a stopped clock runs again. */
  private restartClock(seat: Seat): boolean {
    if (this.pausedMs === null || this.state?.turn !== seat) return false;
    const { clock, cfg } = this.deps;
    const left = Math.max(cfg.minResumeMs, Math.min(this.pausedMs, cfg.shotClockMs));
    this.runClock(clock.now() + left);
    return true;
  }

  private stopClock(): void {
    this.deadline = null;
    this.pausedMs = null;
  }

  private setTimer(ms: number, fn: () => void): void {
    this.stopTimer();
    this.cancelTimer = this.deps.clock.after(ms, () => {
      this.cancelTimer = null;
      if (!this.closed) fn();
    });
  }

  private stopTimer(): void {
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  // ---- messages ----

  private send(seat: Seat, msg: ServerMsg): void {
    this.slots[seat]?.peer?.send(msg);
  }

  private broadcast(msg: ServerMsg): void {
    for (const s of SEATS) this.send(s, msg);
  }

  private fail(seat: Seat, code: 'not_your_turn' | 'stale', msg: string): void {
    this.send(seat, { t: 'error', code, msg });
  }

  private sendRoom(seat: Seat): void {
    const slot = this.slots[seat];
    if (!slot) return;
    const info = (s: Slot | null): PlayerInfo | null => s && { name: s.name, connected: s.peer !== null, disc: s.disc };
    this.send(seat, {
      t: 'room', code: this.code, seat, token: slot.token, skin: this.skin, env: this.env,
      players: [info(this.slots[0]), info(this.slots[1])],
    });
  }

  private sendState(seat: Seat): void {
    if (this.state) this.send(seat, { t: 'state', seq: this.seq, state: this.state, deadline: this.deadline, serverNow: this.deps.clock.now() });
  }

  /** Tells this seat that the other player is away, if so. */
  private sendPeerIfAway(seat: Seat): void {
    const o = this.slots[other(seat)];
    if (o && !o.peer && o.graceUntil !== null) this.send(seat, { t: 'peer', connected: false, graceUntil: o.graceUntil });
  }
}
