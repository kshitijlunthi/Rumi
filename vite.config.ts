import { existsSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// `--mode pages` builds the version for GitHub Pages: no server, and an address below the domain.
export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? (process.env.PAGES_BASE ?? '/Rumi/') : '/',
  plugins: [react(), tailwindcss()],
  define: { __HAS_SONG__: JSON.stringify(existsSync('public/music/song.mp3')) },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8787' },
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, outDir: mode === 'pages' ? 'dist-pages' : 'dist' },
}));
