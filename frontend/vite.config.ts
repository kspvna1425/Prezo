import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

/**
 * On Vercel, also copy the build to <repo>/dist, so the deploy works whether the
 * project's Root Directory is the repo root or `frontend` (both then find "dist").
 */
function vercelRootDist(): Plugin {
  return {
    name: 'vercel-root-dist',
    apply: 'build',
    closeBundle() {
      if (!process.env.VERCEL) return;
      const out = path.resolve(__dirname, 'dist');
      const rootDist = path.resolve(__dirname, '../dist');
      fs.rmSync(rootDist, { recursive: true, force: true });
      fs.cpSync(out, rootDist, { recursive: true });
    },
  };
}

export default defineConfig({
  plugins: [react(), vercelRootDist()],
  resolve: { alias: { '@shared': path.resolve(__dirname, '../backend/shared/src') } },
  server: {
    port: 5173,
    proxy: { '/api': { target: process.env.API_PROXY_TARGET || 'http://localhost:4000', changeOrigin: true } },
  },
  build: { chunkSizeWarningLimit: 2500 },
});
