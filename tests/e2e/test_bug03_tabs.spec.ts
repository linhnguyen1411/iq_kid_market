import { test, expect } from '@playwright/test';

test.describe('F2 BUG-03: Left Menu / Tabs on narrow mobile', () => {
  test('Check ClassroomDetailPage tabs on 320px and 360px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 600 });

    const validToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1XzE3ODkwMjc1MDI1NThfYWE2OSIsInVzZXJuYW1lIjoiZ3ZfbGluaCIsInJvbGUiOiJ0ZWFjaGVyIiwiZXhwIjoxNzkyNDg1ODQ1LCJ0b2tlbl90eXBlIjoiYWNjZXNzIn0.QeVSl-h7zHUbwWc2lQjQYPGN_qc7xEsiEqWjUQcaSCw';
    await page.addInitScript((tok) => {
      localStorage.setItem('iqkids_auth_token', tok);
      localStorage.setItem('iqkids_current_user_id', 'u_1789027502558_aa69');
    }, validToken);

    await page.goto('http://localhost:5175/teacher/classes/cr_1790575389021_1f6fd5');
    const firstTab = page.locator('aside nav button').first();
    await firstTab.waitFor({ state: 'visible', timeout: 10000 });

    const firstBox = await firstTab.boundingBox();
    console.log(`[320px] First aside tab width: ${firstBox?.width}, viewport width: 320`);

    const secondTab = page.locator('aside nav button').nth(1);
    const secondBox = await secondTab.boundingBox();
    console.log(`[320px] Second aside tab X: ${secondBox?.x}, width: ${secondBox?.width}`);

    await page.screenshot({ path: 'qa-evidence/bug-03/tabs_320px_after.png' });

    // Check 360px
    await page.setViewportSize({ width: 360, height: 740 });
    await page.waitForTimeout(300);
    const box360_1 = await firstTab.boundingBox();
    const box360_2 = await secondTab.boundingBox();
    console.log(`[360px] First aside tab width: ${box360_1?.width}, Second aside tab X: ${box360_2?.x}`);
    await page.screenshot({ path: 'qa-evidence/bug-03/tabs_360px_after.png' });
  });
});
