const { test, expect } = require('@playwright/test');
// The sample password lives in one place: the seed script.
const { SAMPLE_PASSWORD } = require('../backend/src/seed');

// M5 specialist entries (MAG-71, FR-M5-01 … FR-M5-06). Entries cannot be
// deleted, so the test entry stays in the database; its title is unique.

const API = 'http://127.0.0.1:3001/api';

// Today as YYYY-MM-DD in local time.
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

async function openEntriesPage(page) {
  await page.getByRole('button', { name: 'Demo Child için gözlem kayıtları' }).click();
  await expect(
    page.getByRole('heading', { name: 'Demo Child – Gözlem kayıtları' })
  ).toBeVisible();
}

// The new-entry form has ids starting with "new-entry-".
function newEntryField(page, name) {
  return page.locator(`#new-entry-${name}`);
}

test.describe('M5: specialist entries (MAG-71)', () => {
  test('a specialist adds and edits an entry, the parent sees it as edited, the child cannot', async ({
    browser,
    request,
  }) => {
    // Unique title, so retries and repeated local runs do not mix up entries.
    const title = `E2E gözlemi ${Date.now()}`;
    const today = todayIso();

    // 1. The linked specialist opens the entries page of the demo child.
    const specialist = await loginAs(browser, 'specialist@mag.test', 'Demo Specialist');
    await openEntriesPage(specialist.page);
    await expect(specialist.page.getByRole('heading', { name: 'Yeni kayıt' })).toBeVisible();

    // 2. An entry without notes is rejected (FR-M5-02).
    await newEntryField(specialist.page, 'title').fill(title);
    await specialist.page.getByRole('button', { name: 'Kaydı ekle' }).click();
    await expect(specialist.page.getByRole('alert')).toHaveText('Başlık ve not zorunludur.');
    await expect(specialist.page.getByRole('article', { name: title })).toHaveCount(0);

    // 3. A full entry is added (FR-M5-01).
    await newEntryField(specialist.page, 'date').fill(today);
    await newEntryField(specialist.page, 'type').selectOption('session');
    await newEntryField(specialist.page, 'area').fill('Language');
    await newEntryField(specialist.page, 'notes').fill('İki kelimelik cümleler kurdu.');
    await specialist.page.getByRole('button', { name: 'Kaydı ekle' }).click();

    await expect(specialist.page.getByRole('status')).toHaveText('Kayıt eklendi.');
    const specialistEntry = specialist.page.getByRole('article', { name: title });
    await expect(specialistEntry).toContainText(`${today} · Seans notu · Language · Demo Specialist`);
    await expect(specialistEntry).toContainText('İki kelimelik cümleler kurdu.');
    await expect(specialistEntry).not.toContainText('(Düzenlendi)');

    // 4. The author edits the entry, which is then marked as edited (FR-M5-03, FR-M5-04).
    await specialist.page.getByRole('button', { name: `${title} kaydını düzenle` }).click();
    await specialistEntry.getByLabel('Notlar').fill('Üç kelimelik cümleler kurdu.');
    await specialistEntry.getByRole('button', { name: 'Değişiklikleri kaydet' }).click();

    await expect(specialist.page.getByRole('status')).toHaveText('Kayıt güncellendi.');
    await expect(specialistEntry).toContainText('Üç kelimelik cümleler kurdu.');
    await expect(specialistEntry).toContainText('(Düzenlendi)');
    await specialist.context.close();

    // 5. The parent sees the edited entry, read-only (FR-M5-04, FR-M5-05).
    const parent = await loginAs(browser, 'parent@mag.test', 'Demo Parent');
    await openEntriesPage(parent.page);
    const parentEntry = parent.page.getByRole('article', { name: title });
    await expect(parentEntry).toContainText('Üç kelimelik cümleler kurdu.');
    await expect(parentEntry).toContainText('(Düzenlendi)');
    await expect(parent.page.getByRole('heading', { name: 'Yeni kayıt' })).toHaveCount(0);
    await expect(parentEntry.getByRole('button')).toHaveCount(0);
    await parent.context.close();

    // 6. The child has no way to open entries, and the API rejects the child (FR-M5-06).
    const child = await loginAs(browser, 'child@mag.test', 'Demo Child');
    await expect(child.page.getByRole('heading', { name: 'Hoş geldin!' })).toBeVisible();
    await expect(child.page.getByRole('button', { name: /gözlem kayıtları/i })).toHaveCount(0);
    await child.context.close();

    const login = await request.post(`${API}/auth/login`, {
      data: { email: 'child@mag.test', password: SAMPLE_PASSWORD },
    });
    expect(login.ok()).toBeTruthy();
    const childToken = (await login.json()).token;
    const children = await (
      await request.get(`${API}/children`, { headers: { Authorization: `Bearer ${childToken}` } })
    ).json();
    const childId = children[0].id;

    const res = await request.get(`${API}/children/${childId}/entries`, {
      headers: { Authorization: `Bearer ${childToken}` },
    });
    expect(res.status()).toBe(403);
  });
});
