import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

test.describe('F6 BUG-06: PWA Service Worker & Manifest Audit', () => {
  test('Verify dist/sw.js exists and precaches assets without caching API/WS', async () => {
    const swPath = path.join(process.cwd(), 'dist', 'sw.js');
    expect(fs.existsSync(swPath)).toBe(true);

    const swContent = fs.readFileSync(swPath, 'utf-8');
    // Verify NetworkOnly or bypass for API/WS (escaped slashes in regex)
    expect(swContent).toMatch(/api/);
    expect(swContent).toMatch(/ws/);
    expect(swContent).toContain('NetworkOnly');
    expect(swContent).toContain('NavigationRoute');
  });

  test('Verify public/manifest.json contains required PWA keys for installability', async ({ page }) => {
    const res = await page.goto('http://localhost:5175/manifest.json');
    expect(res?.status()).toBe(200);

    const manifest = await res?.json();
    expect(manifest.name).toContain('IQ Kids Market');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBeDefined();
    expect(manifest.icons.length).toBeGreaterThan(0);
  });
});
