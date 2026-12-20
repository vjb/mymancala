import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Stamps dist/sw.js with a unique build id and the list of built assets, so the service worker precaches the
 * whole build (offline works after one visit, and after every deploy). Fails the build if stamping is incomplete.
 */
function stampServiceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'stamp-service-worker',
    apply: 'build',
    configResolved(cfg) {
      outDir = cfg.build.outDir;
    },
    closeBundle() {
      const sw = join(outDir, 'sw.js');
      if (!existsSync(sw)) return;
      const id = process.env.GITHUB_SHA?.slice(0, 12) || Date.now().toString(36);
      const assetsDir = join(outDir, 'assets');
      const assets = existsSync(assetsDir) ? readdirSync(assetsDir).map((f) => `./assets/${f}`) : [];
      const stamped = readFileSync(sw, 'utf8')
        .replace(/__BUILD_ID__/g, id)
        .replace('/*__BUILD_ASSETS__*/', assets.map((a) => JSON.stringify(a)).join(', '));
      const hasJs = assets.some((a) => /\/index-.*\.js$/.test(a));
      const hasCss = assets.some((a) => a.endsWith('.css'));
      const hasWorker = assets.some((a) => /search\.worker-.*\.js$/.test(a));
      if (stamped.includes('__BUILD_') || !hasJs || !hasCss || !hasWorker) {
        throw new Error(`stamp-service-worker: incomplete precache list (js=${hasJs} css=${hasCss} worker=${hasWorker})`);
      }
      writeFileSync(sw, stamped);
    },
  };
}

export default defineConfig({
  // Relative base: the same build works at a domain root and under /mymancala/ on GitHub Pages.
  base: './',
  plugins: [react(), stampServiceWorker()],
  server: {
    host: true, // Expose to local network (Wi-Fi / LAN)
    port: 5173,
  },
  test: {
    exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**'],
  },
});
