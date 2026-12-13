import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    base: env.VITE_BASE || '/randomwalk/',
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
          'scripts/poi/fixtures.ts',
        ],
        reporter: ['text-summary', 'html'],
        thresholds: {
          'src/geo/**': { lines: 95 },
        },
      },
    },
  };
});
