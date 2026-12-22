import { defineConfig } from '@playwright/test';
const prefix = '/Blistr./';
const baseURL = 'http://127.0.0.1:4189' + prefix;
export default defineConfig({
  testDir: './browser',
  workers: 1,
  timeout: 45000,
  expect: { timeout: 10000 },
  use: {
    baseURL,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    colorScheme: 'dark',
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    },
  },
  webServer: {
    command: 'npm run build:site && node tools/serve.mjs',
    env: { SITE_PREFIX: prefix, PORT: '4189' },
    url: baseURL,
    reuseExistingServer: false,
  },
});
