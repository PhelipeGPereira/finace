import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // O pacote compartilhado é CommonJS; o pre-bundle cuida da interop.
  optimizeDeps: {
    include: ['@finace/shared'],
  },
  server: {
    port: 5173,
    strictPort: true,
    // Proxy same-origin: cookies de sessão funcionam em dev sem CORS.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3333',
        changeOrigin: false,
      },
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    // O pacote compartilhado é CommonJS e vive fora de node_modules (workspace).
    // Sem isto o Rollup não enxerga os re-exports (`__exportStar`) no build.
    commonjsOptions: {
      include: [/node_modules/, /packages[\\/]shared[\\/]/],
    },
  },
});
