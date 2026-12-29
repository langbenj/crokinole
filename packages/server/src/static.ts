import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

const gzipAsync = promisify(gzip);

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.ktx2': 'image/ktx2',
  '.hdr': 'image/vnd.radiance',
  '.exr': 'image/x-exr',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};
/** Named after what is in the file, not when it was written: a new release does not make players fetch every film and model again. */
const tags = new Map<string, { stamp: string; tag: Promise<string> }>();
function contentTag(file: string, st: { size: number; mtimeMs: number }): Promise<string> {
  const stamp = `${st.size}-${st.mtimeMs}`, hit = tags.get(file); if (hit?.stamp === stamp) return hit.tag;
  const tag = new Promise<string>((ok, no) => { const h = createHash('sha1'); createReadStream(file).on('data', (d) => h.update(d)).on('error', no).on('end', () => ok(`"${h.digest('base64url').slice(0, 20)}"`)); });
  tag.catch(() => tags.delete(file)); tags.set(file, { stamp, tag }); return tag;
}
const GZIP = new Set(['.html', '.js', '.mjs', '.css', '.json', '.map', '.webmanifest', '.txt', '.md', '.xml', '.svg', '.wasm', '.gltf', '.glb', '.bin', '.hdr']);
const GZIP_MAX = 16 * 1024 * 1024;

/** Vite puts files with a content hash flat into /assets/. Asking for a capital or digit keeps names like "x-material.js" out. */
const HASHED = /^\/assets\/[^/]*-(?=[\w-]*[A-Z0-9])[\w-]{8}\.[a-z0-9]+(\.map)?$/;

/** Maps a URL path to a file inside root, or null when it is malformed or tries to get out. */
export function safePath(root: string, urlPath: string): string | null {
  let p: string;
  try {
    p = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (!p.startsWith('/') || /[\0\\]/.test(p)) return null;
  // Also refuses "..", "." and hidden files.
  if (p.split('/').some((part) => part.startsWith('.'))) return null;
  const base = resolve(root);
  const full = resolve(join(base, p));
  return full === base || full.startsWith(base + sep) ? full : null;
}

export type StaticHandler = (req: IncomingMessage, res: ServerResponse, urlPath: string) => Promise<void>;

export function createStatic(root: string): StaticHandler {
  /** Compressed text files. The set of files is fixed at build time, so this cannot grow without limit. */
  const zipped = new Map<string, { etag: string; body: Promise<Buffer> }>();

  const plain = (res: ServerResponse, code: number, text: string): void => {
    res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(text);
  };
  const fileInfo = async (path: string) => {
    try {
      const st = await stat(path);
      return st.isFile() ? st : null;
    } catch {
      return null;
    }
  };

  return async (req, res, urlPath) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      return plain(res, 405, 'Method not allowed');
    }
    const asked = safePath(root, urlPath);
    if (asked === null) return plain(res, 400, 'Bad path');

    let file = asked;
    let st = await fileInfo(file);
    if (!st) {
      // Pages of the app such as /r/ABCDE have no extension. A missing asset must stay a 404.
      if (extname(asked) !== '') return plain(res, 404, 'Not found');
      file = join(resolve(root), 'index.html');
      st = await fileInfo(file);
      if (!st) return plain(res, 503, 'The game client has not been built');
    }

    const ext = extname(file).toLowerCase();
    const etag = await contentTag(file, st);
    res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream');
    res.setHeader(
      'Cache-Control',
      ext === '.html' ? 'no-cache' : HASHED.test(urlPath) || /[?&]v=[0-9a-f]{8}$/.test(req.url ?? '') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600, stale-while-revalidate=604800',
    );

    const canZip = GZIP.has(ext) && st.size > 512 && st.size < GZIP_MAX;
    if (canZip) res.setHeader('Vary', 'Accept-Encoding');
    const zip = canZip && acceptsGzip(req.headers['accept-encoding']);
    const tag = zip ? etag.replace(/"$/, '-gz"') : etag;
    res.setHeader('ETag', tag);
    if (req.headers['if-none-match']?.split(',').some((t) => t.trim().replace(/^W\//, '') === tag)) {
      res.writeHead(304);
      res.end();
      return;
    }

    if (zip) {
      let hit = zipped.get(file);
      if (!hit || hit.etag !== etag) {
        hit = { etag, body: readFile(file).then((b) => gzipAsync(b, { level: 9 })) };
        hit.body.catch(() => zipped.delete(file));
        zipped.set(file, hit);
      }
      const body = await hit.body;
      res.writeHead(200, { 'Content-Encoding': 'gzip', 'Content-Length': body.length });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }

    // Safari plays audio only from servers that answer range requests.
    res.setHeader('Accept-Ranges', 'bytes');
    let start = 0;
    let end = st.size - 1;
    let code = 200;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    const ifRange = req.headers['if-range'];
    if (range && (range[1] || range[2]) && (ifRange === undefined || ifRange === tag)) {
      if (range[1]) {
        start = Number(range[1]);
        if (range[2]) end = Math.min(end, Number(range[2]));
      } else {
        start = Math.max(0, st.size - Number(range[2]));
      }
      if (start > end) {
        res.setHeader('Content-Range', `bytes */${st.size}`);
        return plain(res, 416, 'Range not satisfiable');
      }
      code = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${st.size}`);
    }
    res.writeHead(code, { 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD' || st.size === 0) {
      res.end();
      return;
    }
    const stream = createReadStream(file, { start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  };
}

function acceptsGzip(header: string | string[] | undefined): boolean {
  return String(header ?? '').split(',').some((part) => /^\s*(gzip|\*)\s*(;\s*q=(?!0(\.0*)?\s*$).*)?$/i.test(part));
}
