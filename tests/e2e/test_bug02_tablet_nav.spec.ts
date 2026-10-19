import { test, expect } from '@playwright/test';

test.describe('F1 BUG-02: Tablet Bottom Nav Check', () => {
  const routes = [
    { path: '/lop-hoc', name: 'student_classes' },
    { path: '/cho-game', name: 'marketplace' },
    { path: '/vi-xu', name: 'wallet' },
    { path: '/teacher', name: 'teacher' },
    { path: '/nhiem-vu', name: 'quests' },
  ];

  test('Check MobileBottomNav visibility & overlap at 768x1024', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });

    // Mock teacher/student login state so routes can render
    await page.addInitScript(() => {
      localStorage.setItem('auth_token', 'mock-token');
      localStorage.setItem(
        'user_data',
        JSON.stringify({
          id: 'test-user',
          name: 'Kiểm Thử Viên',
          username: 'tester',
          role: 'teacher',
          level: 3,
          xp: 450,
          streak: 5,
        })
      );
      localStorage.setItem(
        'wallet_data',
        JSON.stringify({
          balance: 1000,
          total_earned: 2000,
          total_spent: 1000,
        })
      );
    });

    for (const r of routes) {
      await page.goto(`http://localhost:5175${r.path}`);
      await page.waitForTimeout(300);

      // Check if nav is visible
      const nav = page.locator('nav[aria-label="Thanh điều hướng di động"]');
      const isNavVisible = await nav.isVisible();

      console.log(`[768x1024] Route ${r.path} - nav visible: ${isNavVisible}`);

      if (isNavVisible) {
        const navBox = await nav.boundingBox();
        const main = page.locator('main');
        const mainBox = await main.boundingBox();
        console.log(`Nav top: ${navBox?.y}, Main bottom: ${(mainBox?.y ?? 0) + (mainBox?.height ?? 0)}`);
      }

      await page.screenshot({
        path: `qa-evidence/bug-02/${r.name}_768x1024.png`,
        fullPage: false,
      });
    }
  });

  test('Check MobileBottomNav at 1024x768', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });

    await page.addInitScript(() => {
      localStorage.setItem('auth_token', 'mock-token');
      localStorage.setItem(
        'user_data',
        JSON.stringify({
          id: 'test-user',
          name: 'Kiểm Thử Viên',
          username: 'tester',
          role: 'teacher',
          level: 3,
          xp: 450,
          streak: 5,
        })
      );
    });

    for (const r of routes) {
      await page.goto(`http://localhost:5175${r.path}`);
      await page.waitForTimeout(300);

      const nav = page.locator('nav[aria-label="Thanh điều hướng di động"]');
      const isNavVisible = await nav.isVisible();
      console.log(`[1024x768] Route ${r.path} - nav visible: ${isNavVisible}`);

      await page.screenshot({
        path: `qa-evidence/bug-02/${r.name}_1024x768.png`,
        fullPage: false,
      });
    }
  });

  test('Check MobileBottomNav at 360x740', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });

    await page.addInitScript(() => {
      localStorage.setItem('auth_token', 'mock-token');
      localStorage.setItem(
        'user_data',
        JSON.stringify({
          id: 'test-user',
          name: 'Kiểm Thử Viên',
          username: 'tester',
          role: 'teacher',
          level: 3,
          xp: 450,
          streak: 5,
        })
      );
    });

    for (const r of routes) {
      await page.goto(`http://localhost:5175${r.path}`);
      await page.waitForTimeout(300);

      const nav = page.locator('nav[aria-label="Thanh điều hướng di động"]');
      const style = await nav.evaluate((el) => {
        const cs = window.getComputedStyle(el);
        return { display: cs.display, visibility: cs.visibility, opacity: cs.opacity, width: cs.width, height: cs.height };
      });
      console.log(`[360x740] Route ${r.path} - nav style:`, style);
      const isNavVisible = await nav.isVisible();
      expect(isNavVisible).toBe(true);

      const navBox = await nav.boundingBox();
      const main = page.locator('main');
      const mainBox = await main.boundingBox();
      console.log(`[360x740] Route ${r.path} - nav top: ${navBox?.y}, main bottom: ${(mainBox?.y ?? 0) + (mainBox?.height ?? 0)}`);

      await page.screenshot({
        path: `qa-evidence/bug-02/${r.name}_360x740.png`,
        fullPage: false,
      });
    }
  });
});
