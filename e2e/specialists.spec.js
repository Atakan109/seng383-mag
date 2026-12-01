const { test, expect } = require('@playwright/test');
// The sample password lives in one place: the seed script.
const { SAMPLE_PASSWORD } = require('../backend/src/seed');

// Critical flow 1 (MAG-62, SRS section 4): a parent unlinks and links a specialist
// (FR-M2-01 … FR-M2-05). The seed links "Demo Specialist" to "Demo Child", so the test
// first unlinks it and then links it again. This leaves the database as the seed left it.

const API = 'http://127.0.0.1:3001/api';

async function logIn(page, email) {
  await page.goto('/');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(SAMPLE_PASSWORD);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
}

async function openSpecialistsPage(page) {
  await logIn(page, 'parent@mag.test');
  await page.getByRole('button', { name: 'Demo Child için uzmanlar' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Child – Uzmanlar' })).toBeVisible();
}

// The specialist's own token, used to check what the specialist is allowed to see.
async function specialistToken(request) {
  const res = await request.post(`${API}/auth/login`, {
    data: { email: 'specialist@mag.test', password: SAMPLE_PASSWORD },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).token;
}

test.describe('Flow 1 – link and unlink a specialist (MAG-62)', () => {
  test('parent unlinks the specialist, who loses access, then links them again', async ({
    page,
    request,
  }) => {
    // Before: the linked specialist can open the child's tasks.
    const token = await specialistToken(request);
    const headers = { Authorization: `Bearer ${token}` };
    const children = await (await request.get(`${API}/children`, { headers })).json();
    const demoChild = children.find((child) => child.name === 'Demo Child');
    expect(demoChild).toBeTruthy();
    const childTasksUrl = `${API}/children/${demoChild.id}/tasks`;
    expect((await request.get(childTasksUrl, { headers })).status()).toBe(200);

    await openSpecialistsPage(page);
    const specialistRow = page.getByRole('row', { name: /Demo Specialist/ });
    await expect(specialistRow).toBeVisible();

    // Unlink: the first click only asks "Emin misin?" (FR-M2-04).
    await page.getByRole('button', { name: 'Demo Specialist bağlantısını kaldır' }).click();
    await expect(page.getByText('Emin misin?')).toBeVisible();
    await page.getByRole('button', { name: 'Evet, kaldır' }).click();

    await expect(specialistRow).not.toBeVisible();
    await expect(page.getByText('Henüz bağlı uzman yok.')).toBeVisible();

    // The same (still valid) token is now rejected for this child (FR-M2-05).
    expect((await request.get(childTasksUrl, { headers })).status()).toBe(403);

    // Link the same specialist again by e-mail and type (FR-M2-01).
    await page.getByLabel('Uzmanın e-postası').fill('specialist@mag.test');
    await page.getByLabel('Uzmanlık türü').fill('Speech therapist');
    await page.getByRole('button', { name: 'Uzmanı bağla' }).click();

    await expect(page.getByRole('status')).toHaveText('Demo Specialist bağlandı.');
    await expect(specialistRow).toBeVisible();
    await expect(specialistRow).toContainText('Speech therapist');

    // The child appears again in the specialist's own list of children (FR-M2-06).
    await page.getByRole('button', { name: 'Çıkış yap' }).click();
    await logIn(page, 'specialist@mag.test');
    await expect(page.getByRole('heading', { name: 'Bağlı olduğum çocuklar' })).toBeVisible();
    await expect(page.getByText('Demo Child – Speech therapist')).toBeVisible();
    expect((await request.get(childTasksUrl, { headers })).status()).toBe(200);
  });

  test('shows an error for an e-mail that is not a specialist', async ({ page }) => {
    await openSpecialistsPage(page);

    await page.getByLabel('Uzmanın e-postası').fill('nobody@mag.test');
    await page.getByLabel('Uzmanlık türü').fill('Speech therapist');
    await page.getByRole('button', { name: 'Uzmanı bağla' }).click();

    await expect(page.getByRole('alert')).toHaveText('Bu e-posta kayıtlı bir uzmana ait değil.');
  });
});
