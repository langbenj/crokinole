import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp } from '../src/app.ts';
import type { App } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { clientIp, ipKey } from '../src/gateway.ts';
import { TokenBucket } from '../src/limits.ts';
import { cleanName } from '../src/validate.ts';
import { FakeClock } from './helpers.ts';

describe('small parts', () => {
  it('cleans names', () => {
    expect(cleanName('  Zoë\n\t Smith ')).toBe('Zoë Smith');
    expect(cleanName('abcdefghijklmnopqrstuvwxyz')).toBe('abcdefghijklmnop');
    expect(cleanName('\u202Eevil\u200B\u0007')).toBe('evil');
    expect([...cleanName('🎯'.repeat(30))]).toHaveLength(16);
    for (const v of ['', '   ', '\u200B\u3164', null, 5, {}, undefined]) expect(cleanName(v)).toBe('Guest');
  });

  it('refills a bucket at its rate', () => {
    const clock = new FakeClock();
    const b = new TokenBucket(clock, 20, 6);
    let ok = 0;
    for (let i = 0; i < 1000; i++) {
      if (b.take()) ok++;
      clock.advance(10);
    }
    expect(ok).toBeGreaterThan(195);
    expect(ok).toBeLessThanOrEqual(207);
  });

  it('groups addresses and trusts the proxy header only when told to', () => {
    expect(ipKey('::ffff:10.0.0.1')).toBe('10.0.0.1');
    expect(ipKey('2001:db8:1:2:aaaa::1')).toBe(ipKey('2001:0db8:1:2::9'));
    expect(ipKey('2001:db8:1:3::1')).not.toBe(ipKey('2001:db8:1:2::1'));
    const req = { headers: { 'x-forwarded-for': '9.9.9.9, 100.64.0.2' }, socket: { remoteAddress: '10.0.0.1' } } as unknown as IncomingMessage;
    expect(clientIp(req, false)).toBe('10.0.0.1');
    expect(clientIp(req, true)).toBe('9.9.9.9');
  });

  it('reads settings', () => {
    expect(loadConfig({})).toMatchObject({ port: 8787, host: '0.0.0.0', trustProxy: false, allowedOrigins: [] });
    expect(loadConfig({ ALLOWED_ORIGINS: 'https://A.example/, http://localhost:5173' }).allowedOrigins).toEqual(['https://a.example', 'http://localhost:5173']);
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/PORT/);
  });
});

describe('files', () => {
  let app: App;
  let dir: string;
  const js = `console.log(${JSON.stringify('x'.repeat(3000))})`;

  /** Raw request: fetch would tidy up "../" before sending. */
  const get = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
    new Promise<{ status: number; headers: IncomingMessage['headers']; body: Buffer }>((ok, fail) => {
      const r = request({ port: app.port, host: '127.0.0.1', path, headers, method }, (res) => {
        const parts: Buffer[] = [];
        res.on('data', (d: Buffer) => parts.push(d));
        res.on('end', () => ok({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(parts) }));
      });
      r.on('error', fail);
      r.end();
    });

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'crok-static-'));
    const root = join(dir, 'dist');
    await mkdir(join(root, 'assets'), { recursive: true });
    await mkdir(join(root, 'models'));
    await writeFile(join(dir, 'secret.txt'), 'secret');
    await writeFile(join(root, 'index.html'), '<!doctype html><title>Crok</title>');
    await writeFile(join(root, 'assets/index-B4x9_kQz.js'), js);
    await writeFile(join(root, 'assets/oak-material.js'), js);
    for (const e of ['glb', 'ktx2', 'hdr', 'webp', 'ogg']) await writeFile(join(root, `models/a.${e}`), '0123456789');
    app = await startApp({ ...loadConfig({ PORT: '0', HOST: '127.0.0.1' }), clientDir: root }, () => {});
  });
  afterAll(async () => {
    await app.close();
    await rm(dir, { recursive: true });
  });

  it('serves the app at / and at room links, never cached', async () => {
    for (const p of ['/', '/r/ABCDE', '/r/ABCDE?x=1']) {
      const r = await get(p);
      expect(r.status).toBe(200);
      expect(r.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(r.headers['cache-control']).toBe('no-cache');
      expect(r.body.toString()).toContain('Crok');
    }
  });

  it('caches hashed files for ever, others briefly, and compresses text', async () => {
    const r = await get('/assets/index-B4x9_kQz.js', { 'accept-encoding': 'br, gzip' });
    expect(r.headers).toMatchObject({ 'cache-control': 'public, max-age=31536000, immutable', 'content-encoding': 'gzip', vary: 'Accept-Encoding' });
    expect(gunzipSync(r.body).toString()).toBe(js);
    expect((await get('/assets/index-B4x9_kQz.js', { 'accept-encoding': 'gzip;q=0' })).body.toString()).toBe(js);
    expect((await get('/assets/oak-material.js?v=0a1b2c3d')).headers['cache-control']).toBe('public, max-age=31536000, immutable'); // asked for with its fingerprint
    expect((await get('/assets/oak-material.js')).headers['cache-control']).toBe('public, max-age=3600, stale-while-revalidate=604800');
    const again = await get('/assets/index-B4x9_kQz.js', { 'accept-encoding': 'gzip', 'if-none-match': r.headers.etag! });
    expect(again.status).toBe(304);
  });

  it('knows the media types', async () => {
    const want = { glb: 'model/gltf-binary', ktx2: 'image/ktx2', hdr: 'image/vnd.radiance', webp: 'image/webp', ogg: 'audio/ogg' };
    for (const [e, type] of Object.entries(want)) expect((await get(`/models/a.${e}`)).headers['content-type']).toBe(type);
  });

  it('answers ranges, HEAD, missing files and other methods', async () => {
    const part = await get('/models/a.ogg', { range: 'bytes=2-4' });
    expect([part.status, part.body.toString(), part.headers['content-range']]).toEqual([206, '234', 'bytes 2-4/10']);
    expect((await get('/models/a.ogg', { range: 'bytes=-3' })).body.toString()).toBe('789');
    expect((await get('/models/a.ogg', { range: 'bytes=50-' })).status).toBe(416);
    const head = await get('/models/a.ogg', {}, 'HEAD');
    expect([head.headers['content-length'], head.body.length]).toEqual(['10', 0]);
    expect((await get('/models/none.glb')).status).toBe(404);
    expect((await get('/', {}, 'POST')).status).toBe(405);
  });

  it('does not let anyone out of the folder', async () => {
    for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/models/..%2f..%2fsecret.txt', '/..%5csecret.txt', '/%00', '/%', '/.env', '//../secret.txt']) {
      const r = await get(p);
      expect(r.status, p).toBe(400);
      expect(r.body.toString()).not.toBe('secret');
    }
  });

  it('reports health', async () => {
    const r = await get('/healthz');
    expect(r.status).toBe(200);
    expect(JSON.parse(r.body.toString())).toMatchObject({ ok: true, players: 0, rooms: 0 });
  });
});
