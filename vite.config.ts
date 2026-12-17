import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const uiBuilderAssetsPath = path.resolve(__dirname, 'node_modules/@ngochoinct/ui-builder/assets');

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        strategies: 'generateSW',
        manifest: false, // Sử dụng public/manifest.json hiện có
        workbox: {
          globPatterns: ['assets/**/*.{js,css,ttf,woff,woff2,png,svg,webp}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\/.*/, /^\/ws\/.*/],
          runtimeCaching: [
            {
              urlPattern: /^\/api\/|\/ws\//,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'iqkids-pages-cache',
                networkTimeoutSeconds: 3,
              },
            },
            {
              urlPattern: /\.(?:js|css|ttf|woff2?|png|svg|webp|ico)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'iqkids-static-assets',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 30 * 24 * 60 * 60,
                },
              },
            },
          ],
        },
      }),
      // Plugin serve /assets từ @ngochoinct/ui-builder để PixelTile, Mascot, PixelIcon hoạt động
      {
        name: 'serve-ui-builder-assets',
        configureServer(server) {
          server.middlewares.use('/assets', (req, res, next) => {
            const filePath = path.join(uiBuilderAssetsPath, req.url || '');
            if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
              const ext = path.extname(filePath).toLowerCase();
              const mimeMap: Record<string, string> = {
                '.webp': 'image/webp',
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.ttf': 'font/ttf',
                '.json': 'application/json',
              };
              res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
              res.setHeader('Cache-Control', 'public, max-age=86400');
              fs.createReadStream(filePath).pipe(res as any);
            } else {
              next();
            }
          });
        },
        configurePreviewServer(server) {
          server.middlewares.use('/assets', (req, res, next) => {
            const filePath = path.join(uiBuilderAssetsPath, req.url || '');
            if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
              const ext = path.extname(filePath).toLowerCase();
              const mimeMap: Record<string, string> = {
                '.webp': 'image/webp',
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.ttf': 'font/ttf',
                '.json': 'application/json',
              };
              res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
              res.setHeader('Cache-Control', 'public, max-age=86400');
              fs.createReadStream(filePath).pipe(res as any);
            } else {
              next();
            }
          });
        },
      },
    ],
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
      port: Number(process.env.VITE_PORT) || 5173,
      strictPort: false,
      // Cursor/cloud preview uses a public hostname; Vite 6 blocks it unless allowed.
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      // Forward moi goi /api/* sang FastAPI backend that (port 8000).
      // App.tsx van goi fetch('/api/...') nhu cu, khong kan sua code frontend.
      proxy: {
        '/api': {
          target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
          changeOrigin: true,
        },
      },
      fs: {
        allow: ['.', uiBuilderAssetsPath],
      },
    },
    preview: {
      port: Number(process.env.VITE_PORT) || 5173,
      strictPort: false,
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
