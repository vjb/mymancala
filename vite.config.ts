import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/** Stamps a unique build id into dist/sw.js so each deploy gets a fresh offline cache. */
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
      writeFileSync(sw, readFileSync(sw, 'utf8').replace(/__BUILD_ID__/g, id));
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
