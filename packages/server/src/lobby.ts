import { randomBytes, randomInt } from 'node:crypto';
import { PROTOCOL_VERSION } from '@crok/shared';
import type { ClientMsg, DiscId, EnvironmentId, Seat, ServerMsg, SkinId } from '@crok/shared';
import type { Clock } from './clock.ts';
import type { GameConfig } from './config.ts';
import { KeyedBuckets } from './limits.ts';
import { Room } from './room.ts';
import type { Peer } from './room.ts';

/** Letters only, without I, L, O and U, which are easily misread. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 5;

interface Session {
  name: string;
  skin: SkinId;
  disc: DiscId;
  env: EnvironmentId;
  greeted: boolean;
  queued: boolean;
  /** Being checked for pairing right now. */
  probing: boolean;
  at: { room: Room; seat: Seat } | null;
}

export interface LobbyOptions {
  clock: Clock;
  cfg: GameConfig;
  pickStarter?: () => Seat;
  newCode?: () => string;
}

/** Who is connected, who is queued, and which rooms exist. Transport-free: peers come and go through connect() and disconnect(). */
export class Lobby {
  private readonly sessions = new Map<Peer, Session>();
  private readonly rooms = new Map<string, Room>();
  private readonly tokens = new Map<string, { room: Room; seat: Seat }>();
  private queue: Peer[] = [];
  private stopping = false;
  /** Wrong codes and wrong tokens per address, so that codes cannot be guessed by trying. */
  private readonly misses: KeyedBuckets;
  private readonly creations: KeyedBuckets;
  private readonly clock: Clock;
  private readonly cfg: GameConfig;
  private readonly pickStarter: () => Seat;
  private readonly newCode: () => string;

  constructor(opts: LobbyOptions) {
    this.clock = opts.clock;
    this.cfg = opts.cfg;
    this.pickStarter = opts.pickStarter ?? (() => (randomInt(2) as Seat));
    this.newCode = opts.newCode ?? (() => Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join(''));
    this.misses = new KeyedBuckets(this.clock, 0.5, 20);
    this.creations = new KeyedBuckets(this.clock, 0.5, 20);
  }

  get stats(): { players: number; rooms: number; queued: number } {
    return { players: this.sessions.size, rooms: this.rooms.size, queued: this.queue.length };
  }

  connect(peer: Peer): void {
    this.sessions.set(peer, { name: 'Guest', skin: 'maple', disc: 'board', env: 'bar', greeted: false, queued: false, probing: false, at: null });
  }

  disconnect(peer: Peer): void {
    const s = this.sessions.get(peer);
    if (!s) return;
    this.unqueue(peer, s);
    this.sessions.delete(peer);
    s.at?.room.drop(s.at.seat, peer);
  }

  /** Neither in a room nor waiting for one. */
  isLoose(peer: Peer): boolean {
    const s = this.sessions.get(peer);
    return !s || (!s.at && !s.queued);
  }

  shutdown(): void {
    this.stopping = true;
    const outside = [...this.sessions].filter(([, s]) => !s.at).map(([peer]) => peer);
    for (const room of [...this.rooms.values()]) room.close('server_shutdown');
    for (const peer of outside) peer.send({ t: 'closed', reason: 'server_shutdown' });
  }

  /** msg must come from parseClientMsg. Returns false when the connection should be ended. */
  handle(peer: Peer, msg: ClientMsg): boolean {
    const s = this.sessions.get(peer);
    if (!s) return false;
    if (msg.t === 'ping') {
      peer.send({ t: 'pong', at: msg.at });
      return true;
    }
    if (msg.t === 'hello') return this.hello(peer, s, msg);
    if (!s.greeted) {
      this.error(peer, 'bad_message', 'Say hello first');
      return true;
    }
    switch (msg.t) {
      case 'create':
      case 'join':
      case 'quick':
        // Someone waiting at a table of their own may still type in a friend's code.
        if (s.at && !(msg.t === 'join' && s.at.room.waiting)) this.error(peer, 'bad_message', 'Leave the current room first');
        else if (msg.t === 'create') this.create(peer, s);
        else if (msg.t === 'join') this.join(peer, s, msg.code);
        else this.quick(peer, s);
        break;
      case 'cancel_quick':
        this.unqueue(peer, s);
        break;
      case 'leave': {
        this.unqueue(peer, s);
        const at = s.at;
        s.at = null;
        if (at) {
          this.forgetToken(at.room, at.seat);
          at.room.leave(at.seat);
        }
        break;
      }
      case 'shot':
        if (s.at) s.at.room.shot(s.at.seat, msg.seq, msg.shot);
        else this.error(peer, 'not_your_turn', 'You are not in a game');
        break;
      case 'scratch':
        if (s.at) s.at.room.scratch(s.at.seat, msg.seq);
        break;
      // Late ones after a room has closed are normal, so these pass silently.
      case 'pose':
        s.at?.room.pose(s.at.seat, msg.pose, msg.aim);
        break;
      case 'react':
        s.at?.room.react(s.at.seat, msg.r);
        break;
      case 'rematch':
        s.at?.room.rematch(s.at.seat);
        break;
    }
    return true;
  }

  private hello(peer: Peer, s: Session, msg: Extract<ClientMsg, { t: 'hello' }>): boolean {
    if (msg.v !== PROTOCOL_VERSION) {
      this.error(peer, 'version', 'Please reload the page to get the latest version');
      return false;
    }
    s.greeted = true;
    if (!s.at) {
      s.name = msg.name;
      s.skin = msg.skin;
      s.disc = msg.disc ?? 'board';
      s.env = msg.env;
    }
    peer.send({ t: 'welcome', v: PROTOCOL_VERSION });
    if (msg.token === undefined) return true;

    const held = this.tokens.get(msg.token);
    if (!held || held.room.slots[held.seat]?.token !== msg.token) {
      if (this.misses.take(peer.ip)) this.error(peer, 'no_room', 'That game has ended');
      else this.error(peer, 'rate', 'Too many attempts, wait a moment');
      return true;
    }
    if (s.at && (s.at.room !== held.room || s.at.seat !== held.seat)) {
      this.error(peer, 'bad_message', 'Leave the current room first');
      return true;
    }
    this.unqueue(peer, s);
    const old = held.room.slots[held.seat]?.peer;
    if (old && old !== peer) {
      const os = this.sessions.get(old);
      if (os) os.at = null;
    }
    s.at = { room: held.room, seat: held.seat };
    held.room.resume(held.seat, peer);
    return true;
  }

  private create(peer: Peer, s: Session): void {
    if (this.rooms.size >= this.cfg.maxRooms || !this.creations.take(peer.ip)) {
      this.error(peer, 'rate', 'Too many rooms right now, try again shortly');
      return;
    }
    this.unqueue(peer, s);
    const room = this.newRoom(s.skin, s.env);
    this.sit(room, peer, s);
    room.announce();
  }

  private join(peer: Peer, s: Session, code: string): void {
    const room = this.rooms.get(code);
    if (!room) {
      if (this.misses.take(peer.ip)) this.error(peer, 'no_room', 'No room has that code');
      else this.error(peer, 'rate', 'Too many attempts, wait a moment');
      return;
    }
    const own = s.at;
    if (own?.room === room || !this.sit(room, peer, s)) {
      this.error(peer, 'room_full', 'That room already has two players');
      return;
    }
    this.unqueue(peer, s);
    if (own) {
      this.forgetToken(own.room, own.seat);
      own.room.leave(own.seat);
    }
    room.announce();
  }

  private quick(peer: Peer, s: Session): void {
    if (!s.queued) {
      s.queued = true;
      this.queue.push(peer);
    }
    peer.send({ t: 'queued' });
    this.pair();
  }

  private unqueue(peer: Peer, s: Session): void {
    if (!s.queued) return;
    s.queued = false;
    this.queue = this.queue.filter((p) => p !== peer);
  }

  /** Takes the two longest-waiting players and seats them once both have answered a probe. */
  private pair(): void {
    if (this.stopping) return;
    for (;;) {
      const free = this.queue.filter((p) => p.isOpen() && !this.sessions.get(p)!.probing);
      const [a, b] = free;
      if (!a || !b || this.rooms.size >= this.cfg.maxRooms) return;
      let open = 2;
      const alive = new Map<Peer, boolean>();
      for (const p of [a, b]) this.sessions.get(p)!.probing = true;
      for (const p of [a, b]) {
        p.probe(this.cfg.probeMs, (ok) => {
          alive.set(p, ok);
          if (--open === 0) this.finishPair(a, b, alive);
        });
      }
      if (open > 0) continue; // others may still be paired meanwhile
    }
  }

  private finishPair(a: Peer, b: Peer, alive: Map<Peer, boolean>): void {
    const ready = [a, b].filter((p) => {
      const s = this.sessions.get(p);
      if (!s) return false;
      s.probing = false;
      // No answer: out of the queue. The gateway ends that connection, so the client knows to reconnect.
      if (!alive.get(p) || !p.isOpen()) this.unqueue(p, s);
      return s.queued;
    });
    if (ready.length === 2 && this.rooms.size < this.cfg.maxRooms) {
      const [sa, sb] = [this.sessions.get(a)!, this.sessions.get(b)!];
      this.unqueue(a, sa);
      this.unqueue(b, sb);
      const room = this.newRoom(sa.skin, sa.env);
      this.sit(room, a, sa);
      this.sit(room, b, sb);
      room.announce();
    } else {
      this.pair();
    }
  }

  private newRoom(skin: SkinId, env: EnvironmentId): Room {
    let code = this.newCode();
    while (this.rooms.has(code)) code = this.newCode();
    const room = new Room(code, skin, env, {
      clock: this.clock,
      cfg: this.cfg,
      pickStarter: this.pickStarter,
      newToken: () => randomBytes(24).toString('base64url'),
      onClosed: (r) => this.onRoomClosed(r),
    });
    this.rooms.set(code, room);
    return room;
  }

  private sit(room: Room, peer: Peer, s: Session): boolean {
    const seat = room.seat(peer, s.name, s.disc);
    if (seat === null) return false;
    s.at = { room, seat };
    this.tokens.set(room.slots[seat]!.token, s.at);
    return true;
  }

  private forgetToken(room: Room, seat: Seat): void {
    const slot = room.slots[seat];
    if (slot) this.tokens.delete(slot.token);
  }

  private onRoomClosed(room: Room): void {
    this.rooms.delete(room.code);
    for (const [token, held] of this.tokens) if (held.room === room) this.tokens.delete(token);
    for (const s of this.sessions.values()) if (s.at?.room === room) s.at = null;
    if (this.queue.length > 1) this.pair(); // some may have waited for a free room
  }

  private error(peer: Peer, code: Extract<ServerMsg, { t: 'error' }>['code'], msg: string): void {
    peer.send({ t: 'error', code, msg });
  }
}
