const fs = require('fs');
const { test, expect } = require('@playwright/test');
// The sample password lives in one place: the seed script.
const { SAMPLE_PASSWORD } = require('../backend/src/seed');

// M6 documents end to end (MAG-73, FR-M6-01 … FR-M6-05): a parent uploads,
// lists, downloads and views documents of the demo child; a file of another
// type is rejected; the linked specialist sees the documents and the child
// never does. Each test uploads its own files with unique names, so the test
// does not depend on the seeded documents and repeated runs do not mix up.

const API = 'http://127.0.0.1:3001/api';

// Small files that start with the real bytes of each type.
const PDF = Buffer.from('%PDF-1.4\n% MAG e2e test document\n');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);

async function logIn(page, email) {
  await page.goto('/');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(SAMPLE_PASSWORD);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
}

async function openDocumentsPage(page) {
  await logIn(page, 'parent@mag.test');
  await page.getByRole('button', { name: 'Demo Child için dokümanlar' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Child – Dokümanlar' })).toBeVisible();
}

async function upload(page, file) {
  await page.getByLabel(/^Dosya/).setInputFiles(file);
  await page.getByRole('button', { name: 'Yükle' }).click();
}

// The table row of one document, found by its unique file name.
function documentRow(page, fileName) {
  return page.getByRole('row').filter({ hasText: fileName });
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

test.describe('M6: documents (MAG-73)', () => {
  test('a parent uploads a PDF, sees it in the list and downloads the same file', async ({
    page,
  }) => {
    const fileName = `E2E rapor ${Date.now()}.pdf`;

    // 1. Upload (FR-M6-01).
    await openDocumentsPage(page);
    await upload(page, { name: fileName, mimeType: 'application/pdf', buffer: PDF });
    await expect(page.getByRole('status')).toHaveText('Doküman yüklendi.');

    // 2. The list shows name, type and uploader (FR-M6-03).
    const row = documentRow(page, fileName);
    await expect(row).toContainText('PDF');
    await expect(row).toContainText('Demo Parent');

    // 3. Download keeps the original name and the exact content (FR-M6-04).
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      row.getByRole('button', { name: `${fileName} dosyasını indir` }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(fileName);
    expect(fs.readFileSync(await download.path()).equals(PDF)).toBe(true);
  });

  test('a parent views an image and the linked specialist can open it too', async ({
    page,
    request,
  }) => {
    const fileName = `E2E çizim ${Date.now()}.png`;

    await openDocumentsPage(page);
    await upload(page, { name: fileName, mimeType: 'image/png', buffer: PNG });
    await expect(documentRow(page, fileName)).toContainText('PNG');

    // View opens the file in a new tab (FR-M6-04).
    const [viewer] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('button', { name: `${fileName} dosyasını görüntüle` }).click(),
    ]);
    await expect(viewer).toHaveURL(/^blob:/);

    // The linked specialist sees the document and gets the file (FR-M6-03, FR-M6-04).
    // Flow 1 unlinks the demo specialist for a moment and links it again; it may
    // run at the same time, so this is retried until the link is back.
    const token = await apiToken(request, 'specialist@mag.test');
    const headers = { Authorization: `Bearer ${token}` };
    await expect(async () => {
      const childId = await demoChildId(request, token);
      const list = await request.get(`${API}/children/${childId}/documents`, { headers });
      expect(list.status()).toBe(200);
      const document = (await list.json()).find((item) => item.fileName === fileName);
      expect(document).toMatchObject({ mimeType: 'image/png', uploadedBy: { name: 'Demo Parent' } });

      const file = await request.get(
        `${API}/children/${childId}/documents/${document.id}/file`,
        { headers }
      );
      expect(file.status()).toBe(200);
      expect(file.headers()['content-type']).toBe('image/png');
      expect((await file.body()).equals(PNG)).toBe(true);
    }).toPass({ timeout: 15000 });
  });

  test('a file that is not a PDF, JPEG or PNG is rejected (FR-M6-02)', async ({
    page,
    request,
  }) => {
    const stamp = Date.now();
    const textName = `E2E notlar ${stamp}.txt`;
    const fakePdfName = `E2E sahte ${stamp}.pdf`;

    // The page stops a text file before sending it.
    await openDocumentsPage(page);
    await upload(page, { name: textName, mimeType: 'text/plain', buffer: Buffer.from('notes') });
    await expect(page.getByRole('alert')).toHaveText(
      'Yalnızca PDF, JPEG veya PNG dosyası yüklenebilir.'
    );

    // The backend checks the content, so a text file renamed to .pdf is rejected too.
    const token = await apiToken(request, 'parent@mag.test');
    const childId = await demoChildId(request, token);
    const res = await request.post(`${API}/children/${childId}/documents`, {
      headers: { Authorization: `Bearer ${token}` },
      multipart: {
        file: { name: fakePdfName, mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') },
      },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe('Only PDF, JPEG or PNG files are allowed');

    // Neither file is in the list.
    await page.reload();
    await page.getByRole('button', { name: 'Demo Child için dokümanlar' }).click();
    await expect(page.getByRole('heading', { name: 'Yüklenen dokümanlar' })).toBeVisible();
    await expect(page.getByText(textName)).toHaveCount(0);
    await expect(page.getByText(fakePdfName)).toHaveCount(0);
  });

  test('a child gets no documents page and every document request is rejected (FR-M6-05)', async ({
    page,
    request,
  }) => {
    await logIn(page, 'child@mag.test');
    await expect(page.getByRole('heading', { name: 'Hoş geldin!' })).toBeVisible();
    await expect(page.getByRole('button', { name: /doküman/i })).toHaveCount(0);

    const token = await apiToken(request, 'child@mag.test');
    const childId = await demoChildId(request, token);
    const headers = { Authorization: `Bearer ${token}` };
    const list = await request.get(`${API}/children/${childId}/documents`, { headers });
    const uploadRes = await request.post(`${API}/children/${childId}/documents`, {
      headers,
      multipart: { file: { name: 'mine.pdf', mimeType: 'application/pdf', buffer: PDF } },
    });
    expect(list.status()).toBe(403);
    expect(uploadRes.status()).toBe(403);
  });
});
