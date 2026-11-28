import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/**
 * BASE_PATH: Pfad, unter dem die App ausgeliefert wird.
 * GitHub Pages (Projektseite): "/<repo-name>/" – wird im Workflow gesetzt.
 */
const base = process.env.BASE_PATH ?? '/';

/** Safari/iOS 15 ist die Mindestversion (siehe DECISIONS.md). */
const TARGET = ['es2020', 'safari15', 'ios15'];

const stub = fileURLToPath(new URL('./src/pdf/stubs/empty.ts', import.meta.url));

export default defineConfig({
  base,
  resolve: {
    // Optionale jsPDF-Abhängigkeiten werden nicht benötigt (siehe src/pdf/stubs/empty.ts)
    alias: { html2canvas: stub, canvg: stub, dompurify: stub },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    target: TARGET,
    cssTarget: ['safari15', 'ios15'],
    // jsPDF ist groß, wird aber per dynamic import nur bei Bedarf geladen (offline vorab gecacht)
    chunkSizeWarningLimit: 1200,
    sourcemap: false,
  },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: base,
        name: 'BM Kantinen App',
        short_name: 'Kantine',
        description: 'Rezepte, Wochenplan und Einkaufsliste für die Kantine – offline.',
        lang: 'de',
        dir: 'ltr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#ffffff',
        theme_color: '#3399ff',
        categories: ['food', 'productivity'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2,ttf}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: false,
        skipWaiting: false,
      },
      devOptions: { enabled: false },
    }),
  ],
});
