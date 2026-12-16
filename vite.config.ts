import { defineConfig } from 'vite';

// base relativa: funciona tanto em localhost quanto em usuario.github.io/MultiMove/
export default defineConfig({
  base: './',
  build: {
    // O Three.js (~550 kB) fica num pedaço separado, baixado só no modo personagens.
    chunkSizeWarningLimit: 600,
  },
});
