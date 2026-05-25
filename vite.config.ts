import { fileURLToPath } from 'node:url';
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// SharedArrayBuffer (multi-threaded Stockfish) requires cross-origin isolation.
// Production deployments MUST send these same headers (see NOTES.md).
const crossOriginIsolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

/**
 * Copy the pinned Stockfish-WASM lite builds from node_modules into
 * public/stockfish/ so they ship as static assets (the engine files are large
 * binaries, kept out of git and regenerated from the pinned package). Runs for
 * both dev and build.
 */
function stockfishAssets(): Plugin {
  const files = [
    'stockfish-18-lite.js',
    'stockfish-18-lite.wasm',
    'stockfish-18-lite-single.js',
    'stockfish-18-lite-single.wasm',
  ];
  const from = fileURLToPath(new URL('./node_modules/stockfish/bin', import.meta.url));
  const to = fileURLToPath(new URL('./public/stockfish', import.meta.url));
  return {
    name: 'stockfish-assets',
    buildStart() {
      if (!existsSync(from)) return; // package not installed yet
      mkdirSync(to, { recursive: true });
      for (const f of files) {
        const src = resolve(from, f);
        const dest = resolve(to, f);
        if (!existsSync(src)) continue;
        const stale = !existsSync(dest) || statSync(src).mtimeMs > statSync(dest).mtimeMs;
        if (stale) {
          mkdirSync(dirname(dest), { recursive: true });
          copyFileSync(src, dest);
        }
      }
    },
  };
}

export default defineConfig({
  // Relative base so the built app works when served from a file-relative root
  // (Tauri / Capacitor packaging later), not just from the domain root.
  base: './',
  plugins: [react(), tailwindcss(), stockfishAssets()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: { headers: crossOriginIsolation },
  preview: { headers: crossOriginIsolation },
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    setupFiles: ['./src/test/setupTf.ts'],
    css: false,
  },
});
