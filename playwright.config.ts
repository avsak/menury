import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/visual',
  outputDir: './test-results/visual',
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,
  workers: 2,
  use: {
    baseURL: 'http://127.0.0.1:4173/menury/',
    timezoneId: 'Europe/Minsk',
    locale: 'ru-RU',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'iphone-se-webkit', use: { ...devices['iPhone SE'] } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 15'] } },
    { name: 'ipad-webkit', use: { ...devices['iPad Pro 11'] } },
    { name: 'iphone-chromium', use: { ...devices['iPhone 15'], browserName: 'chromium' } },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/menury/',
    reuseExistingServer: false,
  },
});
