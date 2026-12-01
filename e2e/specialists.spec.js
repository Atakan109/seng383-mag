const { test, expect } = require('@playwright/test');
// The sample password lives in one place: the seed script.
const { SAMPLE_PASSWORD } = require('../backend/src/seed');

// Critical flow 1 (MAG-62): a parent unlinks and links a specialist (M2, FR-M2-01 … FR-M2-04).
// The seed links "Demo Specialist" to "Demo Child", so the test first unlinks it
// and then links it again. This leaves the database as the seed left it.

async function openSpecialistsPage(page) {
  await page.goto('/');
  await page.getByLabel('E-posta').fill('parent@mag.test');
  await page.getByLabel('Şifre').fill(SAMPLE_PASSWORD);
  await page.getByRole('button', { name: 'Giriş yap' }).click();

  await page.getByRole('button', { name: 'Demo Child için uzmanlar' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Child – Uzmanlar' })).toBeVisible();
}

test.describe('Flow 1 – link and unlink a specialist (MAG-62)', () => {
  test('parent unlinks the seeded specialist and links them again', async ({ page }) => {
    await openSpecialistsPage(page);

    const specialistRow = page.getByRole('row', { name: /Demo Specialist/ });
    await expect(specialistRow).toBeVisible();

    // Unlink: the first click only asks "Emin misin?" (FR-M2-04).
    await page.getByRole('button', { name: 'Demo Specialist bağlantısını kaldır' }).click();
    await expect(page.getByText('Emin misin?')).toBeVisible();
    await page.getByRole('button', { name: 'Evet, kaldır' }).click();

    await expect(specialistRow).not.toBeVisible();
    await expect(page.getByText('Henüz bağlı uzman yok.')).toBeVisible();

    // Link the same specialist again by e-mail and type (FR-M2-01).
    await page.getByLabel('Uzmanın e-postası').fill('specialist@mag.test');
    await page.getByLabel('Uzmanlık türü').fill('Speech therapist');
    await page.getByRole('button', { name: 'Uzmanı bağla' }).click();

    await expect(page.getByRole('status')).toHaveText('Demo Specialist bağlandı.');
    await expect(specialistRow).toBeVisible();
    await expect(specialistRow).toContainText('Speech therapist');
  });

  test('shows an error for an e-mail that is not a specialist', async ({ page }) => {
    await openSpecialistsPage(page);

    await page.getByLabel('Uzmanın e-postası').fill('nobody@mag.test');
    await page.getByLabel('Uzmanlık türü').fill('Speech therapist');
    await page.getByRole('button', { name: 'Uzmanı bağla' }).click();

    await expect(page.getByRole('alert')).toHaveText('Bu e-posta kayıtlı bir uzmana ait değil.');
  });
});
