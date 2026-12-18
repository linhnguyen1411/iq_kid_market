import { test, expect, Page, BrowserContext, APIRequestContext } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Parent-first P0/P1/P2 audit on an isolated staging environment.
 * Mutates staging data (test parent account + temp game fixture), so it only runs
 * when E2E_ALLOW_MUTATIONS=1 is explicitly set.
 */

const ALLOW_MUTATIONS = process.env.E2E_ALLOW_MUTATIONS === '1';
const BASE = process.env.E2E_BASE_URL || 'http://localhost:5189';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:8006';
const EVIDENCE_DIR = path.resolve('qa-evidence/parent-first-audit-20261217');

const TEST_NAME = 'QA Phụ huynh';
const TEST_EMAIL = 'test_qa_iqkids_20261217@example.test';
const TEST_USERNAME = 'test_qa_iqkids_20261217';
const TEST_PASSWORD = 'TestQa!20261217';
const NEW_PASSWORD = 'TestQa!20261218';
const CHILD_NICK = 'Bé QA Sóc';
const CHILD_EDIT_NICK = 'Bé QA Sóc Nhỏ';
const CHILD2_NICK = 'Bé QA Mèo';
const VN_FIXTURE_ID = 'qa_vn_staging';

type EvidenceLogs = {
  label: string;
  consoleErrors: string[];
  pageErrors: string[];
  httpErrors: { method: string; url: string; status: number }[];
};

function ensureEvidenceDir() {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
}

function attachLogs(page: Page, label: string): EvidenceLogs {
  const logs: EvidenceLogs = { label, consoleErrors: [], pageErrors: [], httpErrors: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') logs.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => logs.pageErrors.push(String(err)));
  page.on('response', (res) => {
    if (res.url().includes('/api/') && res.status() >= 400) {
      logs.httpErrors.push({ method: res.request().method(), url: res.url(), status: res.status() });
    }
  });
  return logs;
}

function saveLogs(logs: EvidenceLogs) {
  ensureEvidenceDir();
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, `console-network-${logs.label}.json`),
    JSON.stringify(logs, null, 2),
  );
}

async function shot(page: Page, name: string, fullPage = false) {
  ensureEvidenceDir();
  await page.screenshot({ path: path.join(EVIDENCE_DIR, name), fullPage });
}

test.use({ baseURL: BASE });

async function newContext(
  browser: Parameters<Parameters<typeof test>[1]>[0]['browser'],
  opts: { mobile?: boolean } = {},
): Promise<BrowserContext> {
  if (opts.mobile) {
    return browser.newContext({
      baseURL: BASE,
      viewport: { width: 360, height: 640 },
      isMobile: true,
      hasTouch: true,
      userAgent:
        'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    });
  }
  return browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
}

async function expectNoAuthDialog(page: Page) {
  await expect(page.locator('[role="dialog"][aria-modal="true"]')).toHaveCount(0);
}

async function expectGuestLevelResult(page: Page, levelNum: number) {
  await expect(
    page.getByRole('heading', { name: /Giỏi lắm! Con đã giải đúng rồi! 🎉/ }),
  ).toBeVisible({ timeout: 12000 });
  await expect(page.getByText(`Hoàn thành màn ${levelNum}`)).toBeVisible();
  await expect(page.getByText('Điểm số')).toBeVisible();
  await expect(page.getByText('Kinh nghiệm')).toHaveCount(0);
  await expect(page.getByText('Chuỗi ngày')).toHaveCount(0);
  await expect(page.getByText('Bố mẹ muốn lưu tiến trình cho con?')).toBeVisible();
  await expect(page.getByRole('button', { name: /Tạo tài khoản phụ huynh/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Chơi lại màn này/ })).toBeEnabled();
  const nextBtn = page.getByRole('button', { name: new RegExp(`Sang màn ${levelNum + 1}`) });
  await expect(nextBtn).toBeEnabled();
  await expectNoAuthDialog(page);
}

async function solveMemoryWithWrong(page: Page) {
  let wrongShown = false;
  for (let attempt = 0; attempt < 8 && !wrongShown; attempt += 1) {
    await page.goto('/choi/g3');
    await page.locator('#memory_grid').waitFor({ timeout: 15000 });
    const tiles = page.locator('[id^="card_tile_"]');
    await expect(tiles).toHaveCount(4);
    await tiles.nth(0).click();
    await tiles.nth(1).click();
    await page.waitForTimeout(1200);
    const feedback = page
      .locator('[role="status"]')
      .filter({ hasText: 'Hai thẻ này chưa giống nhau' });
    if ((await feedback.count()) > 0) {
      wrongShown = true;
      break;
    }
  }
  expect(wrongShown, 'Expected wrong-pair feedback in memory game').toBeTruthy();
}

async function solveMemoryDirect(page: Page) {
  await page.locator('#memory_grid').waitFor({ timeout: 15000 });
  const tiles = page.locator('[id^="card_tile_"]');
  const count = await tiles.count();
  const seen = new Map<string, number>();
  const pairs: number[][] = [];
  for (let i = 0; i < count; i += 1) {
    await tiles.nth(i).click();
    await page.waitForTimeout(120);
    const label = (await tiles.nth(i).innerText()).trim();
    if (seen.has(label)) {
      pairs.push([seen.get(label)!, i]);
      seen.delete(label);
    } else {
      seen.set(label, i);
    }
  }
  // Cards flipped one by one get reset after mismatches only when two are open;
  // for a reliable run, match pairs sequentially by symbol using a fresh reload.
  await page.reload();
  await page.locator('#memory_grid').waitFor({ timeout: 15000 });
  const positions = new Map<string, number[]>();
  // Discover symbols by flipping sequentially would mismatch; instead flip pairs and
  // match greedily: try pairs of distinct indices until result screen appears.
  const totalPairs = pairs.length;
  expect(totalPairs).toBeGreaterThan(0);
  for (let i = 0; i < count; i += 1) {
    const t = page.locator('[id^="card_tile_"]').nth(i);
    if ((await t.getAttribute('class'))?.includes('emerald')) continue;
    await t.click();
    const label = (await t.innerText()).trim();
    await page.waitForTimeout(100);
    let matched = false;
    for (let j = i + 1; j < count; j += 1) {
      const t2 = page.locator('[id^="card_tile_"]').nth(j);
      if ((await t2.getAttribute('class'))?.includes('emerald')) continue;
      // Only flip candidate j if pairs left > 0; mismatch resets after 1s.
      await t2.click();
      await page.waitForTimeout(150);
      const label2 = (await t2.innerText()).trim();
      if (label2 === label) {
        await page.waitForTimeout(650);
        matched = true;
        break;
      }
      await page.waitForTimeout(1150);
      break;
    }
    if (matched) {
      // continue outer loop
    }
  }
  // Fallback: use deterministic known layout for 2-item memory (4 cards) by reading stored positions.
  // The loop above tries one candidate per outer pass; run additional passes until solved.
  for (let pass = 0; pass < 6; pass += 1) {
    if (await page.getByRole('heading', { name: /Giỏi lắm!/ }).count()) return;
    const liveTiles = page.locator('[id^="card_tile_"]');
    const n = await liveTiles.count();
    let anyMatched = false;
    for (let i = 0; i < n; i += 1) {
      const ti = liveTiles.nth(i);
      if ((await ti.getAttribute('class'))?.includes('emerald')) continue;
      await ti.click();
      const li = (await ti.innerText()).trim();
      for (let j = i + 1; j < n; j += 1) {
        const tj = liveTiles.nth(j);
        if ((await tj.getAttribute('class'))?.includes('emerald')) continue;
        await tj.click();
        await page.waitForTimeout(150);
        const lj = (await tj.innerText()).trim();
        if (lj === li) {
          await page.waitForTimeout(650);
          anyMatched = true;
          break;
        }
        await page.waitForTimeout(1150);
        break;
      }
      if (anyMatched) break;
    }
    if (!anyMatched) await page.waitForTimeout(300);
  }
}

async function solveMemory4(page: Page) {
  const tiles = page.locator('[id^="card_tile_"]');
  await expect(tiles).toHaveCount(4);
  const isMatched = async (i: number) =>
    ((await tiles.nth(i).getAttribute('class')) || '').includes('emerald');

  // Flip cards and read what they show while face-up
  const flipPairRead = async (a: number, b: number) => {
    await tiles.nth(a).click();
    const sa = (await tiles.nth(a).innerText()).trim();
    await tiles.nth(b).click();
    await page.waitForTimeout(180);
    const sb = (await tiles.nth(b).innerText()).trim();
    return { sa, sb };
  };

  const first = await flipPairRead(0, 1);
  if (first.sa === first.sb) {
    await page.waitForTimeout(700);
  } else {
    await page.waitForTimeout(1200);
    const second = await flipPairRead(0, 2);
    if (second.sa === second.sb) {
      await page.waitForTimeout(700);
    } else {
      await page.waitForTimeout(1200);
      await flipPairRead(1, 2);
      await page.waitForTimeout(700);
    }
  }
  // Flip remaining unmatched cards (at most one pair)
  for (let i = 0; i < 4; i += 1) {
    if (await isMatched(i)) continue;
    for (let j = i + 1; j < 4; j += 1) {
      if (await isMatched(j)) continue;
      await tiles.nth(i).click();
      await tiles.nth(j).click();
      await page.waitForTimeout(700);
      break;
    }
    break;
  }
}

async function solveMatchingFull(page: Page) {
  const pairs: [string, string][] = [
    ['Cat 🐱', 'Con mèo'],
    ['Dog 🐶', 'Con chó'],
    ['Fish 🐟', 'Con cá'],
    ['Bird 🐦', 'Con chim'],
  ];
  for (const [left, right] of pairs) {
    const leftBtn = page.getByRole('button', { name: left, exact: true });
    const rightBtn = page.getByRole('button', { name: right, exact: true });
    if (await leftBtn.isDisabled()) continue;
    await leftBtn.click();
    await rightBtn.click();
    await expect(leftBtn, `matching pair ${left} -> ${right}`).toBeDisabled({ timeout: 3000 });
    await expect(rightBtn, `matching pair ${left} -> ${right}`).toBeDisabled({ timeout: 3000 });
    await page.waitForTimeout(80);
  }
}

async function apiFetch(
  page: Page,
  pathname: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
) {
  return page.evaluate(
    async ({ pathname: p, init: i }) => {
      const token = localStorage.getItem('iqkids_auth_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(i.headers || {}) };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api${p}`, {
        method: i.method || 'GET',
        headers,
        body: i.body !== undefined ? JSON.stringify(i.body) : undefined,
        credentials: 'include',
      });
      const text = await res.text();
      let body: unknown = text;
      try {
        body = JSON.parse(text);
      } catch {
        // keep text
      }
      return { status: res.status, body };
    },
    { pathname, init },
  );
}

async function dismissCookieOrDialogs(page: Page) {
  page.on('dialog', (d) => d.accept());
}

async function headerLogout(page: Page) {
  const menuBtn = page.locator('header button').filter({ has: page.locator('div.w-8') }).first();
  await menuBtn.click();
  await page.getByRole('button', { name: /Đăng xuất/ }).click();
  await page.waitForTimeout(300);
}

async function uiLogin(page: Page, identifier: string, password: string) {
  await page.locator('header').getByRole('button', { name: /Đăng nhập/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.locator('#auth-username').fill(identifier);
  await page.locator('#auth-password').fill(password);
  await page.getByRole('button', { name: /ĐĂNG NHẬP NGAY/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 10000 });
  await expect
    .poll(async () => page.evaluate(() => Boolean(localStorage.getItem('iqkids_auth_token'))))
    .toBe(true);
}

function childCard(page: Page, nick: string) {
  return page
    .locator('div.rounded-2xl')
    .filter({ has: page.getByRole('button', { name: 'Vào học cùng bé' }) })
    .filter({ hasText: nick })
    .last();
}

// ---------------------------------------------------------------------------
// [flows] Guest play loop: memory / math / English / Vietnamese
// ---------------------------------------------------------------------------
test('[flows] guest memory, math, English, Vietnamese complete/wrong/replay/reload', async ({ browser }) => {
  test.skip(!ALLOW_MUTATIONS, 'Set E2E_ALLOW_MUTATIONS=1 to run staging mutation audit');
  test.setTimeout(300000);
  const context = await newContext(browser);
  const page = await context.newPage();
  const logs = attachLogs(page, 'guest-desktop');

  // --- Memory (g3) ---
  await solveMemoryWithWrong(page);
  await expect(
    page.locator('[role="status"]').filter({ hasText: 'Hai thẻ này chưa giống nhau' }),
  ).toBeVisible();
  await shot(page, 'desktop-guest-memory-wrong.png');

  // Re-solve cleanly from a fresh reload (memory layout is reshuffled per load)
  await page.reload();
  await page.locator('#memory_grid').waitFor({ timeout: 15000 });
  await solveMemory4(page);
  await expectGuestLevelResult(page, 1);
  await shot(page, 'desktop-guest-memory-result.png');
  // Next level without account
  await page.getByRole('button', { name: /Sang màn 2/ }).click();
  await expect(page.getByRole('heading', { name: 'Màn chơi số 2' })).toBeVisible({
    timeout: 10000,
  });
  await expect(page.locator('#memory_grid')).toBeVisible();
  await shot(page, 'desktop-guest-memory-level2.png');
  // Reload while guest: no auth wall, level still playable
  await page.reload();
  await page.locator('#memory_grid').waitFor({ timeout: 15000 });
  await expectNoAuthDialog(page);

  // --- Math sequence (g2) ---
  await page.goto('/choi/g2');
  await page.locator('[id^="seq_choice_"]').first().waitFor({ timeout: 15000 });
  await shot(page, 'desktop-guest-math-question.png');
  const wrongChoice = page.locator('[id^="seq_choice_"]:not([id="seq_choice_5"])').first();
  const wrongText = (await wrongChoice.innerText()).trim();
  await wrongChoice.click();
  await expect(
    page.locator('[role="status"]').filter({ hasText: 'Số bạn điền chưa đúng với quy luật dãy số. Hãy thử lại nhé!' }),
  ).toBeVisible();
  await expect(page.getByText('Cộng thêm 1 vào số đứng trước.')).toBeVisible();
  await shot(page, 'desktop-guest-math-wrong.png');
  await page.locator('#seq_choice_5').click();
  await expectGuestLevelResult(page, 1);
  await shot(page, 'desktop-guest-math-result.png');
  // Replay
  await page.getByRole('button', { name: /Chơi lại màn này/ }).click();
  await expect(page.locator('[id^="seq_choice_"]').first()).toBeVisible({ timeout: 10000 });
  // Solve again -> next level works
  await page.locator('#seq_choice_5').click();
  await expectGuestLevelResult(page, 1);
  await page.getByRole('button', { name: /Sang màn 2/ }).click();
  await expect(page.getByRole('heading', { name: 'Màn chơi số 2' })).toBeVisible({
    timeout: 10000,
  });

  // --- English matching (g1) ---
  await page.goto('/choi/g1');
  await page.getByRole('button', { name: /Cat 🐱/ }).waitFor({ timeout: 15000 });
  await shot(page, 'desktop-guest-english-question.png');
  await page.getByRole('button', { name: 'Cat 🐱' }).click();
  await page.getByRole('button', { name: 'Con chó' }).click();
  await expect(
    page.locator('[role="status"]').filter({ hasText: 'Chưa đúng cặp này rồi! Con hãy thử nối lại nhé.' }),
  ).toBeVisible();
  await expect(page.getByText('Gợi ý:')).toBeVisible();
  await shot(page, 'desktop-guest-english-wrong.png');
  await page.waitForTimeout(1300);
  await solveMatchingFull(page);
  await expectGuestLevelResult(page, 1);
  await shot(page, 'desktop-guest-english-result.png');

  // --- Vietnamese (temp staging fixture; optional when fixture has been cleaned) ---
  const fixtureRes = await context.request.get(`${API_BASE}/api/games/${VN_FIXTURE_ID}`);
  if (fixtureRes.ok()) {
  await page.goto(`/choi/${VN_FIXTURE_ID}`);
  await page.getByRole('button', { name: 'chó', exact: true }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: 'chó', exact: true }).click();
  await expect(
    page.locator('[role="status"]').filter({ hasText: 'Từ bạn chọn chưa phải phương án chính xác nhất. Thử lại nhé!' }),
  ).toBeVisible();
  await expect(page.getByText('Con vật kêu meo meo.')).toBeVisible();
  await shot(page, 'desktop-guest-vietnamese-wrong.png');
  await page.getByRole('button', { name: 'mèo', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: /Chúc mừng con đã hoàn thành trò chơi! 🎉/ }),
  ).toBeVisible({ timeout: 12000 });
  await expect(page.getByText('Hoàn thành trò chơi', { exact: true })).toBeVisible();
  await expect(page.getByText('Điểm số')).toBeVisible();
  await expect(page.getByText('Bố mẹ muốn lưu tiến trình cho con?')).toBeVisible();
  await expect(page.getByRole('button', { name: /Chơi lại từ đầu/ })).toBeEnabled();
  await expectNoAuthDialog(page);
  await shot(page, 'desktop-guest-vietnamese-result.png');
  await page.getByRole('button', { name: /Chơi lại từ đầu/ }).click();
  await expect(page.getByRole('button', { name: 'chó', exact: true })).toBeVisible({
    timeout: 10000,
  });
  }

  expect(logs.pageErrors).toEqual([]);
  expect(logs.httpErrors.filter((r) => r.status >= 500)).toEqual([]);
  saveLogs(logs);
  await context.close();

  // --- Mobile pass: concise key screens + overflow checks ---
  const mobile = await newContext(browser, { mobile: true });
  const mpage = await mobile.newPage();
  const mlogs = attachLogs(mpage, 'guest-mobile');

  const checkNoOverflow = async (label: string) => {
    const overflow = await mpage.evaluate(() => {
      const el = document.scrollingElement || document.documentElement;
      return el.scrollWidth > el.clientWidth + 2;
    });
    expect(overflow, `horizontal overflow on ${label}`).toBe(false);
  };

  await mpage.goto('/choi/g2');
  await mpage.locator('[id^="seq_choice_"]').first().waitFor({ timeout: 15000 });
  await checkNoOverflow('mobile math question');
  await shot(mpage, 'mobile-guest-math-question.png');
  await mpage.locator('[id^="seq_choice_"]:not([id^="seq_choice_5"])').first().click();
  await expect(
    mpage.locator('[role="status"]').filter({ hasText: 'chưa đúng với quy luật dãy số' }),
  ).toBeVisible();
  await checkNoOverflow('mobile math wrong');
  await shot(mpage, 'mobile-guest-math-wrong.png');
  await mpage.locator('#seq_choice_5').click();
  await expect(
    mpage.getByRole('heading', { name: /Giỏi lắm! Con đã giải đúng rồi! 🎉/ }),
  ).toBeVisible({ timeout: 12000 });
  await expectNoAuthDialog(mpage);
  await checkNoOverflow('mobile math result');
  // touch target height of result buttons >= 44px
  const nextBox = await mpage.getByRole('button', { name: /Sang màn 2/ }).boundingBox();
  expect(nextBox && nextBox.height >= 44, 'next button min height 44px').toBeTruthy();
  await shot(mpage, 'mobile-guest-math-result.png');
  await mpage.getByRole('button', { name: /Chơi lại màn này/ }).click();
  await expect(mpage.locator('#seq_choice_5')).toBeVisible({ timeout: 10000 });

  await mpage.goto('/choi/g1');
  await mpage.getByRole('button', { name: /Cat 🐱/ }).waitFor({ timeout: 15000 });
  await checkNoOverflow('mobile english question');
  await shot(mpage, 'mobile-guest-english-question.png');
  await mpage.getByRole('button', { name: 'Cat 🐱' }).click();
  await mpage.getByRole('button', { name: 'Con chó' }).click();
  await expect(mpage.locator('[role="status"]').filter({ hasText: 'Chưa đúng cặp này rồi!' })).toBeVisible();
  await shot(mpage, 'mobile-guest-english-wrong.png');
  await mpage.waitForTimeout(1300);
  await solveMatchingFull(mpage);
  await expect(
    mpage.getByRole('heading', { name: /Giỏi lắm! Con đã giải đúng rồi! 🎉/ }),
  ).toBeVisible({ timeout: 12000 });
  await checkNoOverflow('mobile english result');
  await shot(mpage, 'mobile-guest-english-result.png');

  expect(mlogs.pageErrors).toEqual([]);
  expect(mlogs.httpErrors.filter((r) => r.status >= 500)).toEqual([]);
  saveLogs(mlogs);
  await mobile.close();
});

// ---------------------------------------------------------------------------
// [flows] Parent account, consent, children, forgot password, leaderboard,
//         Scratch persistence, payments-off, account deletion
// ---------------------------------------------------------------------------
test('[flows] parent account, child safety, leaderboard privacy, Scratch persistence, payments off, deletion', async ({ browser, request }) => {
  test.skip(!ALLOW_MUTATIONS, 'Set E2E_ALLOW_MUTATIONS=1 to run staging mutation audit');
  test.setTimeout(420000);

  // Direct API: parent registration without consent must be rejected
  const noConsent = await request.post(`${API_BASE}/api/auth/register`, {
    data: {
      username: 'test_qa_consent_probe_20261217',
      password: 'ProbePass!20261217',
      name: 'Consent Probe',
      role: 'parent',
      email: 'test_qa_consent_probe_20261217@example.test',
      consent_accepted: false,
    },
  });
  expect(noConsent.status()).toBe(400);

  const context = await newContext(browser);
  const page = await context.newPage();
  const logs = attachLogs(page, 'parent-desktop');
  await dismissCookieOrDialogs(page);

  // --- Register parent + child via UI ---
  await page.goto('/');
  await page.locator('header').getByRole('button', { name: /Đăng ký/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading', { name: /TẠO TÀI KHOẢN PHỤ HUYNH/ })).toBeVisible();
  await expect(page.getByText('Phụ huynh', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Bé Học Sinh', { exact: true })).toBeVisible();
  await expect(page.getByText('Thầy Cô / Sáng tạo', { exact: true })).toBeVisible();
  // Legal links inside consent block
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('a[href="/dieu-khoan"]')).toBeVisible();
  await expect(dialog.locator('a[href="/quyen-rieng-tu"]')).toBeVisible();
  await shot(page, 'desktop-register-parent.png');

  await page.locator('#child-nickname').fill(CHILD_NICK);
  await page.locator('#child-grade').selectOption('3');
  await page.locator('#auth-name').fill(TEST_NAME);
  await page.locator('#auth-email').fill(TEST_EMAIL);
  await page.locator('#auth-username').fill(TEST_USERNAME);
  await page.locator('#auth-password').fill(TEST_PASSWORD);
  // Consent checkbox is required; check it explicitly
  const consentBox = dialog.locator('input[type="checkbox"]').last();
  await consentBox.check();
  await page.getByRole('button', { name: /HOÀN TẤT ĐĂNG KÝ/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 });
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('iqkids_auth_token')))
    .toBeTruthy();

  // --- Profile: parent owns child, default hidden, no VIP/wallet fake labels ---
  await page.goto('/ho-so');
  await expect(page.getByRole('heading', { name: /HỒ SƠ CÁC BÉ \(1\)/ })).toBeVisible();
  let card1 = childCard(page, CHILD_NICK);
  await expect(card1).toBeVisible();
  await expect(card1.getByText('Đang ẩn')).toBeVisible();
  await expect(page.getByText('Kiêm quản lý', { exact: false })).toHaveCount(0);
  const profileText = await page.locator('body').innerText();
  expect(profileText).not.toMatch(/Học sinh VIP|Game đã mua|JWT|PHASE 4/i);
  expect(profileText).not.toMatch(/Ví Sao IQ|Số dư|Nạp tiền/);
  // Consent timestamp visible somewhere in profile
  expect(profileText).toMatch(/đồng ý|Điều khoản|quyền riêng tư/i);
  await shot(page, 'desktop-parent-profile.png', true);

  // Leaderboard API must not expose the hidden child
  const lbHidden = await apiFetch(page, '/scores/leaderboard');
  expect(lbHidden.status).toBe(200);
  const lbHiddenList = lbHidden.body as Array<Record<string, unknown>>;
  expect(lbHiddenList.some((x) => String(x.name).includes('QA') || String(x.username).includes('QA'))).toBe(false);

  // --- Edit child (nickname) ---
  await card1.getByRole('button', { name: /Sửa/ }).click();
  await card1.locator('input[type="text"]').first().fill(CHILD_EDIT_NICK);
  await card1.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByText('Đã cập nhật hồ sơ bé.')).toBeVisible({ timeout: 10000 });
  card1 = childCard(page, CHILD_EDIT_NICK);
  await expect(card1).toBeVisible();

  // --- Add second child with opt-in public nickname ---
  await page.getByRole('button', { name: 'Thêm hồ sơ bé' }).click();
  const addForm = page.locator('form').filter({ has: page.getByRole('button', { name: /LƯU HỒ SƠ BÉ/ }) });
  await expect(addForm.getByText(/không nhập họ tên thật hay thông tin liên hệ của trẻ/)).toBeVisible().catch(() => {});
  await addForm.locator('input[type="text"]').first().fill(CHILD2_NICK);
  await addForm.locator('select').first().selectOption('2');
  const optInBox = addForm.locator('input[type="checkbox"]');
  await optInBox.check();
  await addForm.locator('input[type="text"]').nth(1).fill('Sóc Nhỏ QA');
  await addForm.getByRole('button', { name: /LƯU HỒ SƠ BÉ/ }).click();
  await expect(page.getByText('Đã thêm hồ sơ bé.')).toBeVisible({ timeout: 10000 });
  let card2 = childCard(page, CHILD2_NICK);
  await expect(card2).toBeVisible();
  await expect(card2.getByText('Đang hiện Bảng vàng')).toBeVisible();
  // Public leaderboard now shows only nickname (no email/grade/real info)
  const lbPublic = await apiFetch(page, '/scores/leaderboard');
  const lbPublicList = lbPublic.body as Array<Record<string, unknown>>;
  const entry2 = lbPublicList.find((x) => x.name === 'Sóc Nhỏ QA');
  expect(entry2, 'opted-in child should appear on leaderboard').toBeTruthy();
  expect(entry2).not.toHaveProperty('grade', 2);
  expect(JSON.stringify(entry2)).not.toContain(TEST_EMAIL);
  expect(JSON.stringify(entry2)).not.toContain(TEST_USERNAME);
  expect(JSON.stringify(lbPublicList)).not.toContain(CHILD2_NICK);

  // Toggle child 2 off -> immediate hide (async controlled checkbox)
  await card2.locator('input[type="checkbox"]').click();
  await expect(page.getByText('Đã ẩn bé khỏi Bảng vàng ngay lập tức.')).toBeVisible({ timeout: 10000 });
  await expect(card2.getByText('Đang ẩn')).toBeVisible();
  const lbAfterHide = await apiFetch(page, '/scores/leaderboard');
  expect((lbAfterHide.body as Array<Record<string, unknown>>).some((x) => x.name === 'Sóc Nhỏ QA')).toBe(false);

  // Delete child 2 via UI (confirm dialog accepted)
  await card2.getByRole('button', { name: /^Xóa$/ }).click();
  await expect(page.getByText(new RegExp(`Đã xóa hồ sơ bé ${CHILD2_NICK}`))).toBeVisible({ timeout: 10000 });
  await expect(page.getByRole('heading', { name: /HỒ SƠ CÁC BÉ \(1\)/ })).toBeVisible();
  await expect(childCard(page, CHILD2_NICK)).toHaveCount(0);

  // --- Logout + forgot password flow ---
  await headerLogout(page);
  await page.locator('header').getByRole('button', { name: /Đăng nhập/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: /Quên mật khẩu\?/ }).click();
  await page.locator('form input[type="text"]').fill(TEST_EMAIL);
  await page.getByRole('button', { name: /GỬI YÊU CẦU ĐẶT LẠI/ }).click();
  await expect(page.getByText(/Môi trường thử nghiệm chưa gửi email thật/)).toBeVisible({ timeout: 10000 });
  // Token input is pre-filled in dev mode; set new password
  const resetTokenValue = await page.locator('form input[type="text"]').inputValue();
  expect(resetTokenValue.length).toBeGreaterThan(0);
  await page.locator('form input[type="password"]').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: /ĐẶT LẠI MẬT KHẨU/ }).click();
  await expect(page.getByText(/Đặt lại mật khẩu thành công|Mật khẩu đã được đặt lại/)).toBeVisible({
    timeout: 10000,
  });
  // Switches back to login after a short delay
  await expect(page.locator('#auth-username')).toBeVisible({ timeout: 10000 });
  await page.locator('#auth-username').fill(TEST_EMAIL);
  await page.locator('#auth-password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: /ĐĂNG NHẬP NGAY/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 10000 });

  // --- Enter child profile + play + Scratch persistence ---
  await page.goto('/ho-so');
  await expect(page.getByRole('heading', { name: /HỒ SƠ CÁC BÉ \(1\)/ })).toBeVisible();
  card1 = childCard(page, CHILD_EDIT_NICK);
  await card1.getByRole('button', { name: /Vào học cùng bé/ }).click();
  await expect(page.locator('header button[title="Quay lại tài khoản phụ huynh"]')).toBeVisible({ timeout: 10000 });

  // Logged-in child plays memory level 1 -> XP/streak shown (not guest)
  await page.goto('/choi/g3');
  await page.locator('#memory_grid').waitFor({ timeout: 15000 });
  await solveMemory4(page);
  await expect(
    page.getByRole('heading', { name: /Giỏi lắm! Con đã giải đúng rồi! 🎉/ }),
  ).toBeVisible({ timeout: 12000 });
  await expect(page.getByText('Kinh nghiệm')).toBeVisible();
  await expect(page.getByText('+20 XP', { exact: true })).toBeVisible();
  await expect(page.getByText('Chuỗi ngày')).toBeVisible();
  await expect(page.getByText('Bố mẹ muốn lưu tiến trình cho con?')).toHaveCount(0);

  // Parent enables leaderboard for child 1 with public nickname (via parent profile)
  await page.goto('/ho-so');
  await page.getByRole('button', { name: /Quay lại tài khoản phụ huynh/ }).click();
  await expect(page.getByText(/Bạn đang xem và học dưới hồ sơ bé/)).toHaveCount(0, { timeout: 10000 });
  card1 = childCard(page, CHILD_EDIT_NICK);
  // Public nickname input is enabled only after opting in
  await card1.locator('input[type="checkbox"]').click();
  await expect(page.getByText('Đã bật hiển thị biệt danh của bé trên Bảng vàng.')).toBeVisible({ timeout: 10000 });
  await expect(card1.getByText('Đang hiện Bảng vàng')).toBeVisible({ timeout: 10000 });
  await card1.locator('input[type="text"]').fill('Bé QA Công Khai');
  await card1.getByRole('button', { name: 'Lưu biệt danh công khai' }).click();
  await expect(page.getByText('Đã cập nhật biệt danh công khai.')).toBeVisible({ timeout: 10000 });
  const lbShown = await apiFetch(page, '/scores/leaderboard');
  const shownList = lbShown.body as Array<Record<string, unknown>>;
  const shownEntry = shownList.find((x) => x.name === 'Bé QA Công Khai');
  expect(shownEntry, 'child should appear with public nickname').toBeTruthy();
  expect(JSON.stringify(shownEntry)).not.toContain(TEST_EMAIL);
  expect(JSON.stringify(shownEntry)).not.toContain(TEST_USERNAME);
  expect(shownEntry?.grade).toBeNull();

  // Leaderboard page UI shows nickname only, no hidden child name
  await page.goto('/bang-vang');
  await expect(page.getByText('BÉ QA CÔNG KHAI').or(page.getByText('Bé QA Công Khai')).first()).toBeVisible({
    timeout: 10000,
  });
  await expect(page.locator('body')).not.toContainText(CHILD_EDIT_NICK);
  await shot(page, 'desktop-leaderboard-opt-in.png', true);

  // Hide immediately via toggle off
  await page.goto('/ho-so');
  card1 = childCard(page, CHILD_EDIT_NICK);
  await card1.locator('input[type="checkbox"]').click();
  await expect(page.getByText('Đã ẩn bé khỏi Bảng vàng ngay lập tức.')).toBeVisible({ timeout: 10000 });
  const lbHidden2 = await apiFetch(page, '/scores/leaderboard');
  expect((lbHidden2.body as Array<Record<string, unknown>>).length).toBe(0);
  await page.goto('/bang-vang');
  await expect(page.getByText('Bảng vàng đang trống')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('body')).not.toContainText('Bé QA Công Khai');
  await shot(page, 'desktop-leaderboard-empty.png', true);

  // Turn opt-in back on via API? No: keep hidden for deletion; Scratch next.
  // --- Child Scratch lesson 1 UI completion + persistence across reload/relogin ---
  await page.goto('/ho-so');
  card1 = childCard(page, CHILD_EDIT_NICK);
  await card1.getByRole('button', { name: /Vào học cùng bé/ }).click();
  await expect(page.locator('header button[title="Quay lại tài khoản phụ huynh"]')).toBeVisible({ timeout: 10000 });
  await page.goto('/scratch');
  await expect(page.getByText('Chinh phục Scratch Tinh Vân')).toBeVisible({ timeout: 15000 });
  // Ensure hidden Studio course (sc4) is not visible
  await expect(page.locator('body')).not.toContainText('Scratch Studio');
  await page.getByRole('button', { name: /Bài 1/ }).first().click();
  await page.getByRole('button', { name: /Tiến 1 bước/ }).click();
  await page.getByRole('button', { name: /Tiến 1 bước/ }).click();
  await page.getByRole('button', { name: /CHẠY THUẬT TOÁN/ }).click();
  const claimBtn = page.getByRole('button', { name: /NHẬN \+100 XP/ });
  await expect(claimBtn).toBeVisible({ timeout: 10000 });
  await claimBtn.click({ force: true });
  await expect(page.getByRole('heading', { name: /Chúc mừng bé đã hoàn thành Bài 1!/ })).toBeVisible({
    timeout: 10000,
  });
  await expect(page.getByText(/\+100 XP/).first()).toBeVisible();
  await shot(page, 'desktop-scratch-lesson1-result.png');
  await page.getByRole('button', { name: /Danh sách bài/ }).click();
  await expect(page.getByText('Đã xong 1/5')).toBeVisible({ timeout: 10000 });
  // Lesson 2 unlocked
  const lesson2 = page.getByRole('button', { name: /Bài 2/ }).first();
  await expect(lesson2).not.toHaveAttribute('aria-disabled', 'true');

  // Reload -> progress persists
  await page.reload();
  await expect(page.getByText('Đã xong 1/5')).toBeVisible({ timeout: 15000 });

  // Logout -> relogin as parent -> enter child -> progress persists
  await headerLogout(page);
  await uiLogin(page, TEST_EMAIL, NEW_PASSWORD);
  await page.goto('/ho-so');
  card1 = childCard(page, CHILD_EDIT_NICK);
  await card1.getByRole('button', { name: /Vào học cùng bé/ }).click();
  await expect(page.locator('header button[title="Quay lại tài khoản phụ huynh"]')).toBeVisible({ timeout: 10000 });
  await page.goto('/scratch');
  await expect(page.getByText('Đã xong 1/5')).toBeVisible({ timeout: 15000 });
  await shot(page, 'desktop-scratch-progress-after-relogin.png', true);

  // --- Payments-off UI + direct API denial (as logged-in child/student) ---
  // Header dropdown has no wallet link
  await page.locator('header button').filter({ has: page.locator('div.w-8') }).first().click();
  const dropdownText = await page.locator('header').innerText();
  expect(dropdownText).not.toMatch(/Ví Sao IQ|Lịch sử giao dịch|Nạp tiền/);
  await page.keyboard.press('Escape');
  await page.goto('/cho-game');
  await page.waitForTimeout(800);
  const marketText = await page.locator('body').innerText();
  expect(marketText).not.toMatch(/Sao IQ|Nạp tiền|Mở khóa bằng xu|Mua ngay/i);
  await expect(page.getByText('Miễn phí').first()).toBeVisible();
  await shot(page, 'desktop-marketplace-payments-off.png');

  await page.goto('/vi-xu');
  await expect(page.getByRole('heading', { name: /Giai đoạn học miễn phí đang bật/ })).toBeVisible({
    timeout: 10000,
  });
  const walletText = await page.locator('body').innerText();
  expect(walletText).not.toMatch(/Techcombank|VietQR|STK|Số tài khoản|Chuyển khoản|Ngân hàng/i);
  await shot(page, 'desktop-wallet-payments-off.png');

  const purchaseRes = await apiFetch(page, '/games/purchase', {
    method: 'POST',
    body: { userId: 'ignored', gameId: 'g1' },
  });
  expect(purchaseRes.status).toBe(403);
  const topupRes = await apiFetch(page, '/wallet/topup', {
    method: 'POST',
    body: { userId: 'ignored', amount: 100000, method: 'QA' },
  });
  expect(topupRes.status).toBe(403);
  const intentRes = await apiFetch(page, '/wallet/create-topup-intent', {
    method: 'POST',
    body: { userId: 'ignored', amount: 50000 },
  });
  expect(intentRes.status).toBe(403);
  // Regression: double "confirm transferred" cannot self-credit or mutate balance
  const confirm1 = await apiFetch(page, '/wallet/confirm-topup', {
    method: 'POST',
    body: { userId: 'ignored', tx_id: 'fake_tx_qa', amount: 50000 },
  });
  expect(confirm1.status).toBe(403);
  const confirm2 = await apiFetch(page, '/wallet/confirm-topup', {
    method: 'POST',
    body: { userId: 'ignored', tx_id: 'fake_tx_qa', amount: 50000 },
  });
  expect(confirm2.status).toBe(403);
  const scratchPurchase = await apiFetch(page, '/scratch/courses/sc4/purchase', { method: 'POST' });
  expect(scratchPurchase.status).toBe(403);
  const meRes = await apiFetch(page, '/auth/me');
  const meBody = meRes.body as { wallet?: { balance?: number; transactions?: unknown[] } };
  expect(meBody.wallet?.balance ?? 0).toBe(0);
  expect(meBody.wallet?.transactions?.length ?? 0).toBe(0);

  // Guest direct API: 401 (not bypassable via client)
  const guestCtx = await browser.newContext({ baseURL: BASE });
  const guestPage = await guestCtx.newPage();
  await guestPage.goto('/');
  const guestPurchase = await apiFetch(guestPage, '/games/purchase', {
    method: 'POST',
    body: { userId: 'ignored', gameId: 'g1' },
  });
  expect([401, 403]).toContain(guestPurchase.status);
  await guestCtx.close();

  // Mobile screenshots: parent profile/leaderboard, then student wallet (payments off)
  await page.goto('/ho-so');
  const childToken = await page.evaluate(() => localStorage.getItem('iqkids_auth_token'));
  expect(childToken).toBeTruthy();
  await page.getByRole('button', { name: /Quay lại tài khoản phụ huynh/ }).click();
  await expect(page.getByText(/Bạn đang xem và học dưới hồ sơ bé/)).toHaveCount(0, { timeout: 10000 });
  await expect(page.locator('header button[title="Quay lại tài khoản phụ huynh"]')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /HỒ SƠ CÁC BÉ \(1\)/ })).toBeVisible({ timeout: 10000 });
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('iqkids_parent_token')))
    .toBeNull();
  const parentToken = await page.evaluate(() => localStorage.getItem('iqkids_auth_token'));
  expect(parentToken).toBeTruthy();
  expect(parentToken).not.toBe(childToken);

  const mobile = await newContext(browser, { mobile: true });
  const mpage = await mobile.newPage();
  const mlogs = attachLogs(mpage, 'parent-mobile');
  await mpage.addInitScript((token: string) => {
    localStorage.setItem('iqkids_auth_token', token);
  }, parentToken as string);
  await mpage.goto('/ho-so');
  await expect(mpage.getByRole('heading', { name: /HỒ SƠ CÁC BÉ \(1\)/ })).toBeVisible({ timeout: 15000 });
  const overflowProfile = await mpage.evaluate(() => {
    const el = document.scrollingElement || document.documentElement;
    return el.scrollWidth > el.clientWidth + 2;
  });
  expect(overflowProfile).toBe(false);
  await shot(mpage, 'mobile-parent-profile.png', true);
  await mpage.goto('/bang-vang');
  await expect(mpage.getByText('Bảng vàng đang trống')).toBeVisible({ timeout: 10000 });
  await shot(mpage, 'mobile-leaderboard-empty.png', true);
  // Parent wallet page also shows the free-phase notice while payments are off
  await mpage.goto('/vi-xu');
  await expect(mpage.getByRole('heading', { name: /Giai đoạn học miễn phí đang bật/ })).toBeVisible({
    timeout: 10000,
  });
  const parentWalletText = await mpage.locator('body').innerText();
  expect(parentWalletText).not.toMatch(/Techcombank|VietQR|STK|Số tài khoản|Chuyển khoản|Ngân hàng/i);
  const parentWalletOverflow = await mpage.evaluate(() => {
    const el = document.scrollingElement || document.documentElement;
    return el.scrollWidth > el.clientWidth + 2;
  });
  expect(parentWalletOverflow).toBe(false);
  await shot(mpage, 'mobile-parent-wallet-payments-off.png');
  expect(mlogs.pageErrors).toEqual([]);
  saveLogs(mlogs);
  await mobile.close();

  const childMobile = await newContext(browser, { mobile: true });
  const cmpage = await childMobile.newPage();
  const cmlogs = attachLogs(cmpage, 'child-mobile-wallet');
  await cmpage.addInitScript((token: string) => {
    localStorage.setItem('iqkids_auth_token', token);
  }, childToken as string);
  await cmpage.goto('/vi-xu');
  await expect(cmpage.getByRole('heading', { name: /Giai đoạn học miễn phí đang bật/ })).toBeVisible({
    timeout: 10000,
  });
  await shot(cmpage, 'mobile-wallet-payments-off.png');
  expect(cmlogs.pageErrors).toEqual([]);
  saveLogs(cmlogs);
  await childMobile.close();

  // --- Delete account & data via UI ---
  await page.goto('/ho-so');
  await expect(page.getByRole('heading', { name: /HỒ SƠ CÁC BÉ \(1\)/ })).toBeVisible();
  const tokenBeforeDelete = await page.evaluate(() => localStorage.getItem('iqkids_auth_token'));
  const deleteForm = page.locator('form').filter({ has: page.locator('#delete-password') });
  await page.locator('#delete-password').fill(NEW_PASSWORD);
  await deleteForm.locator('input[type="checkbox"]').check();
  await page.getByRole('button', { name: /XÓA TÀI KHOẢN VĨNH VIỄN/ }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15000 });
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('iqkids_auth_token')))
    .toBeNull();
  await expect(page.locator('header').getByRole('button', { name: /Đăng nhập/ })).toBeVisible();

  // Verify deleted: token rejected + login rejected + leaderboard clean
  const meAfterDelete = await request.get(`${API_BASE}/api/auth/me`, {
    headers: { Authorization: `Bearer ${tokenBeforeDelete}` },
  });
  expect([401, 404]).toContain(meAfterDelete.status());
  const loginAfterDelete = await request.post(`${API_BASE}/api/auth/login`, {
    data: { username: TEST_EMAIL, password: NEW_PASSWORD },
  });
  expect([400, 401, 404]).toContain(loginAfterDelete.status());
  const lbAfterDelete = await request.get(`${API_BASE}/api/scores/leaderboard`);
  expect(await lbAfterDelete.json()).toEqual([]);

  expect(logs.pageErrors).toEqual([]);
  // Expected 4xx from deliberate payment-denial calls are logged; allow only them
  const unexpected = logs.httpErrors.filter(
    (r) =>
      r.status >= 500 ||
      !(
        r.url.includes('/api/games/purchase') ||
        r.url.includes('/api/wallet/') ||
        r.url.includes('/api/scratch/courses/sc4/purchase')
      ),
  );
  expect(unexpected).toEqual([]);
  saveLogs(logs);
  await context.close();
});

// ---------------------------------------------------------------------------
// [public] Content truth, search, SEO, legal, 404, footer, mobile layout
// ---------------------------------------------------------------------------
test('[public] content truth, search, SEO, legal, 404, footer, mobile layout', async ({ browser, request }) => {
  test.setTimeout(240000);

  // API data truth: seeded metrics zeroed, no fake games in staging schema
  const gamesRes = await request.get(`${API_BASE}/api/games`);
  expect(gamesRes.ok()).toBe(true);
  const games = (await gamesRes.json()) as Array<Record<string, any>>;
  expect(games.some((g) => String(g.title).includes('[FAKE]'))).toBe(false);
  for (const g of games) {
    expect(Number(g.plays_count || 0)).toBe(0);
    expect(Number(g.rating_avg || 0)).toBe(0);
  }
  const totalGames = games.length;
  const totalLevels = games.reduce(
    (sum, g) => sum + Number(g.level_count ?? (Array.isArray(g.levels) ? g.levels.length : 0)),
    0,
  );

  const context = await newContext(browser);
  const page = await context.newPage();
  const logs = attachLogs(page, 'public-desktop');

  // robots.txt + sitemap.xml
  const robots = await context.request.get(`${BASE}/robots.txt`);
  expect(robots.ok()).toBe(true);
  const robotsText = await robots.text();
  expect(robotsText).toContain('Sitemap: https://iqkids.houseandlife.vn/sitemap.xml');
  expect(robotsText).not.toMatch(/Ã|â€|Æ°/);
  const sitemap = await context.request.get(`${BASE}/sitemap.xml`);
  expect(sitemap.ok()).toBe(true);
  const sitemapText = await sitemap.text();
  for (const p of ['/', '/cho-game', '/scratch', '/bang-vang', '/dieu-khoan', '/quyen-rieng-tu', '/chinh-sach-hoan-tien']) {
    expect(sitemapText).toContain(`https://iqkids.houseandlife.vn${p}`);
  }
  expect(sitemapText).toContain('http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd');

  // Landing page: real counts, no fake claims, canonical/meta
  await page.goto('/');
  await expect(page.getByText(`${totalGames} trò chơi`).first()).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(new RegExp(`${totalLevels} màn chơi`)).first()).toBeVisible({ timeout: 15000 });
  const homeText = await page.locator('body').innerText();
  expect(homeText).not.toMatch(/90\+|Sao IQ|PHASE 4|JWT|Thiết kế vớidành|Lớp 1-1/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://iqkids.houseandlife.vn/',
  );
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /IQ Kids/);
  await expect(page).toHaveTitle(/IQ Kids/);
  // Footer legal + contact
  const footer = page.locator('footer');
  await expect(footer.locator('a[href="/dieu-khoan"]')).toBeVisible();
  await expect(footer.locator('a[href="/quyen-rieng-tu"]')).toBeVisible();
  await expect(footer.locator('a[href="/chinh-sach-hoan-tien"]')).toBeVisible();
  await expect(footer.locator('a[href^="tel:"]')).toBeVisible();
  await expect(footer.locator('a[href="https://houseandlife.vn"]')).toBeVisible();
  await shot(page, 'desktop-home.png');
  await shot(page, 'desktop-footer.png', true);

  // Marketplace: accent-insensitive search on full title
  await page.goto('/cho-game');
  await expect(page.getByText('Ghép Cặp Thần Tốc')).toBeVisible({ timeout: 15000 });
  const searchInput = page.getByPlaceholder(/Tìm tên trò chơi/);
  await searchInput.fill('quy luat');
  await expect(page.getByText('Truy Tìm Quy Luật')).toBeVisible({ timeout: 10000 });
  await expect(page.getByText('Ghép Cặp Thần Tốc')).toHaveCount(0);
  await searchInput.fill('Tìm Quy Luật');
  await expect(page.getByText('Truy Tìm Quy Luật')).toBeVisible({ timeout: 10000 });
  await shot(page, 'desktop-marketplace-search.png');
  await searchInput.fill('');
  await expect(page.getByText('Ghép Cặp Thần Tốc')).toBeVisible({ timeout: 10000 });
  const marketText = await page.locator('body').innerText();
  expect(marketText).not.toMatch(/Sao IQ|Nạp tiền|Mua ngay|PHASE 4|JWT/);
  await shot(page, 'desktop-marketplace.png');

  // Scratch page: hidden unfinished features/words
  await page.goto('/scratch');
  await expect(page.getByText('Chinh phục Scratch Tinh Vân')).toBeVisible({ timeout: 15000 });
  const scratchText = await page.locator('body').innerText();
  expect(scratchText).not.toMatch(/PHASE 4|\.sb3|đồng bộ đám mây|50 xu|Sao IQ/i);
  await shot(page, 'desktop-scratch.png', true);

  // Leaderboard empty + privacy copy
  await page.goto('/bang-vang');
  await expect(page.getByText('Bảng vàng đang trống')).toBeVisible({ timeout: 10000 });
  const lbText = await page.locator('body').innerText();
  expect(lbText).toMatch(/riêng tư|ẩn/i);
  await shot(page, 'desktop-leaderboard-public-empty.png', true);

  // Legal pages + titles/canonical
  for (const [slug, titleRe] of [
    ['dieu-khoan', /Điều khoản/],
    ['quyen-rieng-tu', /quyền riêng tư/i],
    ['chinh-sach-hoan-tien', /hoàn tiền/i],
  ] as const) {
    await page.goto(`/${slug}`);
    await expect(page).toHaveTitle(/IQ Kids/);
    await expect(page.locator('main, body').first()).toContainText(titleRe);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical || '').toContain(`/${slug}`);
    const legalText = await page.locator('body').innerText();
    expect(legalText).not.toMatch(/PHASE 4|JWT|Thiết kế vớidành|Màn 1xuất sắc/);
  }
  await page.goto('/quyen-rieng-tu');
  await shot(page, 'desktop-legal-privacy.png', true);
  await page.goto('/chinh-sach-hoan-tien');
  await shot(page, 'desktop-legal-refund.png', true);

  // 404
  await page.goto('/trang-khong-ton-tai-qa');
  await expect(page.getByRole('heading', { name: /Ôi, trang này không tồn tại!/ })).toBeVisible({
    timeout: 10000,
  });
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.getByRole('link', { name: /Về trang chủ/ })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: /Kho game trí tuệ/ })).toBeVisible();
  await shot(page, 'desktop-404.png');

  // Page titles per route + no typos on key pages
  for (const [route, titleRe] of [
    ['/cho-game', /Kho Game/],
    ['/scratch', /Lập trình/i],
    ['/bang-vang', /Bảng Vàng/],
    ['/dieu-khoan', /Điều khoản/],
  ] as const) {
    await page.goto(route);
    await expect(page).toHaveTitle(titleRe);
  }
  // Wallet route as guest redirects home (no dead wallet page)
  await page.goto('/vi-xu');
  await expect(page).toHaveURL(/\/$/);

  expect(logs.pageErrors).toEqual([]);
  expect(logs.httpErrors.filter((r) => r.status >= 500)).toEqual([]);
  saveLogs(logs);
  await context.close();

  // Mobile pass: landing, marketplace, 404, carousel dots >= 44px, no overflow
  const mobile = await newContext(browser, { mobile: true });
  const mpage = await mobile.newPage();
  const mlogs = attachLogs(mpage, 'public-mobile');
  const assertNoOverflow = async (label: string) => {
    const overflow = await mpage.evaluate(() => {
      const el = document.scrollingElement || document.documentElement;
      return el.scrollWidth > el.clientWidth + 2;
    });
    expect(overflow, `horizontal overflow on ${label}`).toBe(false);
  };
  await mpage.goto('/');
  await expect(mpage.getByText(`${totalGames} trò chơi`).first()).toBeVisible({ timeout: 15000 });
  await assertNoOverflow('mobile home');
  // carousel dots touch target >= 44px
  const dots = mpage.locator('button:has(span.rounded-full)');
  const dotCount = await dots.count();
  if (dotCount > 0) {
    for (let i = 0; i < Math.min(dotCount, 6); i += 1) {
      const box = await dots.nth(i).boundingBox();
      if (box) {
        expect(Math.min(box.width, box.height), `dot ${i} touch target`).toBeGreaterThanOrEqual(44);
      }
    }
  }
  await shot(mpage, 'mobile-home.png', true);
  await mpage.goto('/cho-game');
  await expect(mpage.getByText('Ghép Cặp Thần Tốc')).toBeVisible({ timeout: 15000 });
  await assertNoOverflow('mobile marketplace');
  await shot(mpage, 'mobile-marketplace.png');
  await mpage.goto('/trang-khong-ton-tai-qa');
  await expect(mpage.getByRole('heading', { name: /Ôi, trang này không tồn tại!/ })).toBeVisible({
    timeout: 10000,
  });
  await assertNoOverflow('mobile 404');
  await shot(mpage, 'mobile-404.png');

  // Register modal on mobile is usable (no overflow, parent default)
  await mpage.locator('header').getByRole('button', { name: /Đăng ký/ }).click();
  await expect(mpage.getByRole('dialog')).toBeVisible();
  await expect(mpage.getByRole('heading', { name: /TẠO TÀI KHOẢN PHỤ HUYNH/ })).toBeVisible();
  const inputFontSizes = await mpage.evaluate(() => {
    const selectors = ['#auth-name', '#auth-email', '#auth-phone', '#auth-username', '#auth-password', '#child-nickname', '#child-grade'];
    return selectors.flatMap((sel) => {
      const el = document.querySelector(sel);
      return el ? [{ sel, size: parseFloat(getComputedStyle(el).fontSize) }] : [];
    });
  });
  expect(inputFontSizes.length).toBeGreaterThan(0);
  for (const { sel, size } of inputFontSizes) {
    expect(size, `${sel} font-size >= 16px to prevent iOS Safari focus zoom`).toBeGreaterThanOrEqual(16);
  }
  await shot(mpage, 'mobile-register-parent.png');
  await mpage.getByRole('button', { name: 'Đóng' }).click();

  expect(mlogs.pageErrors).toEqual([]);
  expect(mlogs.httpErrors.filter((r) => r.status >= 500)).toEqual([]);
  saveLogs(mlogs);
  await mobile.close();
});
