import { loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const THEME_COLOR = '#0b6bcb';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  const base = env.VITE_BASE || '/randomwalk/';

  return {
    base,
    plugins: [
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'script',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'RandomWalk — прогулка-сюрприз',
          short_name: 'RandomWalk',
          description: 'Выбери радиус, и стрелка поведёт к случайному интересному месту Еревана',
          lang: 'ru',
          start_url: base,
          scope: base,
          display: 'standalone',
          orientation: 'portrait',
          theme_color: THEME_COLOR,
          background_color: '#ffffff',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{html,js,css,svg,png,json}'],
          globIgnores: ['**/simulator-*.js'],
          navigateFallback: 'index.html',
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
        },
      }),
    ],
    server: {
      host: true,
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
      coverage: {
        enabled: true,
        provider: 'v8',
        include: ['src/**/*.ts', 'scripts/**/*.ts'],
        exclude: [
          '**/*.test.ts',
          '**/index.ts',
          'src/main.ts',
          'scripts/build-poi.ts',
          '**/fixtures.ts',
        ],
        reporter: ['text-summary', 'html'],
        thresholds: {
          'src/geo/**': { lines: 95 },
        },
      },
    },
  };
});
