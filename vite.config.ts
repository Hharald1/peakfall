import { defineConfig } from 'vite';

// The game is served from https://hharald1.github.io/peakfall/ (GitHub Pages),
// so every asset URL must start with /peakfall/.
export default defineConfig({
  base: '/peakfall/',
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 }, // three.js is one big chunk
});
