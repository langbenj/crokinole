import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { realClock } from './clock.ts';
import type { ServerConfig } from './config.ts';
import { attachGateway } from './gateway.ts';
import { Lobby } from './lobby.ts';
import { createStatic } from './static.ts';

export interface App {
  port: number;
  lobby: Lobby;
  close(): Promise<void>;
}

export const log = (msg: string, extra: object = {}): void => {
  console.log(JSON.stringify({ time: new Date().toISOString(), msg, ...extra }));
};

export async function startApp(cfg: ServerConfig, write: typeof log = log): Promise<App> {
  const lobby = new Lobby({ clock: realClock, cfg: cfg.game });
  const files = createStatic(cfg.clientDir);
  let stopping = false;

  const server = createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const path = (req.url ?? '/').split(/[?#]/)[0]!;
    if (path === '/healthz') {
      res.writeHead(stopping ? 503 : 200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: !stopping, uptime: Math.round(process.uptime()), ...lobby.stats }));
      return;
    }
    files(req, res, path).catch((err) => {
      write('request failed', { path, error: String(err) });
      if (res.headersSent) res.destroy();
      else {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end('Server error');
      }
    });
  });
  // Longer than a proxy keeps an idle connection, so that it never reuses one we have just closed.
  server.keepAliveTimeout = 75_000;
  server.headersTimeout = 80_000;
  const gateway = attachGateway(server, lobby, realClock, cfg, write);

  await new Promise<void>((ok, fail) => {
    server.once('error', fail);
    server.listen(cfg.port, cfg.host, () => {
      server.off('error', fail);
      ok();
    });
  });

  return {
    port: (server.address() as AddressInfo).port,
    lobby,
    async close() {
      stopping = true;
      const closed = new Promise<void>((r) => server.close(() => r()));
      await gateway.shutdown();
      server.closeAllConnections();
      await closed;
    },
  };
}
