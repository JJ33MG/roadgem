import path from 'path';
import { fileURLToPath } from 'url';

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

import { adLandingPlugin } from './adLanding.plugin';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    adLandingPlugin(),
    // Installable on the phone's home screen: one site that opens like an app (design: approach A).
    VitePWA({
      registerType: 'autoUpdate',
      // Registered in main.tsx so a new version replaces the cached one at once.
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'RoamGem',
        short_name: 'RoamGem',
        description: 'Plan a road trip with the days, the stays and the gems on the way.',
        theme_color: '#035f5c',
        background_color: '#fcf9f3',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // A trip opened from an ad comes from the server: its first screen is in that page (26 Dec).
        navigateFallbackDenylist: [/^\/api\//, /[?&]from_ad=/],
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: Number(process.env.PORT) || 5173,
  },
  // Tests compare the ad's first screen with the backend's version of it (adHero.test.tsx).
  ...(process.env.VITEST ? { server: { fs: { allow: ['..'] } } } : {}),
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
