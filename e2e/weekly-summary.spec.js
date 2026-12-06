const { test, expect } = require('@playwright/test');
// The sample password lives in one place: the seed script.
const { SAMPLE_PASSWORD } = require('../backend/src/seed');

// Critical flow 3 (MAG-63, SRS section 4): a parent opens the weekly AI summary
// of a child (FR-M8-01 … FR-M8-07). The backend runs with the mock AI here
// (playwright.config.js), so no real AI provider is called.

const API = 'http://127.0.0.1:3001/api';

// Today as YYYY-MM-DD in local time, the same day the summary page starts with.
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

async function demoChildId(request, token) {
  const res = await request.get(`${API}/children`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).find((child) => child.name === 'Demo Child').id;
}

test.describe('Flow 3: weekly AI summary (MAG-63)', () => {
  test('a parent gets an AI-labelled summary of this week with links to its sources', async ({
    page,
    request,
  }) => {
    // Unique titles, so retries and repeated local runs do not mix up records.
    const stamp = Date.now();
    const taskTitle = `E2E özet görevi ${stamp}`;
    const entryTitle = `E2E özet gözlemi ${stamp}`;
    const today = todayIso();

    const parentToken = await apiToken(request, 'parent@mag.test');
    const specialistToken = await apiToken(request, 'specialist@mag.test');
    const childId = await demoChildId(request, parentToken);

    // 1. This week's records: a task from the parent and an entry from the specialist.
    const taskRes = await request.post(`${API}/children/${childId}/tasks`, {
      headers: { Authorization: `Bearer ${parentToken}` },
      data: { title: taskTitle, developmentArea: 'Language', dueDate: today },
    });
    expect(taskRes.status()).toBe(201);
    const task = await taskRes.json();

    // Flow 1 unlinks the demo specialist for a moment and links it again; it may
    // run at the same time, so the entry is retried until the link is back.
    let entry;
    await expect(async () => {
      const entryRes = await request.post(`${API}/children/${childId}/entries`, {
        headers: { Authorization: `Bearer ${specialistToken}` },
        data: { entryDate: today, title: entryTitle, notes: 'Kısa cümlelerle anlattı.' },
      });
      expect(entryRes.status()).toBe(201);
      entry = await entryRes.json();
    }).toPass({ timeout: 15000 });

    // 2. The parent opens the summary page and asks for this week's summary (FR-M8-01).
    await page.goto('/');
    await page.getByLabel('E-posta').fill('parent@mag.test');
    await page.getByLabel('Şifre').fill(SAMPLE_PASSWORD);
    await page.getByRole('button', { name: 'Giriş yap' }).click();
    await page.getByRole('button', { name: 'Demo Child için haftalık özet' }).click();
    await expect(page.getByRole('heading', { name: 'Demo Child – Haftalık özet' })).toBeVisible();
    await page.getByRole('button', { name: 'Özeti oluştur' }).click();

    // 3. The summary is labelled as AI-generated and shown as a suggestion (FR-M8-03, FR-M8-06).
    const summary = page.getByRole('region', { name: 'Yapay zeka özeti' });
    await expect(summary).toContainText('AI-generated');
    await expect(summary).toContainText('Bu özet yalnızca bir öneridir');
    // The parent prompt, not the specialist one (FR-M8-02).
    await expect(summary).toContainText('evde birlikte');

    // 4. The summary links to the records it is based on (FR-M8-04, FR-M8-05).
    await expect(summary.getByRole('link', { name: `[T${task.id}]` }).first()).toBeVisible();
    await expect(summary.getByRole('link', { name: `[E${entry.id}]` }).first()).toBeVisible();
    await expect(summary.locator(`#summary-source-T${task.id}`)).toContainText(taskTitle);
    await expect(summary.locator(`#summary-source-E${entry.id}`)).toContainText(entryTitle);

    // 5. From the sources the parent opens the tasks page and finds the task.
    await summary.getByRole('button', { name: 'Görevler sayfasını aç' }).click();
    await expect(page.getByRole('row').filter({ hasText: taskTitle })).toBeVisible();
  });

  test('a specialist gets the specialist summary and a child gets no summary', async ({
    request,
  }) => {
    const specialistToken = await apiToken(request, 'specialist@mag.test');
    const childToken = await apiToken(request, 'child@mag.test');
    const childId = await demoChildId(request, childToken);
    const week = todayIso();

    // A record this week, so the AI is asked for a summary.
    const parentToken = await apiToken(request, 'parent@mag.test');
    const taskRes = await request.post(`${API}/children/${childId}/tasks`, {
      headers: { Authorization: `Bearer ${parentToken}` },
      data: { title: `E2E uzman özeti ${Date.now()}`, developmentArea: 'Motor', dueDate: week },
    });
    expect(taskRes.status()).toBe(201);

    // The linked specialist gets the specialist prompt (FR-M8-02). Retried for
    // the same reason as above: Flow 1 may be unlinking the specialist right now.
    await expect(async () => {
      const res = await request.get(`${API}/children/${childId}/summary?week=${week}`, {
        headers: { Authorization: `Bearer ${specialistToken}` },
      });
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.audience).toBe('specialist');
      expect(body.label).toBe('AI-generated');
      expect(body.summary).toContain('bir sonraki seansta');
    }).toPass({ timeout: 15000 });

    // The child never gets a summary (FR-M8-07).
    const childRes = await request.get(`${API}/children/${childId}/summary?week=${week}`, {
      headers: { Authorization: `Bearer ${childToken}` },
    });
    expect(childRes.status()).toBe(403);
  });
});
