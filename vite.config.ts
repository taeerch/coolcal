/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  // Written into every backup file (DATA_MODEL §8)
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // the app shows "new version available" instead of reloading silently (T17)
      injectRegister: false, // registered from src/ui/app/registerServiceWorker.ts
      manifest: {
        name: 'COOLCAL',
        short_name: 'COOLCAL',
        lang: 'he',
        dir: 'rtl',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#F5F6F3',
        theme_color: '#F5F6F3',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The reference foods (~0.2 MB compressed) are part of the install, so search works offline (NUT-8).
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}', 'foods/*.json'],
        // The OCR engine and models (~7 MB) are not part of the install: they are fetched on the first
        // import and kept for offline use (ADR 0004).
        globIgnores: ['ocr/**'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/ocr/'),
            handler: 'CacheFirst',
            options: { cacheName: 'coolcal-ocr' },
          },
        ],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { target: 'es2022', sourcemap: true, manifest: true },
  test: {
    environment: 'jsdom',
    // Off: in Vitest 5.1 a coverage run that reuses modules cached by a plain run fails to start (DL-53).
    fsModuleCache: false,
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/domain/**'],
      exclude: ['src/**/*.test.*', 'src/**/*.fixture.*', 'src/domain/**/index.ts'],
      thresholds: { lines: 90 }, // NFR-12
    },
  },
});
