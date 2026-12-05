const { test, expect } = require('@playwright/test');
// The sample password lives in one place: the seed script.
const { SAMPLE_PASSWORD } = require('../backend/src/seed');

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

// The table row of one task, found by its unique title.
function taskRow(page, title) {
  return page.getByRole('row').filter({ hasText: title });
}

// Flow 2 in the SRS (FR-M1-05, FR-M4-01, FR-M4-03, FR-M4-04, FR-M4-05).
test.describe('Flow 2: assign and complete a task (MAG-57)', () => {
  test('a linked specialist assigns a task, the child completes it, the specialist sees it done', async ({
    browser,
  }) => {
    // Unique title, so retries and repeated local runs do not mix up tasks.
    const title = `E2E görevi ${Date.now()}`;

    // 1. The specialist assigns a task to the linked demo child (FR-M4-01).
    const specialist = await loginAs(browser, 'specialist@mag.test', 'Demo Specialist');
    await specialist.page.getByRole('button', { name: 'Demo Child için görevler' }).click();
    await specialist.page.getByLabel('Başlık').fill(title);
    await specialist.page.getByLabel('Gelişim alanı').fill('Language');
    await specialist.page.getByLabel('Bitiş tarihi').fill('2026-12-10');
    await specialist.page.getByRole('button', { name: 'Görevi ata' }).click();

    await expect(specialist.page.getByRole('status')).toHaveText('Görev atandı.');
    await expect(taskRow(specialist.page, title)).toContainText('Bekliyor');
    await specialist.context.close();

    // 2. The child sees the task and marks it as done (FR-M4-03, FR-M4-04).
    const child = await loginAs(browser, 'child@mag.test', 'Demo Child');
    await child.page.getByRole('button', { name: 'Görevlerim' }).click();
    await expect(taskRow(child.page, title)).toContainText('Bekliyor');

    const markDone = child.page.getByRole('button', {
      name: `${title} görevini tamamlandı olarak işaretle`,
    });
    await markDone.click();
    // The button text also contains "Tamamlandı", so first wait for the button
    // to go away; then the row can only show the "Tamamlandı" status.
    await expect(markDone).toHaveCount(0);
    await expect(taskRow(child.page, title)).toContainText('Tamamlandı');
    await child.context.close();

    // 3. The specialist sees the status as done (FR-M4-05).
    const specialistAgain = await loginAs(browser, 'specialist@mag.test', 'Demo Specialist');
    await specialistAgain.page.getByRole('button', { name: 'Demo Child için görevler' }).click();
    await expect(taskRow(specialistAgain.page, title)).toContainText('Tamamlandı');
    await specialistAgain.context.close();
  });
});
