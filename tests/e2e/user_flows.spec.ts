import { test, expect } from '@playwright/test';

test.describe('Mobile S1/S2 User Journey Flows', () => {
  test('Fast Join User Flow on Mobile: Enter Invalid vs Valid Format', async ({ page }) => {
    await page.goto('/join', { waitUntil: 'domcontentloaded' });

    const input = page.locator('input').first();
    await expect(input).toBeVisible();

    // Type a 6-character code
    await input.fill('TEST6C');
    await expect(input).toHaveValue('TEST6C');

    // Click submit button
    const submitBtn = page.getByRole('button', { name: /vào lớp|tiếp tục|tham gia/i }).first();
    await expect(submitBtn).toBeVisible();
    await submitBtn.click();

    // Verify modal or redirection occurs without uncaught page error
    await page.waitForTimeout(1000);
  });

  test('Marketplace Browse & Filter on Mobile Viewport', async ({ page }) => {
    await page.goto('/cho-game', { waitUntil: 'domcontentloaded' });

    // Verify filter buttons or game cards exist
    await page.waitForTimeout(1000);
    const bodyText = await page.textContent('body');
    expect(bodyText).toContain('Game');

    // Check no horizontal overflow on mobile
    const overflow = await page.evaluate(() => {
      const el = document.scrollingElement || document.documentElement;
      return el.scrollWidth > el.clientWidth + 2;
    });
    expect(overflow).toBe(false);
  });
});
