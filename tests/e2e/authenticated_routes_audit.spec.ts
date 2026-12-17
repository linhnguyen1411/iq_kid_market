import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

test.describe('Authenticated Routes & Comprehensive Overflow Audit', () => {
  const evidenceDir = path.join(process.cwd(), 'qa-evidence');

  test.beforeAll(() => {
    if (!fs.existsSync(evidenceDir)) {
      fs.mkdirSync(evidenceDir, { recursive: true });
    }
  });

  const routesToCheck = [
    { name: 'Teacher_Classes', path: '/teacher' },
    { name: 'Student_Hub', path: '/lop-hoc' },
    { name: 'Wallet', path: '/vi-xu' },
    { name: 'Quests', path: '/nhiem-vu' },
    { name: 'Leaderboard', path: '/bang-vang' },
    { name: 'Marketplace', path: '/cho-game' },
  ];

  for (const r of routesToCheck) {
    test(`Verify ${r.name} (${r.path}) overflow & capture evidence on mobile 360`, async ({ page }, testInfo) => {
      // Mock login or set localStorage token if needed, or navigate directly
      await page.goto(r.path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(600);

      const overflow = await page.evaluate(() => {
        const doc = document.scrollingElement || document.documentElement;
        return {
          scrollWidth: doc.scrollWidth,
          clientWidth: doc.clientWidth,
          hasOverflow: doc.scrollWidth > doc.clientWidth + 2,
        };
      });

      expect(overflow.hasOverflow, `Route ${r.path} has horizontal overflow: scrollWidth=${overflow.scrollWidth}, clientWidth=${overflow.clientWidth}`).toBe(false);

      // Capture screenshot for evidence on phone-small-360
      if (testInfo.project.name === 'phone-small-360') {
        const screenshotPath = path.join(evidenceDir, `${r.name}_360.png`);
        await page.screenshot({ path: screenshotPath, fullPage: false });
      }
    });
  }
});
