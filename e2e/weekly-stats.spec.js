const { test, expect } = require('@playwright/test');
// The sample password lives in one place: the seed script.
const { SAMPLE_PASSWORD } = require('../backend/src/seed');

// M7 weekly statistics on the home pages (MAG-72, FR-M7-01 … FR-M7-06).
// Other e2e tests also add tasks to this week, so the overall numbers are not
// known in advance. The test tasks get their own development area, and the
// exact numbers are checked on that area's row only.

const API = 'http://127.0.0.1:3001/api';

// Today as YYYY-MM-DD in local time; the statistics card starts on this week too.
function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

async function apiToken(request, email) {
  const res = await request.post(`${API}/auth/login`, {
    data: { email, password: SAMPLE_PASSWORD },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).token;
}

// Logs in as a seeded user in a new browser context, so each user has
// their own session, and waits for the home page.
async function loginAs(browser, email, name) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(SAMPLE_PASSWORD);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByText(`Merhaba, ${name}`)).toBeVisible();
  return { context, page };
}

test.describe('M7: weekly statistics on the home pages (MAG-72)', () => {
  test('the parent card and the child widget count a task as soon as the child completes it', async ({
    browser,
    request,
  }) => {
    // Unique area and titles, so retries and other tests do not change these numbers.
    const stamp = Date.now();
    const area = `E2E alanı ${stamp}`;
    const firstTitle = `E2E istatistik görevi A ${stamp}`;
    const secondTitle = `E2E istatistik görevi B ${stamp}`;
    const today = todayIso();

    // 1. The parent assigns two tasks due today in the test area.
    const parentToken = await apiToken(request, 'parent@mag.test');
    const children = await (
      await request.get(`${API}/children`, { headers: { Authorization: `Bearer ${parentToken}` } })
    ).json();
    const childId = children.find((child) => child.name === 'Demo Child').id;
    for (const title of [firstTitle, secondTitle]) {
      const res = await request.post(`${API}/children/${childId}/tasks`, {
        headers: { Authorization: `Bearer ${parentToken}` },
        data: { title, developmentArea: area, dueDate: today },
      });
      expect(res.status()).toBe(201);
    }

    // 2. The parent home page shows this week's statistics (FR-M7-01, FR-M7-02, FR-M7-03).
    const parent = await loginAs(browser, 'parent@mag.test', 'Demo Parent');
    const card = parent.page.getByRole('region', { name: 'Demo Child – Haftalık istatistik' });
    await expect(card).toContainText(/Tamamlanma oranı: %\d+ \(\d+\/\d+ görev\)/);
    await expect(card.getByRole('progressbar', { name: 'Haftalık tamamlanma oranı' })).toBeVisible();
    const parentAreaRow = card.getByRole('row').filter({ hasText: area });
    await expect(parentAreaRow).toContainText('0/2');
    await expect(parentAreaRow).toContainText('%0');

    // 3. The child home page shows the same week as a progress widget (FR-M7-05).
    const child = await loginAs(browser, 'child@mag.test', 'Demo Child');
    const widget = child.page.getByRole('region', { name: 'Bu haftaki ilerlemem' });
    await expect(widget).toContainText(/Bu hafta \d+ görevinden \d+ tanesini tamamladın!/);
    const childAreaItem = widget.getByRole('listitem').filter({ hasText: area });
    await expect(childAreaItem).toHaveText(`${area}: 0/2`);

    // 4. The child completes one task; back on the home page it is counted (FR-M7-04).
    await child.page.getByRole('button', { name: 'Görevlerim' }).click();
    const markDone = child.page.getByRole('button', {
      name: `${firstTitle} görevini tamamlandı olarak işaretle`,
    });
    await markDone.click();
    await expect(markDone).toHaveCount(0);
    await child.page.getByRole('button', { name: 'Ana sayfaya dön' }).click();
    await expect(childAreaItem).toHaveText(`${area}: 1/2`);
    await child.context.close();

    // The parent sees the new numbers after loading the home page again.
    await parent.page.reload();
    await expect(parentAreaRow).toContainText('1/2');
    await expect(parentAreaRow).toContainText('%50');

    // 5. Another week has no test tasks; going back shows them again (FR-M7-06).
    await card.getByRole('button', { name: 'Sonraki hafta', exact: true }).click();
    await expect(parentAreaRow).toHaveCount(0);
    await card.getByRole('button', { name: 'Önceki hafta', exact: true }).click();
    await expect(parentAreaRow).toContainText('1/2');
    await parent.context.close();
  });
});
