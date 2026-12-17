import { test, expect } from '@playwright/test';

test.describe('F3 BUG-04: Save VietQR image on mobile', () => {
  test('Verify Save QR button presence, boundingBox >= 48px, and trigger behavior', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });

    // Mock student user & session
    await page.addInitScript(() => {
      localStorage.setItem('iqkids_auth_token', 'mock-student-token');
      localStorage.setItem('iqkids_current_user_id', 'student-123');

      // Track share calls
      (window as any).__shareCalled = false;
      (window as any).__shareFiles = [];

      // Mock navigator.canShare & share
      Object.defineProperty(navigator, 'canShare', {
        value: (data: any) => Boolean(data && data.files),
        writable: true,
      });

      Object.defineProperty(navigator, 'share', {
        value: async (data: any) => {
          (window as any).__shareCalled = true;
          (window as any).__shareFiles = data.files;
          return Promise.resolve();
        },
        writable: true,
      });
    });

    await page.route('**/api/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: {
            id: 'student-123',
            name: 'Em Nam',
            username: 'nam_student',
            role: 'student',
            level: 2,
            xp: 200,
          },
          wallet: { balance: 50000, transactions: [] },
          purchases: [],
        }),
      });
    });

    // Mock topup create
    await page.route('**/api/wallet/create-topup-intent', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tx_id: 'tx_mock_123',
          amount: 50000,
          qr_url: 'http://localhost:5175/techcombank_qr.png',
          static_qr_url: 'http://localhost:5175/techcombank_qr.png',
          bank_name: 'Techcombank',
          bank_account: '5488886888',
          account_holder: 'IQ KIDS MARKET',
          transfer_content: 'IQKID 123456',
        }),
      });
    });

    await page.goto('http://localhost:5175/vi-xu');
    await page.waitForTimeout(500);

    // Click on Sinh ma VietQR button to trigger QR modal
    const topupBtn = page.getByRole('button', { name: /sinh mã vietqr/i });
    await topupBtn.waitFor({ state: 'visible' });
    await topupBtn.click();

    // Verify QR modal appears
    const saveQrBtn = page.getByRole('button', { name: /lưu ảnh qr về máy/i });
    await saveQrBtn.waitFor({ state: 'visible', timeout: 5000 });

    const box = await saveQrBtn.boundingBox();
    console.log(`[BUG-04] Save QR button height: ${box?.height}px, width: ${box?.width}px`);
    expect(box?.height).toBeGreaterThanOrEqual(48);

    await page.screenshot({ path: 'qa-evidence/bug-04/wallet_qr_modal_360.png' });

    // Click the Save QR button
    await saveQrBtn.click();
    await page.waitForTimeout(600);

    const shareCalled = await page.evaluate(() => (window as any).__shareCalled);
    console.log(`[BUG-04] navigator.share was called: ${shareCalled}`);
    expect(shareCalled).toBe(true);

    await page.screenshot({ path: 'qa-evidence/bug-04/wallet_qr_saved_feedback_360.png' });
  });
});
