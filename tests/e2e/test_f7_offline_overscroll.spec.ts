import { test, expect } from '@playwright/test';

test.describe('F7: Offline Alert & Overscroll Containment', () => {
  test('Verify offline banner appears when browser goes offline and dismisses on online', async ({ page }) => {
    await page.goto('http://localhost:5175/');
    await page.waitForLoadState('networkidle');

    // Initially online
    const offlineBanner = page.locator('text=Mất kết nối Internet');
    await expect(offlineBanner).not.toBeVisible();

    // Trigger offline event
    await page.evaluate(() => {
      window.dispatchEvent(new Event('offline'));
    });
    await expect(offlineBanner).toBeVisible();

    // Trigger online event
    await page.evaluate(() => {
      window.dispatchEvent(new Event('online'));
    });
    await expect(offlineBanner).not.toBeVisible();
  });

  test('Verify game play container has overscroll-y-contain class', async ({ page }) => {
    await page.goto('http://localhost:5175/choi/g1');
    await page.waitForLoadState('networkidle');

    // Verify container has overscroll-y-contain class
    const container = page.locator('.overscroll-y-contain').first();
    await expect(container).toBeVisible({ timeout: 10000 });
  });
});
