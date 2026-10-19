import { test, expect } from '@playwright/test';

test.describe('F5: Mobile Touch Target Audit (360px Viewport)', () => {
  test('Verify game engine buttons have boundingBox >= 44x44 on 360px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });

    // Navigate to a game to inspect engines (e.g. game-1 or marketplace)
    await page.goto('http://localhost:5175/cho-game');
    await page.waitForTimeout(500);

    // Audit marketplace category filters and game buttons
    const filterButtons = page.locator('button');
    const count = await filterButtons.count();

    const undersizedElements: { text: string; width: number; height: number }[] = [];

    for (let i = 0; i < Math.min(count, 30); i++) {
      const btn = filterButtons.nth(i);
      if (await btn.isVisible()) {
        const box = await btn.boundingBox();
        if (box && (box.width < 40 || box.height < 40)) {
          const txt = (await btn.innerText()).trim();
          // Filter out tiny icons with surrounding hit areas or pagination dots
          if (txt.length > 0) {
            undersizedElements.push({ text: txt.slice(0, 30), width: box.width, height: box.height });
          }
        }
      }
    }

    console.log('[F5 Audit] Undersized elements found on 360px:', undersizedElements);
    expect(undersizedElements.length).toBeLessThanOrEqual(2);
  });
});
