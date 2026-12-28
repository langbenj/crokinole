import type { ClientMsg, Seat, ServerMsg } from '@crok/shared';
import type { Clock } from '../src/clock.ts';
import { GAME_DEFAULTS } from '../src/config.ts';
import type { GameConfig } from '../src/config.ts';
import { Lobby } from '../src/lobby.ts';
import type { Peer } from '../src/room.ts';
import { parseClientMsg } from '../src/validate.ts';

export class FakeClock implements Clock {
  private t = 1_000_000;
  private next = 0;
  private readonly timers = new Map<number, { at: number; fn: () => void }>();
  now(): number {
    return this.t;
  }
  after(ms: number, fn: () => void): () => void {
    const id = this.next++;
    this.timers.set(id, { at: this.t + Math.max(0, ms), fn });
    return () => void this.timers.delete(id);
  }
  advance(ms: number): void {
    const end = this.t + ms;
    for (;;) {
      let due: [number, { at: number; fn: () => void }] | null = null;
      for (const e of this.timers) if (e[1].at <= end && (!due || e[1].at < due[1].at)) due = e;
      if (!due) break;
      this.timers.delete(due[0]);
      this.t = Math.max(this.t, due[1].at);
      due[1].fn();
    }
    this.t = end;
  }
  get pending(): number {
    return this.timers.size;
  }
}

type Of<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>;

export class FakePeer implements Peer {
  readonly got: ServerMsg[] = [];
  open = true;
  replaced = false;
  answers = true;
  constructor(private readonly lobby: Lobby, private readonly clock: Clock, readonly ip = '1.2.3.4') {
    lobby.connect(this);
  }
  send(msg: ServerMsg): void {
    if (this.open) this.got.push(JSON.parse(JSON.stringify(msg)) as ServerMsg);
  }
  isOpen(): boolean {
    return this.open;
  }
  replace(): void {
    this.replaced = true;
    this.drop();
  }
  probe(ms: number, done: (alive: boolean) => void): void {
    if (this.answers) done(this.open);
    else this.clock.after(ms, () => done(false));
  }
  drop(): void {
    this.open = false;
    this.lobby.disconnect(this);
  }
  /** Sends through the real parser, as the gateway does. */
  say(msg: ClientMsg | Record<string, unknown> | string): boolean {
    const m = parseClientMsg(typeof msg === 'string' ? msg : JSON.stringify(msg));
    if (!m) {
      this.send({ t: 'error', code: 'bad_message', msg: '' });
      return true;
    }
    return this.lobby.handle(this, m);
  }
  hello(name = 'Ann', extra: object = {}): this {
    this.say({ t: 'hello', v: 1, name, skin: 'maple', env: 'bar', ...extra });
    return this;
  }
  all<T extends ServerMsg['t']>(t: T): Of<T>[] {
    return this.got.filter((m): m is Of<T> => m.t === t);
  }
  last<T extends ServerMsg['t']>(t: T): Of<T> {
    const m = this.all(t).at(-1);
    if (!m) throw new Error(`no ${t} message; got ${this.got.map((g) => g.t).join(', ')}`);
    return m;
  }
  clear(): void {
    this.got.length = 0;
  }
}

export function setup(cfg: Partial<GameConfig> = {}, starter: Seat = 0) {
  const clock = new FakeClock();
  const lobby = new Lobby({ clock, cfg: { ...GAME_DEFAULTS, ...cfg }, pickStarter: () => starter });
  const peer = (name?: string, extra?: object) => new FakePeer(lobby, clock).hello(name, extra);
  return { clock, lobby, peer };
}

/** Two players at one table, game running, seat 0 to start. */
export function table(cfg: Partial<GameConfig> = {}, starter: Seat = 0) {
  const s = setup(cfg, starter);
  const a = s.peer('Ann', { skin: 'neon', env: 'cafe' });
  const b = s.peer('Bob', { skin: 'pond', env: 'hall' });
  a.say({ t: 'create' });
  const code = a.last('room').code;
  b.say({ t: 'join', code: ` ${code.toLowerCase()} ` });
  return { ...s, a, b, code, tokenA: a.last('room').token, tokenB: b.last('room').token };
}

export const softShot = { place: 0, aim: 0, power: 0.3 };
