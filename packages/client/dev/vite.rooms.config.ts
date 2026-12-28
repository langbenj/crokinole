// Own cache folder so this preview server (port 5202) can run beside the others.
import { defineConfig } from 'vite';
export default defineConfig({ cacheDir: '/tmp/crok-rooms-a/vite', server: { port: 5202, strictPort: true, hmr: false }, worker: { format: 'es' } });
