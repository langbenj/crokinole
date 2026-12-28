import { log, startApp } from './app.ts';
import { loadConfig } from './config.ts';

const cfg = loadConfig();
const app = await startApp(cfg);
log('listening', { host: cfg.host, port: app.port, clientDir: cfg.clientDir, trustProxy: cfg.trustProxy, allowedOrigins: cfg.allowedOrigins });

let stopping = false;
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    log('stopping', { signal, ...app.lobby.stats });
    setTimeout(() => process.exit(1), 8_000).unref();
    app.close().then(() => process.exit(0), (err) => {
      log('unclean stop', { error: String(err) });
      process.exit(1);
    });
  });
}
