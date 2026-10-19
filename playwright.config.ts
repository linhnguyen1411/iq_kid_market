import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: false,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5175',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'phone-small-360',
      use: {
        viewport: { width: 360, height: 640 },
        isMobile: true,
        hasTouch: true,
        userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      },
    },
    {
      name: 'phone-ios-iphone13',
      use: {
        ...devices['iPhone 13'],
      },
    },
    {
      name: 'phone-android-pixel7',
      use: {
        ...devices['Pixel 7'],
      },
    },
    {
      name: 'tablet-portrait-ipad',
      use: {
        ...devices['iPad (gen 7)'],
      },
    },
    {
      name: 'tablet-landscape-ipad',
      use: {
        ...devices['iPad (gen 7) landscape'],
      },
    },
    {
      name: 'desktop-chrome',
      use: {
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
