import { test, expect } from '@playwright/test';

test.describe('F4 BUG-05: Scratch Orientation Advisory Banner', () => {
  test('Verify portrait banner displays on 360x740, hides on 740x360, and dismisses to sessionStorage', async ({ page }) => {
    // 1. Portrait mode 360x740
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('http://localhost:5175/scratch');
    await page.waitForTimeout(500);

    const banner = page.locator('div[role="status"]', {
      hasText: 'Mẹo: xoay ngang điện thoại để ghép khối Scratch dễ hơn nhé!',
    });
    await expect(banner).toBeVisible({ timeout: 5000 });
    await page.screenshot({ path: 'qa-evidence/bug-05/scratch_portrait_360x740.png' });

    // 2. Rotate to Landscape 740x360
    await page.setViewportSize({ width: 740, height: 360 });
    await page.waitForTimeout(500);
    await expect(banner).toBeHidden();
    await page.screenshot({ path: 'qa-evidence/bug-05/scratch_landscape_740x360.png' });

    // 3. Rotate back to Portrait 360x740
    await page.setViewportSize({ width: 360, height: 740 });
    await page.waitForTimeout(500);
    await expect(banner).toBeVisible();

    // 4. Click "Ẩn" button
    const dismissBtn = banner.getByRole('button', { name: 'Ẩn' });
    await dismissBtn.click();
    await page.waitForTimeout(300);

    await expect(banner).toBeHidden();
    await page.screenshot({ path: 'qa-evidence/bug-05/scratch_dismissed_360x740.png' });

    const storedValue = await page.evaluate(() => sessionStorage.getItem('iqkids_hide_scratch_portrait_hint'));
    expect(storedValue).toBe('true');

    // 5. Reload page at 360x740 -> Banner remains hidden
    await page.reload();
    await page.waitForTimeout(500);
    await expect(banner).toBeHidden();
  });
});
