import { test, expect, Page, BrowserContext, APIRequestContext } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Manual admin-approved top-up flow on an isolated local test environment:
 * - payments flag enabled ONLY on the temporary test backend (port 8007)
 * - dummy bank env values (NGAN HANG QA TEST / QA TEST ACCOUNT / 0000000000)
 * - dedicated throwaway schema, dropped after evidence capture.
 */

const ALLOW_MUTATIONS = process.env.E2E_ALLOW_MUTATIONS === '1';
const BASE = process.env.E2E_BASE_URL || 'http://localhost:5190';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:8007';
const EVIDENCE_DIR = path.resolve('qa-evidence/parent-first-audit-20261217');

const PARENT_USERNAME = 'qa_manual_parent_20261217';
const PARENT_EMAIL = 'qa_manual_parent_20261217@example.test';
const PARENT_PASSWORD = 'ManualTopup!20261217';
const PARENT_NAME = 'QA Phụ huynh Thủ công';
const CHILD_NICK = 'Bé QA Thủ công';
const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = '123456';

const REAL_BANK_PATTERN = /Techcombank|Vietcombank|VietinBank|BIDV|Agribank|Sacombank|TPBank|VPBank|MB Bank|ACB/i;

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

async function tokenPage(
  browser: Parameters<Parameters<typeof test>[1]>[0]['browser'],
  token: string,
  opts: { mobile?: boolean } = {},
) {
  const context = await newContext(browser, opts);
  const page = await context.newPage();
  await page.addInitScript((t: string) => {
    localStorage.setItem('iqkids_auth_token', t);
  }, token);
  return { context, page };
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

async function apiJson<T>(request: APIRequestContext, pathname: string, opts: {
  method?: string;
  data?: unknown;
  token?: string;
  headers?: Record<string, string>;
} = {}): Promise<{ status: number; body: T }> {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await request.fetch(`${API_BASE}/api${pathname}`, {
    method: opts.method || 'GET',
    headers,
    data: opts.data,
  });
  let body: any = null;
  const text = await res.text();
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status(), body };
}

function orderCard(page: Page, orderCode: string) {
  return page.locator('li').filter({ hasText: orderCode }).first();
}

async function assertNoOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => {
    const el = document.scrollingElement || document.documentElement;
    return el.scrollWidth > el.clientWidth + 2;
  });
  expect(overflow, `horizontal overflow on ${label}`).toBe(false);
}

test('[manual-topup] parent creates order, child denied, admin approve/reject, mobile UX', async ({ browser, request }) => {
  test.skip(!ALLOW_MUTATIONS, 'Set E2E_ALLOW_MUTATIONS=1 to run manual topup flow audit');
  test.setTimeout(240000);

  // --- Register test parent + child via API (isolated test schema) ---
  const reg = await apiJson<{
    access_token: string;
    user: { id: string; role: string };
    children?: Array<{ id: string }>;
  }>(request, '/auth/register', {
    method: 'POST',
    data: {
      username: PARENT_USERNAME,
      password: PARENT_PASSWORD,
      name: PARENT_NAME,
      role: 'parent',
      email: PARENT_EMAIL,
      consent_accepted: true,
      child_nickname: CHILD_NICK,
      child_grade: 2,
    },
  });
  expect(reg.status, JSON.stringify(reg.body)).toBe(200);
  const parentToken = reg.body.access_token;
  const parentId = reg.body.user.id;
  const childId = reg.body.children?.[0]?.id;
  expect(childId).toBeTruthy();

  const adminLogin = await apiJson<{ access_token: string }>(request, '/auth/login', {
    method: 'POST',
    data: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD },
  });
  expect(adminLogin.status).toBe(200);
  const adminToken = adminLogin.body.access_token;

  const enterChild = await apiJson<{ access_token: string }>(
    request,
    `/parent/children/${encodeURIComponent(childId!)}/enter`,
    { method: 'POST', token: parentToken },
  );
  expect(enterChild.status, JSON.stringify(enterChild.body)).toBe(200);
  const childToken = enterChild.body.access_token;
  expect(childToken).toBeTruthy();

  // --- Parent desktop: create manual top-up order via UI ---
  const parentCtx = await tokenPage(browser, parentToken);
  const page = parentCtx.page;
  const logs = attachLogs(page, 'manual-parent-desktop');

  await page.goto('/vi-xu');
  await expect(page.getByRole('heading', { name: 'Ví Sao IQ & Nạp tiền thủ công' })).toBeVisible({
    timeout: 15000,
  });
  // Must not show the bank-missing warning when dummy bank config is present
  await expect(page.getByText('Chưa thể tạo đơn nạp tiền')).toHaveCount(0);
  const createSection = page.locator('section[aria-label="Tạo đơn nạp tiền"]');
  // Default target is the child wallet
  await expect(page.locator('#topup-target')).toHaveValue(childId!);

  // Select 50.000đ tier (50 Sao IQ + 5 bonus = 55)
  await createSection.getByRole('button', { name: /50\.000đ/ }).click();
  await expect(createSection.getByText(/50 Sao IQ/).first()).toBeVisible();
  await expect(createSection.getByText(/5 Sao IQ thưởng/).first()).toBeVisible();

  await createSection.getByRole('button', { name: /Tạo yêu cầu nạp tiền/ }).click();
  const createdSection = page.locator('section[aria-label="Đơn vừa tạo"]');
  await expect(createdSection).toBeVisible({ timeout: 10000 });
  await expect(createdSection.getByText(/Đã tạo đơn nạp — chờ quản trị viên duyệt/)).toBeVisible();

  // Dummy test bank info + QR only (never a real bank account)
  const createdText = await createdSection.innerText();
  expect(createdText).toContain('NGAN HANG QA TEST');
  expect(createdText).toContain('QA TEST ACCOUNT');
  expect(createdText).toContain('0000000000');
  expect(createdText).not.toMatch(REAL_BANK_PATTERN);
  const qr = createdSection.locator('img[alt^="Mã VietQR"]');
  await expect(qr).toBeVisible();
  await expect(qr).toHaveAttribute('src', /img\.vietqr\.io/);
  await shot(page, 'manual-desktop-parent-order-created.png', true);

  // Fetch orders from API for stable order ids/codes
  const listA = await apiJson<{ orders: Array<Record<string, any>> }>(request, '/wallet/topup-orders', {
    token: parentToken,
  });
  expect(listA.status).toBe(200);
  const orderA = listA.body.orders.find((o) => o.status === 'PENDING' && o.cash_amount === 50000);
  expect(orderA, 'created order A should be pending').toBeTruthy();
  const codeA = String(orderA!.order_code);

  // --- Create order B (reject) and order C (cancel) via API ---
  const orderBRes = await apiJson<Record<string, any>>(request, '/wallet/topup-orders', {
    method: 'POST',
    token: parentToken,
    headers: { 'Idempotency-Key': `qa-b-${Date.now()}` },
    data: { userId: childId, amount: 20000 },
  });
  expect(orderBRes.status, JSON.stringify(orderBRes.body)).toBe(200);
  const orderB = orderBRes.body;
  const codeB = String(orderB.order_code);

  const orderCRes = await apiJson<Record<string, any>>(request, '/wallet/topup-orders', {
    method: 'POST',
    token: parentToken,
    headers: { 'Idempotency-Key': `qa-c-${Date.now()}` },
    data: { userId: childId, amount: 10000 },
  });
  expect(orderCRes.status, JSON.stringify(orderCRes.body)).toBe(200);
  const orderC = orderCRes.body;
  const codeC = String(orderC.order_code);

  // Reload parent wallet and cancel order C through inline confirmation UI
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Ví Sao IQ & Nạp tiền thủ công' })).toBeVisible({
    timeout: 15000,
  });
  const cardC = orderCard(page, codeC);
  await expect(cardC).toBeVisible({ timeout: 10000 });
  const ordersSection = page.locator('section[aria-label="Danh sách đơn nạp"]');
  const listCardC = ordersSection.locator('li').filter({ hasText: codeC }).first();
  await listCardC.getByRole('button', { name: /Hủy đơn chờ duyệt/ }).click();
  await expect(listCardC.getByText('Hủy đơn này?')).toBeVisible();
  await listCardC.getByRole('button', { name: /Xác nhận hủy/ }).click();
  await expect(listCardC.getByText('Đã hủy', { exact: true })).toBeVisible({ timeout: 10000 });

  // --- Child UI + API denial (no self-confirm, no self-credit) ---
  const childCtx = await tokenPage(browser, childToken);
  const cpage = childCtx.page;
  const childLogs = attachLogs(cpage, 'manual-child-desktop');
  await cpage.goto('/vi-xu');
  await expect(cpage.getByRole('heading', { name: /Xin chào/ })).toBeVisible({ timeout: 15000 });
  await expect(cpage.getByText('Số dư hiện tại')).toBeVisible();
  const childWalletText = await cpage.locator('body').innerText();
  expect(childWalletText).toContain('Em không tự nạp tiền hoặc tự cộng số dư');
  expect(childWalletText).not.toMatch(/Tạo yêu cầu nạp tiền|Duyệt & cộng ví|Xác nhận đã chuyển/);
  expect(childWalletText).not.toMatch(REAL_BANK_PATTERN);
  await shot(cpage, 'manual-desktop-child-wallet-before.png');

  const childCreate = await apiFetch(cpage, '/wallet/topup-orders', {
    method: 'POST',
    body: { userId: childId, amount: 50000 },
  });
  expect(childCreate.status).toBe(403);
  const childList = await apiFetch(cpage, '/wallet/topup-orders');
  expect(childList.status).toBe(403);
  const childOverview = await apiFetch(cpage, '/wallet/overview');
  expect(childOverview.status).toBe(403);
  const childCancel = await apiFetch(cpage, `/wallet/topup-orders/${codeA}/cancel`, { method: 'POST' });
  expect(childCancel.status).toBe(403);
  const childConfirm = await apiFetch(cpage, '/wallet/confirm-topup', {
    method: 'POST',
    body: { tx_id: codeA, userId: childId, amount: 50000 },
  });
  expect(childConfirm.status).toBe(403);
  const childApprove = await apiFetch(cpage, `/admin/topups/${codeA}/approve`, {
    method: 'POST',
    body: { note: 'trẻ tự duyệt' },
  });
  expect(childApprove.status).toBe(403);
  const childAdminList = await apiFetch(cpage, '/admin/topups');
  expect(childAdminList.status).toBe(403);
  const childMe = await apiFetch(cpage, '/auth/me');
  expect(childMe.status).toBe(200);
  const meBody = childMe.body as { wallet?: { balance?: number } };
  expect(meBody.wallet?.balance ?? 0).toBe(0);
  expect(childLogs.pageErrors).toEqual([]);
  expect(childLogs.httpErrors.filter((r) => r.status >= 500)).toEqual([]);
  saveLogs(childLogs);
  await childCtx.context.close();

  // --- Admin desktop: queue, reject validation, reject B, approve A ---
  const adminCtx = await newContext(browser);
  const apage = await adminCtx.newPage();
  const adminLogs = attachLogs(apage, 'manual-admin-desktop');
  await apage.goto('/');
  await uiLogin(apage, ADMIN_USERNAME, ADMIN_PASSWORD);
  await apage.goto('/admin/nap-vi');
  await expect(apage.getByRole('heading', { name: /Duyệt nạp ví thủ công/ })).toBeVisible({
    timeout: 15000,
  });
  await expect(apage.getByText(codeA).first()).toBeVisible({ timeout: 15000 });
  await expect(apage.getByText(codeB).first()).toBeVisible();
  await expect(apage.getByText(codeC).first()).toBeVisible();
  await shot(apage, 'manual-desktop-admin-topups-queue.png', true);

  // Admin list API must never expose QR/bank info
  const adminList = await apiJson<{ items: Array<Record<string, any>>; counts: Record<string, number> }>(
    request,
    '/admin/topups?limit=50',
    { token: adminToken },
  );
  expect(adminList.status).toBe(200);
  const apiOrderA = adminList.body.items.find((i) => i.order_code === codeA);
  expect(apiOrderA?.status).toBe('PENDING');
  for (const item of adminList.body.items) {
    expect(item).not.toHaveProperty('qr_url');
    expect(item).not.toHaveProperty('bank_account');
    expect(item).not.toHaveProperty('account_holder');
    expect(JSON.stringify(item)).not.toContain('0000000000');
    expect(JSON.stringify(item)).not.toContain('NGAN HANG QA TEST');
  }

  // Reject order B: inline validation then real reject
  const cardB = orderCard(apage, codeB);
  await cardB.getByRole('button', { name: 'Từ chối', exact: true }).click();
  const rejectDialog = apage.getByRole('dialog');
  await expect(rejectDialog).toBeVisible();
  await rejectDialog.locator('#reject-reason').fill('x');
  await rejectDialog.getByRole('button', { name: /Từ chối đơn/ }).click();
  await expect(rejectDialog.getByRole('alert')).toContainText(/ít nhất 2 ký tự/);
  await rejectDialog.locator('#reject-reason').fill('Chưa nhận được chuyển khoản');
  await shot(apage, 'manual-desktop-admin-reject-modal.png');
  await rejectDialog.getByRole('button', { name: /Từ chối đơn/ }).click();
  await expect(rejectDialog).toHaveCount(0, { timeout: 10000 });
  const cardBAfter = orderCard(apage, codeB);
  await expect(cardBAfter.getByText('Bị từ chối')).toBeVisible({ timeout: 10000 });
  await expect(cardBAfter.getByText(/Chưa nhận được chuyển khoản/).first()).toBeVisible();

  // Approve order A with review note
  const cardA = orderCard(apage, codeA);
  await cardA.getByRole('button', { name: /Duyệt & cộng ví/ }).click();
  const approveDialog = apage.getByRole('dialog');
  await expect(approveDialog).toBeVisible();
  await expect(approveDialog.getByRole('heading', { name: /Xác nhận duyệt & cộng ví/ })).toBeVisible();
  await approveDialog.locator('#approve-note').fill('Đã đối soát sao kê QA');
  await shot(apage, 'manual-desktop-admin-approve-modal.png');
  await approveDialog.getByRole('button', { name: /Duyệt & cộng ví/ }).click();
  await expect(approveDialog).toHaveCount(0, { timeout: 10000 });
  await expect(apage.getByRole('status').filter({ hasText: /Đã xác nhận nạp thành công/ })).toBeVisible({
    timeout: 10000,
  });
  const cardAAfter = orderCard(apage, codeA);
  await expect(cardAAfter.getByText('Đã duyệt & cộng ví').first()).toBeVisible({ timeout: 10000 });
  await expect(cardAAfter.getByText(/Đã đối soát sao kê QA/).first()).toBeVisible();
  await shot(apage, 'manual-desktop-admin-topups-after-approve.png', true);

  // Credits exactly once: replay approve → 400, balance stays 55
  const replay = await apiJson<{ detail?: string }>(request, `/admin/topups/${codeA}/approve`, {
    method: 'POST',
    token: adminToken,
    headers: { 'Idempotency-Key': `replay-${Date.now()}` },
    data: { note: 'replay' },
  });
  expect(replay.status).toBe(400);
  const rejectCompleted = await apiJson<{ detail?: string }>(request, `/admin/topups/${codeA}/reject`, {
    method: 'POST',
    token: adminToken,
    data: { reason: 'Thử từ chối đơn đã duyệt' },
  });
  expect(rejectCompleted.status).toBe(400);
  const approveCancelled = await apiJson<{ detail?: string }>(request, `/admin/topups/${codeC}/approve`, {
    method: 'POST',
    token: adminToken,
    headers: { 'Idempotency-Key': `cancelled-${Date.now()}` },
    data: {},
  });
  expect(approveCancelled.status).toBe(400);
  const childMeAfter = await apiJson<{ wallet?: { balance?: number } }>(request, '/auth/me', {
    token: childToken,
  });
  expect(childMeAfter.status).toBe(200);
  expect(childMeAfter.body.wallet?.balance).toBe(55);

  // --- Parent sees resolved orders + updated balance ---
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Ví Sao IQ & Nạp tiền thủ công' })).toBeVisible({
    timeout: 15000,
  });
  const parentListAfter = page.locator('section[aria-label="Danh sách đơn nạp"]');
  const resolvedA = parentListAfter.locator('li').filter({ hasText: codeA }).first();
  await expect(resolvedA.getByText('Đã duyệt & cộng ví').first()).toBeVisible({ timeout: 10000 });
  await expect(resolvedA.getByText(/Đã đối soát sao kê QA/).first()).toBeVisible();
  const resolvedB = parentListAfter.locator('li').filter({ hasText: codeB }).first();
  await expect(resolvedB.getByText('Bị từ chối').first()).toBeVisible();
  await expect(resolvedB.getByText(/Chưa nhận được chuyển khoản/).first()).toBeVisible();
  const resolvedC = parentListAfter.locator('li').filter({ hasText: codeC }).first();
  await expect(resolvedC.getByText('Đã hủy').first()).toBeVisible();
  const parentBodyText = await page.locator('body').innerText();
  expect(parentBodyText).toMatch(/55\s*Sao IQ/);
  expect(parentBodyText).not.toMatch(REAL_BANK_PATTERN);
  await shot(page, 'manual-desktop-parent-orders-resolved.png', true);

  expect(logs.pageErrors).toEqual([]);
  expect(logs.httpErrors.filter((r) => r.status >= 500)).toEqual([]);
  saveLogs(logs);
  expect(adminLogs.pageErrors).toEqual([]);
  expect(adminLogs.httpErrors.filter((r) => r.status >= 500)).toEqual([]);
  saveLogs(adminLogs);
  await parentCtx.context.close();
  await adminCtx.close();

  // --- Mobile UX: parent wallet + admin topup queue (no overflow, 44px targets) ---
  const mParent = await tokenPage(browser, parentToken, { mobile: true });
  const mpage = mParent.page;
  const mlogs = attachLogs(mpage, 'manual-parent-mobile');
  await mpage.goto('/vi-xu');
  await expect(mpage.getByRole('heading', { name: 'Ví Sao IQ & Nạp tiền thủ công' })).toBeVisible({
    timeout: 15000,
  });
  await assertNoOverflow(mpage, 'manual parent wallet mobile');
  const tierBtn = mpage
    .locator('section[aria-label="Tạo đơn nạp tiền"]')
    .getByRole('button', { name: /50\.000đ/ });
  const tierBox = await tierBtn.boundingBox();
  expect(Math.min(tierBox!.width, tierBox!.height)).toBeGreaterThanOrEqual(44);
  const submitBtn = mpage
    .locator('section[aria-label="Tạo đơn nạp tiền"]')
    .getByRole('button', { name: /Tạo yêu cầu nạp tiền/ });
  const submitBox = await submitBtn.boundingBox();
  expect(submitBox!.height).toBeGreaterThanOrEqual(44);
  await shot(mpage, 'manual-mobile-parent-wallet.png', true);
  expect(mlogs.pageErrors).toEqual([]);
  expect(mlogs.httpErrors.filter((r) => r.status >= 500)).toEqual([]);
  saveLogs(mlogs);
  await mParent.context.close();

  const mAdmin = await tokenPage(browser, adminToken, { mobile: true });
  const ampage = mAdmin.page;
  const amlogs = attachLogs(ampage, 'manual-admin-mobile');
  await ampage.goto('/admin/nap-vi');
  await expect(ampage.getByRole('heading', { name: /Duyệt nạp ví thủ công/ })).toBeVisible({
    timeout: 15000,
  });
  await expect(ampage.getByText(codeA).first()).toBeVisible({ timeout: 15000 });
  await assertNoOverflow(ampage, 'manual admin topups mobile');
  const allTab = ampage.getByRole('tab', { name: /Tất cả/ });
  const tabBox = await allTab.boundingBox();
  expect(tabBox!.height).toBeGreaterThanOrEqual(44);
  await shot(ampage, 'manual-mobile-admin-topups.png', true);
  expect(amlogs.pageErrors).toEqual([]);
  expect(amlogs.httpErrors.filter((r) => r.status >= 500)).toEqual([]);
  saveLogs(amlogs);
  await mAdmin.context.close();

  // --- Cleanup test parent (schema itself is dropped by the runner) ---
  const del = await apiJson<{ success?: boolean }>(
    request,
    `/admin/users/${encodeURIComponent(parentId)}`,
    { method: 'DELETE', token: adminToken },
  );
  expect([200, 204]).toContain(del.status);
});
