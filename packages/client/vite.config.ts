import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const server = process.env.CROK_SERVER ?? 'ws://localhost:8787';

/** A part that imports a file nobody has made yet must not stop the whole build: that part fails when it is loaded, and the game puts its stand-in there. */
const missingParts: Plugin = {
  name: 'crok-missing-parts', apply: 'build', enforce: 'pre',
  resolveId(id, from) {
    const file = id.split('?')[0]!; if (!from || !file.startsWith('.') || !/\/src\/(rooms|people|board|ui)\//.test(from)) return null;
    const at = resolve(dirname(from.split('?')[0]!), file); if (existsSync(at) || existsSync(`${at}.ts`)) return null;
    this.warn(`${id} (wanted by ${from}) does not exist yet: that part will use its stand-in`); return `\0missing:${at}`;
  },
  load(id) { return id.startsWith('\0missing:') ? { code: `throw new Error(${JSON.stringify(`not built yet: ${id.split('/').pop()}`)}); export default null;`, moduleType: 'js' } : null; },
};

export default defineConfig({
  plugins: [missingParts],
  ...(process.env.CROK_CACHE ? { cacheDir: process.env.CROK_CACHE } : {}),
  server: { port: Number(process.env.CROK_PORT ?? 5173), strictPort: !!process.env.CROK_PORT, hmr: !process.env.CROK_PORT, proxy: { '/ws': { target: server, ws: true } } },
  define: { __STAMP__: JSON.stringify(Date.now().toString(36)) }, // so that a new version never reads the last one's lists
  worker: { format: 'es' },
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 1500, rolldownOptions: { shimMissingExports: true } },
});
