import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import type { ServerMsg } from '@crok/shared';
import type { Clock } from './clock.ts';
import type { ServerConfig } from './config.ts';
import { TokenBucket } from './limits.ts';
import type { Lobby } from './lobby.ts';
import type { Peer } from './room.ts';
import { parseClientMsg } from './validate.ts';

/** Close codes. A client must not reconnect by itself after REPLACED, or two tabs would push each other out for ever. */
export const CLOSE = { NORMAL: 1000, GOING_AWAY: 1001, POLICY: 1008, REPLACED: 4001, VERSION: 4002, IDLE: 4003 } as const;

const MAX_PAYLOAD = 4096;
/** A receiver this far behind gets no more poses, only what matters. */
const SLOW_BYTES = 64 * 1024;
const STUCK_BYTES = 1024 * 1024;
const MAX_STRIKES = 200;

/** One key per person: IPv4-mapped addresses are unwrapped, and IPv6 counts per /64, which one household shares. */
export function ipKey(raw: string): string {
  const ip = raw.trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, '');
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.split('::');
  const h = head.split(':').filter(Boolean);
  const t = (tail ?? '').split(':').filter(Boolean);
  const full = tail === undefined ? h : [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

export function clientIp(req: IncomingMessage, trustProxy: boolean): string {
  const direct = req.socket.remoteAddress ?? 'unknown';
  if (!trustProxy) return ipKey(direct);
  // The first entry is the player. Proxies append theirs after it.
  const first = String(req.headers['x-forwarded-for'] ?? '').split(',')[0]!.trim();
  return ipKey(/^[0-9a-f.:]{2,45}$/i.test(first) ? first : direct);
}

class WsPeer implements Peer {
  lastSeen: number;
  lastMessage: number;
  strikes = 0;
  private lastRateNotice = -Infinity;
  private probes: Array<(alive: boolean) => void> = [];
  private cancelProbe: (() => void) | null = null;
  readonly frames: TokenBucket;
  readonly poses: TokenBucket;
  readonly moves: TokenBucket;
  readonly rest: TokenBucket;
  readonly reactions: TokenBucket;

  constructor(readonly ws: WebSocket, readonly ip: string, private readonly clock: Clock) {
    this.lastSeen = this.lastMessage = clock.now();
    // Raw frames, before parsing. Wide enough for a phone that catches up after a few silent seconds.
    this.frames = new TokenBucket(clock, 100, 300);
    this.poses = new TokenBucket(clock, 20, 6);
    this.moves = new TokenBucket(clock, 5, 10);
    this.rest = new TokenBucket(clock, 5, 20);
    this.reactions = new TokenBucket(clock, 1, 4);
  }

  isOpen(): boolean {
    return this.ws.readyState === WebSocket.OPEN;
  }

  send(msg: ServerMsg): void {
    if (!this.isOpen()) return;
    if (this.ws.bufferedAmount > STUCK_BYTES) return this.ws.terminate();
    if (msg.t === 'pose' && this.ws.bufferedAmount > SLOW_BYTES) return;
    this.ws.send(JSON.stringify(msg));
  }

  rateNotice(): void {
    const now = this.clock.now();
    if (now - this.lastRateNotice < 1000) return;
    this.lastRateNotice = now;
    this.send({ t: 'error', code: 'rate', msg: 'Too many messages, slow down' });
  }

  replace(): void {
    this.ws.close(CLOSE.REPLACED, 'opened elsewhere');
  }

  probe(timeoutMs: number, done: (alive: boolean) => void): void {
    if (!this.isOpen()) return done(false);
    this.probes.push(done);
    if (this.cancelProbe) return;
    this.ws.ping();
    this.cancelProbe = this.clock.after(timeoutMs, () => {
      this.settle(false);
      this.ws.terminate();
    });
  }

  /** Any sign of life, or the end of the connection, answers a pending probe. */
  settle(alive: boolean): void {
    this.cancelProbe?.();
    this.cancelProbe = null;
    for (const done of this.probes.splice(0)) done(alive);
  }

  seen(): void {
    this.lastSeen = this.clock.now();
    if (this.cancelProbe) this.settle(true);
  }
}

export interface Gateway {
  connections(): number;
  /** Tells everyone, then closes every connection. */
  shutdown(): Promise<void>;
}

/** Puts the lobby behind WebSockets at /ws. */
export function attachGateway(server: Server, lobby: Lobby, clock: Clock, cfg: ServerConfig, log: (msg: string, extra?: object) => void): Gateway {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD, perMessageDeflate: false });
  const peers = new Set<WsPeer>();
  const perIp = new Map<string, number>();
  let stopping = false;
  let warnedProxy = false;

  const refuse = (socket: Duplex, status: string): void => {
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  };

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    socket.on('error', () => socket.destroy());
    if ((req.url ?? '').split('?')[0] !== '/ws') return refuse(socket, '404 Not Found');
    if (stopping) return refuse(socket, '503 Service Unavailable');
    if (cfg.allowedOrigins.length > 0 && !cfg.allowedOrigins.includes((req.headers.origin ?? '').toLowerCase())) return refuse(socket, '403 Forbidden');
    if (!cfg.trustProxy && !warnedProxy && req.headers['x-forwarded-for'] !== undefined) {
      warnedProxy = true;
      log('behind a proxy without TRUST_PROXY=1: all players share one address and one connection limit');
    }
    const ip = clientIp(req, cfg.trustProxy);
    if (peers.size >= cfg.maxConns) return refuse(socket, '503 Service Unavailable');
    if ((perIp.get(ip) ?? 0) >= cfg.maxConnsPerIp) return refuse(socket, '429 Too Many Requests');
    wss.handleUpgrade(req, socket, head, (ws) => accept(ws, ip));
  });

  function accept(ws: WebSocket, ip: string): void {
    const peer = new WsPeer(ws, ip, clock);
    peers.add(peer);
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    lobby.connect(peer);

    ws.on('pong', () => peer.seen());
    ws.on('error', () => ws.terminate()); // oversized or broken frames end up here
    ws.on('close', () => {
      peers.delete(peer);
      const n = (perIp.get(ip) ?? 1) - 1;
      if (n > 0) perIp.set(ip, n);
      else perIp.delete(ip);
      peer.settle(false);
      lobby.disconnect(peer);
    });
    ws.on('message', (data, isBinary) => {
      if (!peer.isOpen()) return;
      peer.seen();
      if (!peer.frames.take()) {
        if (++peer.strikes > MAX_STRIKES) ws.close(CLOSE.POLICY, 'flooding');
        return;
      }
      const msg = isBinary ? null : parseClientMsg(data.toString());
      if (msg?.t === 'pose') {
        // Dropped without a word: the next one replaces it anyway.
        if (peer.poses.take()) lobby.handle(peer, msg);
        return;
      }
      peer.lastMessage = clock.now();
      // Counted apart, so that a burst of reactions never costs anyone their shot.
      if (!(msg?.t === 'shot' || msg?.t === 'scratch' ? peer.moves : peer.rest).take()) {
        peer.rateNotice();
        if (++peer.strikes > MAX_STRIKES) ws.close(CLOSE.POLICY, 'flooding');
        return;
      }
      if (!msg) {
        peer.send({ t: 'error', code: 'bad_message', msg: 'Message not understood' });
        if ((peer.strikes += 5) > MAX_STRIKES) ws.close(CLOSE.POLICY, 'bad messages');
        return;
      }
      if (msg.t === 'react' && !peer.reactions.take()) return;
      try {
        if (!lobby.handle(peer, msg)) ws.close(CLOSE.VERSION, 'version');
      } catch (err) {
        // Must never take the other tables down with it.
        log('message failed', { type: msg.t, error: err instanceof Error ? err.stack : String(err) });
        peer.send({ t: 'error', code: 'bad_message', msg: 'That did not work' });
      }
    });
  }

  const beat = setInterval(() => {
    const now = clock.now();
    for (const peer of [...peers]) {
      if (now - peer.lastSeen > cfg.heartbeatMs * 2.5) {
        peer.ws.terminate();
      } else if (lobby.isLoose(peer) && now - peer.lastMessage > cfg.idleConnMs) {
        peer.send({ t: 'closed', reason: 'idle' });
        peer.ws.close(CLOSE.IDLE, 'idle');
      } else if (peer.isOpen()) {
        peer.ws.ping();
        peer.strikes = Math.max(0, peer.strikes - 20);
      }
    }
  }, cfg.heartbeatMs);
  beat.unref();

  return {
    connections: () => peers.size,
    async shutdown() {
      stopping = true;
      clearInterval(beat);
      lobby.shutdown();
      for (const p of peers) p.ws.close(CLOSE.GOING_AWAY, 'server shutdown');
      const until = Date.now() + 2000;
      while (peers.size > 0 && Date.now() < until) await new Promise((r) => setTimeout(r, 25));
      for (const p of peers) p.ws.terminate();
      wss.close();
    },
  };
}
