import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks: (id) => {
            if (id.includes('node_modules')) {
              if (
                id.includes('react') ||
                id.includes('react-dom') ||
                id.includes('react-router-dom')
              ) {
                return 'react-core';
              }
              if (id.includes('blockly')) {
                return 'blockly-vendor';
              }
              if (id.includes('recharts') || id.includes('d3')) {
                return 'ui-charts';
              }
              if (id.includes('lucide-react') || id.includes('motion')) {
                return 'ui-libs';
              }
            }
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      // Cursor/cloud preview uses a public hostname; Vite 6 blocks it unless allowed.
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      // Forward moi goi /api/* sang FastAPI backend that (port 8000).
      // App.tsx van goi fetch('/api/...') nhu cu, khong can sua code frontend.
      proxy: {
        '/api': {
          target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
          changeOrigin: true,
        },
      },
    },
    preview: {
      // vite preview (dung trong Docker production) can proxy rieng, khong dung chung 'server'
      proxy: {
        '/api': {
          target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
          changeOrigin: true,
        },
      },
    },
  };
});
