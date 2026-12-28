import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { ClientOptions } from 'ws';
import { applyShot, chooseShot } from '@crok/shared';
import type { ClientMsg, GameState, Seat, ServerMsg } from '@crok/shared';
import { startApp } from '../src/app.ts';
import type { App } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import type { GameConfig, ServerConfig } from '../src/config.ts';

let app: App | undefined;
const sockets: WebSocket[] = [];
afterEach(async () => {
  for (const s of sockets.splice(0)) s.terminate();
  await app?.close();
  app = undefined;
});

async function start(game: Partial<GameConfig> = {}, more: Partial<ServerConfig> = {}): Promise<App> {
  const cfg = loadConfig({ PORT: '0', HOST: '127.0.0.1' });
  app = await startApp({ ...cfg, ...more, game: { ...cfg.game, ...game } }, () => {});
  return app;
}
function open(opts: ClientOptions = {}): WebSocket {
  const ws = new WebSocket(`ws://127.0.0.1:${app!.port}/ws`, opts);
  sockets.push(ws);
  return ws;
}
const say = (ws: WebSocket, m: ClientMsg) => ws.send(JSON.stringify(m));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean, what: string, ms = 5000): Promise<void> {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await wait(5);
  }
}
const status = (ws: WebSocket) =>
  new Promise<number>((r) => {
    ws.on('open', () => r(101));
    ws.on('unexpected-response', (_q, res) => r(res.statusCode!));
    ws.on('error', () => {});
  });
/** mulberry32: a repeatable random source for the bot. */
const seeded = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Plays by the bot and keeps its own copy of the game by simulating every shot it is told about. */
class BotClient {
  ws!: WebSocket;
  seat: Seat | null = null;
  token?: string;
  code = '';
  seq = -1;
  state: GameState | null = null;
  checked = 0;
  collisions = 0;
  mismatches: string[] = [];
  errors: string[] = [];
  resumes = 0;
  /** Drop the line instead of taking this shot. */
  dropAtShot = -1;
  private taken = 0;
  constructor(private readonly name: string, private readonly rand: () => number, private readonly shake: number) {}

  connect(first?: ClientMsg): void {
    const ws = (this.ws = open());
    ws.on('open', () => {
      say(ws, { t: 'hello', v: 1, name: this.name, skin: 'maple', env: 'bar', ...(this.token ? { token: this.token } : {}) });
      if (first) say(ws, first);
    });
    ws.on('message', (d) => this.on(JSON.parse(d.toString()) as ServerMsg));
  }

  private on(m: ServerMsg): void {
    if (m.t === 'error') this.errors.push(m.code);
    if (m.t === 'room') {
      this.seat = m.seat;
      this.token = m.token;
      this.code = m.code;
    }
    if (m.t === 'shot') {
      const mine = applyShot(this.state!, m.shot);
      const local = JSON.stringify({ state: mine.state, ruling: mine.ruling });
      const remote = JSON.stringify({ state: m.state, ruling: m.ruling });
      if (local !== remote) this.mismatches.push(`seq ${m.seq}\n${local}\n${remote}`);
      if (m.seat !== this.state!.turn) this.mismatches.push(`seq ${m.seq}: wrong seat`);
      if (m.seq !== this.seq + 1) this.mismatches.push(`seq jumped from ${this.seq} to ${m.seq}`);
      this.checked++;
      this.collisions += mine.sim.contacts.length;
      // Carry on from our own copy, so that any drift would add up and show.
      this.state = JSON.parse(JSON.stringify(mine.state)) as GameState;
      this.seq = m.seq;
      this.play();
    }
    if (m.t === 'state') {
      const fresh = m.seq !== this.seq || this.resumes > 0;
      this.state = m.state;
      this.seq = m.seq;
      if (fresh) this.play();
    }
  }

  private shotSeq = -1;
  private play(): void {
    const s = this.state!;
    if (s.phase !== 'aiming' || s.turn !== this.seat || this.shotSeq === this.seq) return;
    if (this.taken === this.dropAtShot) {
      this.dropAtShot = -1;
      this.ws.terminate();
      setTimeout(() => {
        this.resumes++;
        this.connect();
      }, 150);
      return;
    }
    this.taken++;
    this.shotSeq = this.seq;
    // An unsteady hand on top of the bot: two steady ones can tie for ever, and misses fill the board with more to get wrong.
    const shot = chooseShot(s, this.seat!, 'medium', this.rand);
    const wobble = (size: number) => (this.rand() - 0.5) * 2 * size;
    const msg: ClientMsg = { t: 'shot', seq: this.seq, shot: { place: shot.place + wobble(0.5), aim: shot.aim + wobble(this.shake), power: shot.power + wobble(0.1) } };
    // Slower than the server's message limit of five a second.
    setTimeout(() => say(this.ws, msg), 220);
  }
}

describe('over real sockets', () => {
  it('plays a whole game with one drop, and both ends compute the same boards', async () => {
    await start({ roundPauseMs: 50, settleMs: 0 });
    const a = new BotClient('Ann', seeded(1), 0.07);
    const b = new BotClient('Bob', seeded(2), 0.1);
    b.dropAtShot = 11;
    a.connect({ t: 'create' });
    await until(() => a.code !== '', 'room');
    b.connect({ t: 'join', code: a.code });
    await until(() => a.errors.length + b.errors.length > 0 || (a.state?.phase === 'game_end' && b.state?.phase === 'game_end'), 'game end', 170_000);
    expect(a.mismatches).toEqual([]);
    expect(b.mismatches).toEqual([]);
    expect(a.errors).toEqual([]);
    expect(b.errors).toEqual([]);
    expect(b.resumes).toBe(1);
    // Four rounds of sixteen, or more when tied.
    expect(a.checked).toBeGreaterThanOrEqual(64);
    expect(b.checked).toBe(a.checked);
    expect(a.collisions).toBeGreaterThan(20); // or it proved little
    expect(a.state).toEqual(b.state);
    expect(a.state!.endReason).toBe('points');
    say(a.ws, { t: 'rematch' });
    say(b.ws, { t: 'rematch' });
    await until(() => a.state?.phase === 'aiming', 'rematch');
  }, 180_000);

  it('matches two strangers and tells them when the server stops', async () => {
    await start();
    const closed: string[] = [];
    const rooms: string[] = [];
    for (let i = 0; i < 2; i++) {
      const ws = open();
      ws.on('open', () => {
        say(ws, { t: 'hello', v: 1, name: '', skin: 'maple', env: 'bar' });
        say(ws, { t: 'quick' });
      });
      ws.on('message', (d) => {
        const m = JSON.parse(d.toString()) as ServerMsg;
        if (m.t === 'room') rooms.push(m.code);
        if (m.t === 'closed') closed.push(m.reason);
      });
    }
    await until(() => rooms.length === 2, 'match');
    expect(rooms[0]).toBe(rooms[1]);
    await app!.close();
    app = undefined;
    expect(closed).toEqual(['server_shutdown', 'server_shutdown']);
  });

  it('drops excess poses, flags excess messages and refuses big ones', async () => {
    await start();
    const got: ServerMsg[][] = [[], []];
    const ws = [open(), open()] as const;
    ws.forEach((w, i) => {
      w.on('open', () => say(w, { t: 'hello', v: 1, name: 'x', skin: 'maple', env: 'bar' }));
      w.on('message', (d) => got[i]!.push(JSON.parse(d.toString()) as ServerMsg));
    });
    await until(() => got.every((g) => g.length > 0), 'welcome');
    say(ws[0], { t: 'quick' });
    say(ws[1], { t: 'quick' });
    await until(() => got.every((g) => g.some((m) => m.t === 'state')), 'game');
    for (let i = 0; i < 100; i++) say(ws[0], { t: 'pose', pose: { side: 0, forward: 0, rise: 0, yaw: 0 } });
    for (let i = 0; i < 40; i++) say(ws[0], { t: 'ping', at: i });
    await until(() => got[0]!.some((m) => m.t === 'error'), 'rate error');
    await wait(50);
    const poses = got[1]!.filter((m) => m.t === 'pose').length;
    expect(poses).toBeGreaterThan(0);
    expect(poses).toBeLessThan(15);
    expect(got[0]!.filter((m) => m.t === 'error')).toMatchObject([{ code: 'rate' }]);
    const code = new Promise<number>((r) => ws[0].on('close', r));
    ws[0].send('x'.repeat(5000));
    expect(await code).toBe(1009);
    await until(() => got[1]!.some((m) => m.t === 'peer' && !m.connected), 'peer notice');
  });

  it('a burst of other messages does not cost a shot', async () => {
    await start();
    const got: ServerMsg[][] = [[], []];
    const ws = [open(), open()] as const;
    ws.forEach((w, i) => {
      w.on('open', () => { say(w, { t: 'hello', v: 1, name: 'x', skin: 'maple', env: 'bar' }); say(w, { t: 'quick' }); });
      w.on('message', (d) => got[i]!.push(JSON.parse(d.toString()) as ServerMsg));
    });
    await until(() => got.every((g) => g.some((m) => m.t === 'state')), 'game');
    const room = got.map((g) => g.find((m) => m.t === 'room')!), state = got[0]!.find((m) => m.t === 'state')!;
    const i = room.findIndex((m) => m.seat === state.state.turn);
    for (let n = 0; n < 40; n++) say(ws[i]!, { t: 'react', r: 'laugh' });
    say(ws[i]!, { t: 'shot', seq: state.seq, shot: { place: 0, aim: 0, power: 0.4 } });
    await until(() => got[1 - i]!.some((m) => m.t === 'shot'), 'the shot');
    expect(got[i]!.some((m) => m.t === 'error' && m.code === 'rate')).toBe(true);
  });

  it('checks origin, path and connections per address', async () => {
    await start({}, { allowedOrigins: ['https://ok.example'], maxConnsPerIp: 2 });
    const origin = 'https://ok.example';
    expect(await status(open({ origin: 'https://evil.example' }))).toBe(403);
    expect(await status(open())).toBe(403);
    expect(await status(open({ origin }))).toBe(101);
    expect(await status(open({ origin }))).toBe(101);
    expect(await status(open({ origin }))).toBe(429);
  });

  it('ends connections that stop answering', async () => {
    await start({}, { heartbeatMs: 60 });
    const live = open();
    const mute = open({ autoPong: false });
    await Promise.all([status(live), status(mute)]);
    await until(() => mute.readyState === WebSocket.CLOSED, 'silent one ends');
    expect(live.readyState).toBe(WebSocket.OPEN);
  });
});
