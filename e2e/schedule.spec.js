const { test, expect } = require('@playwright/test');
// The sample password lives in one place: the seed script.
const { SAMPLE_PASSWORD } = require('../backend/src/seed');

// M3 weekly schedule (MAG-70, FR-M3-01 … FR-M3-05). The parent adds the event,
// not the specialist: the Flow 1 test unlinks the demo specialist for a moment
// and may run at the same time.

// Today as YYYY-MM-DD in local time; the schedule page starts on this week too.
function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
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

// The table row of one event, found by its unique title.
function eventRow(page, title) {
  return page.getByRole('row').filter({ hasText: title });
}

async function fillEvent(page, { title, date, start, end }) {
  await page.getByLabel('Başlık', { exact: true }).fill(title);
  await page.getByLabel('Tarih', { exact: true }).fill(date);
  await page.getByLabel('Başlangıç saati', { exact: true }).fill(start);
  await page.getByLabel('Bitiş saati', { exact: true }).fill(end);
}

test.describe('M3: weekly schedule (MAG-70)', () => {
  test('a parent adds an event, the child sees it in the week, the parent deletes it', async ({
    browser,
  }) => {
    // Unique title, so retries and repeated local runs do not mix up events.
    const title = `E2E etkinliği ${Date.now()}`;
    const today = todayIso();

    // 1. The parent opens the weekly schedule of the demo child.
    const parent = await loginAs(browser, 'parent@mag.test', 'Demo Parent');
    await parent.page.getByRole('button', { name: 'Haftalık program', exact: true }).click();
    await expect(parent.page.getByRole('heading', { name: 'Haftalık Program' })).toBeVisible();

    // 2. An event that ends before it starts is rejected (FR-M3-02).
    await fillEvent(parent.page, { title, date: today, start: '11:00', end: '10:00' });
    await parent.page.getByRole('button', { name: 'Etkinlik ekle', exact: true }).click();
    await expect(parent.page.getByRole('alert')).toHaveText(
      'Bitiş saati başlangıç saatinden sonra olmalıdır.'
    );
    await expect(eventRow(parent.page, title)).toHaveCount(0);

    // 3. A valid event is added and shown in this week's table (FR-M3-01, FR-M3-03).
    await fillEvent(parent.page, { title, date: today, start: '10:00', end: '11:00' });
    await parent.page.getByLabel('Tür', { exact: true }).selectOption('therapy');
    await parent.page.getByRole('button', { name: 'Etkinlik ekle', exact: true }).click();

    const parentRow = eventRow(parent.page, title);
    await expect(parentRow).toBeVisible();
    await expect(parentRow).toContainText(today);
    await expect(parentRow).toContainText('10:00 – 11:00');
    await expect(parentRow).toContainText('Terapi / Seans');
    await expect(parentRow).toContainText('Demo Parent');

    // 4. The child sees the event in their own schedule, read-only (FR-M3-04).
    const child = await loginAs(browser, 'child@mag.test', 'Demo Child');
    await child.page.getByRole('button', { name: 'Haftalık programım' }).click();
    const childRow = eventRow(child.page, title);
    await expect(childRow).toBeVisible();
    await expect(childRow).toContainText('10:00 – 11:00');
    await expect(child.page.getByRole('heading', { name: 'Yeni etkinlik ekle' })).toHaveCount(0);
    await expect(childRow.getByRole('button')).toHaveCount(0);

    // 5. Moving to the next week hides the event, going back shows it again (FR-M3-03).
    await child.page.getByRole('button', { name: 'Sonraki hafta', exact: true }).click();
    await expect(childRow).toHaveCount(0);
    await child.page.getByRole('button', { name: 'Önceki hafta', exact: true }).click();
    await expect(childRow).toBeVisible();
    await child.context.close();

    // 6. The parent, who created the event, deletes it (FR-M3-05).
    await parentRow.getByRole('button', { name: 'Sil' }).click();
    await expect(parentRow).toHaveCount(0);

    // Loading the week again from the server shows it is really gone. Wait for
    // that answer, so the check does not pass on the list from before.
    await parent.page.getByRole('button', { name: 'Sonraki hafta', exact: true }).click();
    const reloaded = parent.page.waitForResponse(
      (res) => res.url().includes('/events?week=') && res.request().method() === 'GET'
    );
    await parent.page.getByRole('button', { name: 'Önceki hafta', exact: true }).click();
    expect((await reloaded).ok()).toBeTruthy();
    await expect(parent.page.getByText('Yükleniyor...')).toHaveCount(0);
    await expect(parentRow).toHaveCount(0);
    await parent.context.close();
  });
});
