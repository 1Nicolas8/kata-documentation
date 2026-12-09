import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.KATA_URL ?? 'http://localhost:4200';

export default defineConfig({
  testDir: './e2e',
  timeout: 0,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL,
    headless: process.env.KATA_HEADLESS === '1',
    locale: 'es-ES',
    viewport: null,
    actionTimeout: 20_000,
    launchOptions: {
      slowMo: 0,
      args: ['--disable-translate', '--disable-features=Translate,TranslateUI'],
    },
    navigationTimeout: 30_000,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: null,
        deviceScaleFactor: undefined,
        video: 'off',
      },
    },
  ],
});
