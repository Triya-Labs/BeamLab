import { fileURLToPath } from 'node:url';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: {
    alias: {
      // jsPDF's optional helpers for HTML and SVG input, which the report does not use
      html2canvas: path('./src/stubs/unused.ts'),
      dompurify: path('./src/stubs/unused.ts'),
      canvg: path('./src/stubs/unused.ts'),
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700,
    rollupOptions: { input: { app: path('./index.html'), help: path('./help/index.html') } },
  },
  plugins: [
    VitePWA({
      registerType: 'prompt', // the user decides when to reload into a new version
      injectRegister: false, // src/ui/pwa.ts does it
      manifest: {
        id: '/',
        name: 'Beam Lab',
        short_name: 'Beam Lab',
        description:
          'Beam calculator: shear, moment, deflection, reactions, moving loads, code checks and hand calculations.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        categories: ['productivity', 'utilities', 'education'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        // everything the app needs offline: code, catalogue, fonts, help page
        globPatterns: ['**/*.{js,css,html,json,woff2,ttf,svg,png,webp}'],
        // KaTeX also ships old font formats; browsers with service workers use woff2
        globIgnores: ['**/assets/KaTeX*.ttf', '404.html'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: null, // both pages are precached under their own address
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
