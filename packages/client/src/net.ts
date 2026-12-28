import { PROTOCOL_VERSION, type AimPreview, type ClientMsg, type Pose, type Reaction, type ServerMsg, type Shot, type DiscId, type EnvironmentId, type SkinId } from './game/core.ts';

/** What main.ts plays through. The server and the practice opponent both speak it, with the same messages. */
export interface Session {
  readonly online: boolean;
  shot(seq: number, shot: Shot): void;
  scratch(seq: number): void;
  pose(p: Pose, aim: AimPreview | null): void;
  react(r: Reaction): void;
  rematch(): void;
  leave(): void;
}
export type Link = 'connecting' | 'open' | 'retrying' | 'lost';
export interface NetHooks { msg(m: ServerMsg): void; link(l: Link, detail?: string): void; hello(): { name: string; skin: SkinId; env: EnvironmentId; disc?: DiscId } }
type Intent = Extract<ClientMsg, { t: 'create' | 'join' | 'quick' }>;

const KEY = 'crok.seat';
const store = {
  get(): string | null { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  set(v: string | null) { try { if (v === null) sessionStorage.removeItem(KEY); else sessionStorage.setItem(KEY, v); } catch { /* private window: the seat just is not kept over a reload */ } },
};
/** Close codes after which trying again would be wrong: rule broken, opened in another tab, old version, idle. */
const FINAL: Record<number, string> = { 1008: 'The server ended the connection.', 4001: 'This game was opened in another tab.', 4002: 'A new version is out. Reload the page.', 4003: 'Closed after a long quiet spell.' };

export class Net implements Session {
  readonly online = true;
  /** Server clock minus this computer's clock, ms. */
  skew = 0;
  private ws: WebSocket | null = null; private token = store.get(); private memToken: string | null = this.token;
  private intent: Intent | null = null; private open = false; private tries = 0; private retry = 0; private beat = 0; private wanted = false; private pongAt = 0; private best = Infinity;
  /** A held seat has been asked for and the answer is still out. */
  private resuming = false;
  constructor(private h: NetHooks) {
    addEventListener('online', () => { if (this.wanted && !this.open) this.connect(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.wanted) { if (!this.open) this.connect(); else this.ping(); } });
  }
  get hasSeat() { return this.memToken !== null; }
  /** Still on the way to somebody else's table. */
  get joining() { return this.intent?.t === 'join'; }

  start(intent: Intent | null) { this.intent = intent; this.wanted = true; this.tries = 0; if (this.open) this.ask(); else this.connect(); }
  /** Pick up a game this tab was in before a reload. */
  resume() { if (this.memToken) this.start(null); }

  private connect() {
    clearTimeout(this.retry); if (this.ws && this.ws.readyState <= 1 && !this.open) return;
    this.h.link(this.tries ? 'retrying' : 'connecting'); let ws: WebSocket;
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); } catch { this.again(); return; }
    this.ws = ws; let slow = window.setTimeout(() => { slow = window.setTimeout(() => ws.close(), 2000); }, 8000); // second wait: a page busy loading may simply not have heard the answer yet
    ws.onopen = () => { clearTimeout(slow); if (this.ws !== ws) { ws.close(); return; } this.resuming = !!this.memToken; this.raw({ t: 'hello', v: PROTOCOL_VERSION, ...this.h.hello(), ...(this.memToken ? { token: this.memToken } : {}) }); };
    ws.onmessage = (e) => { let m: ServerMsg; try { m = JSON.parse(String(e.data)) as ServerMsg; } catch { return; } if (m && typeof m === 'object' && this.ws === ws) this.got(m); };
    ws.onclose = (e) => {
      clearTimeout(slow); if (this.ws !== ws) return; this.ws = null; this.open = false; clearInterval(this.beat);
      if (!this.wanted) return; const why = FINAL[e.code]; if (why) { this.wanted = false; if (e.code !== 1008) this.setToken(null); this.h.link('lost', why); return; }
      this.again();
    };
  }
  private again() {
    if (!this.wanted) return; this.tries++;
    if (this.tries > 14) { this.wanted = false; this.h.link('lost', 'Could not reach the server.'); return; }
    this.h.link('retrying'); this.retry = window.setTimeout(() => this.connect(), Math.min(5000, 250 * 1.7 ** Math.min(this.tries, 8)) * (0.7 + Math.random() * 0.6));
  }
  private got(m: ServerMsg) {
    switch (m.t) {
      case 'welcome': this.open = true; this.tries = 0; this.pongAt = performance.now(); clearInterval(this.beat); this.best = Infinity;
        this.beat = window.setInterval(() => { if (performance.now() - this.pongAt > 14000) { this.ws?.close(); return; } this.ping(); }, 5000);
        this.h.link('open'); if (!this.memToken) this.ask(); break;
      case 'pong': this.pongAt = performance.now(); return;
      // A table where I sat alone gives way to the one I asked for; a game that has begun does not.
      case 'room': { this.resuming = false; const go = this.intent?.t === 'join' && this.intent.code !== m.code && m.players.filter(Boolean).length < 2; if (!go) this.intent = null; this.setToken(m.token); if (go) this.ask(); break; }
      case 'state': case 'shot': case 'timeout': this.clock(m.serverNow); break;
      // The table is gone, so the line has done its work. Kept open it would only be cut later, in the middle of something else.
      case 'closed': this.setToken(null); this.hangUp(); break;
      case 'error': if (m.code === 'no_room' && this.resuming) { this.resuming = false; this.setToken(null); if (this.intent) { this.ask(); return; } } else if (m.code === 'no_room' || m.code === 'room_full' || (m.code === 'rate' && this.joining)) this.intent = null; break;
    }
    this.h.msg(m);
  }
  /** One-way delay is unknown, so the largest (serverNow - now) seen is the closest to the truth. */
  private clock(serverNow: number) { const late = Date.now() - serverNow; if (late < this.best) { this.best = late; this.skew = -late; } }
  private ask() { if (this.intent) this.raw(this.intent); }
  private ping() { this.raw({ t: 'ping', at: Math.round(performance.now()) }); }
  private setToken(t: string | null) { this.token = this.memToken = t; store.set(t); }
  private raw(m: ClientMsg) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }

  shot(seq: number, shot: Shot) { this.raw({ t: 'shot', seq, shot }); }
  scratch(seq: number) { this.raw({ t: 'scratch', seq }); }
  pose(pose: Pose, aim: AimPreview | null) { if (this.open && (this.ws?.bufferedAmount ?? 0) < 4096) this.raw(aim ? { t: 'pose', pose, aim } : { t: 'pose', pose }); }
  react(r: Reaction) { this.raw({ t: 'react', r }); }
  rematch() { this.raw({ t: 'rematch' }); }
  cancelQuick() { this.intent = null; this.raw({ t: 'cancel_quick' }); }
  leave() { this.raw({ t: 'leave' }); this.setToken(null); this.hangUp(); }
  /** Close the line without giving anything up. */
  hangUp() { this.intent = null; this.wanted = false; this.resuming = false; const w = this.ws; this.ws = null; this.open = false; clearInterval(this.beat); clearTimeout(this.retry); setTimeout(() => w?.close(1000), 60); }
}
