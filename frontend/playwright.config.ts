import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests drive the real game in a real browser. Locally they use the
 * installed Edge (no browser download); CI installs Chromium.
 */
const CI = !!process.env.CI;

export default defineConfig({
  testDir: 'e2e',
  // `.e2e.ts` keeps these out of vitest, which picks up *.test and *.spec.
  testMatch: '**/*.e2e.ts',
  timeout: 240_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    ...(CI ? {} : { channel: 'msedge' }),
    viewport: { width: 1366, height: 768 },
    locale: 'es-AR',
    // The 3D board needs WebGL, which headless browsers render in software.
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
    trace: 'retain-on-failure',
  },
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: !CI, timeout: 120_000 },
});
