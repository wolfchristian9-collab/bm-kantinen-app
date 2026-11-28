import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

/**
 * E2E-Tests gegen den Produktions-Build (inkl. Service Worker).
 * WebKit = Safari-Engine mit iPhone- und iPad-Profil; Chromium nur für den PWA-Installierbarkeits-Check.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    acceptDownloads: true,
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    { name: 'iphone-webkit', use: { ...devices['iPhone 15'] }, testIgnore: /pwa-install/ },
    { name: 'ipad-webkit', use: { ...devices['iPad Pro 11'] }, testIgnore: /pwa-install/ },
    { name: 'pwa-chromium', use: { ...devices['Desktop Chrome'] }, testMatch: /pwa-install/ },
  ],
});
