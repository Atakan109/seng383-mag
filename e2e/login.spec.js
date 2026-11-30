const { test, expect } = require('@playwright/test');

test.describe('Login E2E (MAG-47)', () => {
  test('logs in successfully with seeded parent credentials', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Giriş yap' })).toBeVisible();

    await page.getByLabel('E-posta').fill('parent@mag.test');
    await page.getByLabel('Şifre').fill('mag-demo-123');
    await page.getByRole('button', { name: 'Giriş yap' }).click();

    await expect(page.getByRole('heading', { name: 'Giriş yap' })).not.toBeVisible();
    await expect(page.getByText('Demo Parent')).toBeVisible();
  });

  test('shows an alert on invalid credentials', async ({ page }) => {
    await page.goto('/');

    await page.getByLabel('E-posta').fill('parent@mag.test');
    await page.getByLabel('Şifre').fill('wrong-password');
    await page.getByRole('button', { name: 'Giriş yap' }).click();

    await expect(page.getByRole('alert')).toBeVisible();
  });
});
