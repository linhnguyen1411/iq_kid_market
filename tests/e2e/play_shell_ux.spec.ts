import { test, expect, type Page } from '@playwright/test';

async function supportsElementFullscreen(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (typeof document.fullscreenEnabled === 'boolean' && !document.fullscreenEnabled) {
      return Boolean(root.webkitRequestFullscreen);
    }
    return Boolean(root.requestFullscreen || root.webkitRequestFullscreen);
  });
}

async function assertShellFullscreen(page: Page) {
  if (!(await supportsElementFullscreen(page))) return;
  await expect
    .poll(() =>
      page.evaluate(
        () => Boolean(document.fullscreenElement && document.fullscreenElement.hasAttribute('data-play-shell')),
      ),
    )
    .toBe(true);
}

async function countVisibleNavControls(page: Page) {
  return page.evaluate(() => {
    const isVisible = (el: Element) => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    };
    const navButtons = [...document.querySelectorAll('button')].filter((btn) => {
      if (!isVisible(btn)) return false;
      const label = `${btn.innerText || ''} ${btn.getAttribute('aria-label') || ''}`.trim();
      return /Trở về|Thoát|Quay lại|Trở Lại|Về Danh Sách Bài/i.test(label) &&
        !/toàn màn hình/i.test(label);
    });
    const fullscreenButtons = [...document.querySelectorAll('button')].filter((btn) => {
      if (!isVisible(btn)) return false;
      return /toàn màn hình/i.test(btn.getAttribute('aria-label') || '');
    });
    return { navButtons: navButtons.length, fullscreenButtons: fullscreenButtons.length };
  });
}

test.describe('Play shell: single navigation bar & auto fullscreen', () => {
  test('Game play enters fullscreen automatically and shows only one navigation bar', async ({ page }) => {
    await page.goto('/cho-game', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Chơi ngay|Chơi|Bắt đầu/i }).first().click();
    await expect(page).toHaveURL(/\/choi\//);

    await assertShellFullscreen(page);

    await expect(page.locator('#back_to_game_prep')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Trở về', exact: true })).toBeVisible();

    const fullscreenSupported = await supportsElementFullscreen(page);
    const { navButtons, fullscreenButtons } = await countVisibleNavControls(page);
    expect(navButtons).toBe(1);
    expect(fullscreenButtons).toBe(fullscreenSupported ? 1 : 0);
    if (!fullscreenSupported) {
      const shellFillsViewport = await page.evaluate(() => {
        const shell = document.querySelector('[data-play-shell]');
        if (!shell) return false;
        const rect = shell.getBoundingClientRect();
        return Math.abs(rect.width - window.innerWidth) <= 1 && Math.abs(rect.height - window.innerHeight) <= 1;
      });
      expect(shellFillsViewport).toBe(true);
    }

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflowX).toBe(false);
  });

  test('Scratch lesson enters fullscreen, hides app chrome and has one navigation bar', async ({ page }) => {
    await page.goto('/scratch', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Vào học/i }).first().click();
    await expect(page.locator('[data-play-shell]')).toBeVisible();

    await assertShellFullscreen(page);

    await expect(page.locator('nav[aria-label="Thanh điều hướng di động"]')).toHaveCount(0);
    await expect(page.locator('header')).toHaveCount(0);

    const fullscreenSupported = await supportsElementFullscreen(page);
    const { navButtons, fullscreenButtons } = await countVisibleNavControls(page);
    expect(navButtons).toBe(1);
    expect(fullscreenButtons).toBe(fullscreenSupported ? 1 : 0);
    if (!fullscreenSupported) {
      const shellFillsViewport = await page.evaluate(() => {
        const shell = document.querySelector('[data-play-shell]');
        if (!shell) return false;
        const rect = shell.getBoundingClientRect();
        return Math.abs(rect.width - window.innerWidth) <= 1 && Math.abs(rect.height - window.innerHeight) <= 1;
      });
      expect(shellFillsViewport).toBe(true);
    }

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflowX).toBe(false);
  });
});
