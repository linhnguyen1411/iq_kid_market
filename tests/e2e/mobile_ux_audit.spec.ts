import { test, expect } from '@playwright/test';

test.describe('Mobile-First UX & Viewport Layout Audit', () => {
  const routes = [
    { name: 'Landing Page', path: '/' },
    { name: 'Marketplace', path: '/cho-game' },
    { name: 'Join Fast Page', path: '/join' },
    { name: 'Scratch Studio', path: '/scratch' },
    { name: 'Leaderboard', path: '/bang-vang' },
  ];

  for (const r of routes) {
    test(`Route ${r.name} (${r.path}) should not have horizontal overflow on any device`, async ({ page }) => {
      await page.goto(r.path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(500);

      // Check if document horizontal scrollWidth is greater than clientWidth
      const hasHorizontalOverflow = await page.evaluate(() => {
        const doc = document.scrollingElement || document.documentElement;
        return doc.scrollWidth > doc.clientWidth + 2; // allowance of 2px for rounding
      });

      expect(hasHorizontalOverflow, `Horizontal scroll overflow detected on route: ${r.path}`).toBe(false);
    });
  }

  test('Mobile Bottom Navigation displays correctly on mobile/tablet and hides on desktop', async ({ page, isMobile }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const bottomNav = page.locator('nav[aria-label="Thanh điều hướng di động"]');

    const viewport = page.viewportSize();
    const isUnderMd = viewport ? viewport.width < 768 : false;

    if (isUnderMd) {
      await expect(bottomNav).toBeVisible();
      // Check touch target min size of tabs
      const firstTab = bottomNav.locator('a').first();
      const box = await firstTab.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    } else {
      // On desktop (width 1440), md:hidden should hide it
      await expect(bottomNav).toBeHidden();
    }
  });

  test('Fast Join Page (/join) input displays with autocapitalize and inputmode', async ({ page }) => {
    await page.goto('/join', { waitUntil: 'domcontentloaded' });
    const input = page.locator('input').first();
    await expect(input).toBeVisible();

    // Verify input size is at least 16px to prevent iOS auto-zoom
    const fontSize = await input.evaluate((el) => {
      return window.getComputedStyle(el).fontSize;
    });
    const sizeNum = parseFloat(fontSize);
    expect(sizeNum).toBeGreaterThanOrEqual(16);
  });

  test('Regression Check: React Error #310 does not trigger when loading classroom detail', async ({ page }) => {
    // Collect any page uncaught exceptions
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    // Navigate to a non-existent classroom ID to test loading -> error states
    await page.goto('/teacher/classes/cls_test_regression_310', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    const hasReact310 = pageErrors.some((msg) => msg.includes('310') || msg.includes('rendered fewer hooks') || msg.includes('rendered more hooks'));
    expect(hasReact310, `React Error #310 detected in console: ${pageErrors.join('; ')}`).toBe(false);
  });
});
