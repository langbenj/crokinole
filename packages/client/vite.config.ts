import { defineConfig } from 'vite';
const server = process.env.CROK_SERVER ?? 'ws://localhost:8787';
export default defineConfig({
  server: { port: Number(process.env.CROK_PORT ?? 5173), strictPort: !!process.env.CROK_PORT, hmr: !process.env.CROK_PORT, proxy: { '/ws': { target: server, ws: true } } },
  worker: { format: 'es' },
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 1500 },
});
