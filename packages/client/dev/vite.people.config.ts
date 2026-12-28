import { defineConfig } from 'vite';
/** Fixed-port server for shooting stills: no hot reload, so other people's edits cannot reload the page mid-shot. */
export default defineConfig({ server: { port: 5204, strictPort: true, hmr: false, watch: null }, cacheDir: '/tmp/crok-people/vite-cache' });
