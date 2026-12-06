import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import DocumentsPage from './DocumentsPage.jsx';

const TOKEN = 'test-token';
const CHILD_ID = 7;

// Midday in UTC, so the shown date is the same in every time zone used by the team and CI.
const report = {
  id: 1,
  childId: CHILD_ID,
  fileName: 'Gelişim raporu.pdf',
  mimeType: 'application/pdf',
  uploadedAt: '2026-12-01 12:00:00',
  uploadedBy: { id: 1, name: 'Demo Parent' },
};
const drawing = {
  id: 2,
  childId: CHILD_ID,
  fileName: 'drawing.png',
  mimeType: 'image/png',
  uploadedAt: '2026-11-28 12:00:00',
  uploadedBy: { id: 2, name: 'Dr. Can' },
};

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    blob: () => Promise.resolve(new Blob(['%PDF-1.4'], { type: 'application/pdf' })),
  });
}

// Answers the list, the upload (POST) and the file request like the backend.
function mockApi({ list = [report, drawing], listStatus = 200, upload, fileStatus = 200 } = {}) {
  const fetchMock = vi.fn((url, options = {}) => {
    if (url.endsWith('/file')) {
      return jsonResponse({ error: 'Document not found' }, fileStatus);
    }
    if (options.method === 'POST') {
      return jsonResponse(upload.body, upload.status ?? 201);
    }
    return jsonResponse(list, listStatus);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage() {
  return render(<DocumentsPage token={TOKEN} childId={CHILD_ID} childName="Deniz" />);
}

function chooseFile(file) {
  fireEvent.change(screen.getByLabelText(/^Dosya/), { target: { files: [file] } });
}

describe('DocumentsPage', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:document'),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('lists the documents with name, type, uploader and date (FR-M6-03)', async () => {
    const fetchMock = mockApi();
    renderPage();

    const row = (await screen.findByText('Gelişim raporu.pdf')).closest('tr');
    expect(within(row).getByText('PDF')).toBeTruthy();
    expect(within(row).getByText('Demo Parent')).toBeTruthy();
    expect(within(row).getByText('01.12.2026')).toBeTruthy();
    expect(screen.getByText('drawing.png').closest('tr').textContent).toContain('PNG');
    expect(screen.getByRole('heading', { name: 'Deniz – Dokümanlar' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(`/api/children/${CHILD_ID}/documents`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${TOKEN}` },
      body: undefined,
    });
  });

  test('shows a message when there are no documents', async () => {
    mockApi({ list: [] });
    renderPage();

    expect(await screen.findByText('Henüz doküman yok.')).toBeTruthy();
  });

  test('shows an error when the user may not see the documents (FR-M6-05)', async () => {
    mockApi({ list: { error: 'Not allowed for this role' }, listStatus: 403 });
    renderPage();

    expect((await screen.findByRole('alert')).textContent).toBe('Bu işlem için iznin yok.');
  });

  test('uploads a PDF and shows it first in the list (FR-M6-01)', async () => {
    const created = { ...report, id: 3, fileName: 'new.pdf', uploadedAt: '2026-12-06 12:00:00' };
    const fetchMock = mockApi({ upload: { body: created } });
    renderPage();
    await screen.findByText('Gelişim raporu.pdf');

    const file = new File(['%PDF-1.4'], 'new.pdf', { type: 'application/pdf' });
    chooseFile(file);
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }));

    expect((await screen.findByRole('status')).textContent).toBe('Doküman yüklendi.');
    const rows = screen.getAllByRole('row');
    expect(rows[1].textContent).toContain('new.pdf');

    const [url, options] = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(url).toBe(`/api/children/${CHILD_ID}/documents`);
    expect(options.headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
    expect(options.body.get('file')).toBe(file);
  });

  test('rejects a file that is not a PDF, JPEG or PNG before sending it (FR-M6-02)', async () => {
    const fetchMock = mockApi();
    renderPage();
    await screen.findByText('Gelişim raporu.pdf');

    chooseFile(new File(['hello'], 'notes.txt', { type: 'text/plain' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Yalnızca PDF, JPEG veya PNG dosyası yüklenebilir.'
    );
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  test('clears the success message when another file is chosen', async () => {
    mockApi({ upload: { body: { ...report, id: 3 } } });
    renderPage();
    await screen.findByText('Gelişim raporu.pdf');

    chooseFile(new File(['%PDF-1.4'], 'new.pdf', { type: 'application/pdf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }));
    await screen.findByRole('status');
    chooseFile(new File(['hello'], 'notes.txt', { type: 'text/plain' }));

    expect(screen.queryByRole('status')).toBeNull();
  });

  test('asks for a file when none is chosen', async () => {
    mockApi();
    renderPage();
    await screen.findByText('Gelişim raporu.pdf');

    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Lütfen bir dosya seç.');
  });

  test('shows the backend error when it rejects the file type (FR-M6-02)', async () => {
    mockApi({
      upload: { status: 400, body: { error: 'Only PDF, JPEG or PNG files are allowed' } },
    });
    renderPage();
    await screen.findByText('Gelişim raporu.pdf');

    // The name looks right, but the content is checked on the backend.
    chooseFile(new File(['not a pdf'], 'fake.pdf', { type: 'application/pdf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Yalnızca PDF, JPEG veya PNG dosyası yüklenebilir.'
    );
  });

  test('rejects a file larger than 10 MB', async () => {
    mockApi();
    renderPage();
    await screen.findByText('Gelişim raporu.pdf');

    const big = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(big, 'size', { value: 10 * 1024 * 1024 + 1 });
    chooseFile(big);
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Dosya en fazla 10 MB olabilir.');
  });

  test('opens a document in a new tab (FR-M6-04)', async () => {
    const fetchMock = mockApi();
    const viewer = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(viewer);
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Gelişim raporu.pdf dosyasını görüntüle' })
    );

    await vi.waitFor(() => expect(viewer.location.href).toBe('blob:document'));
    expect(fetchMock).toHaveBeenCalledWith(`/api/children/${CHILD_ID}/documents/1/file`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
  });

  test('downloads a document with its original name (FR-M6-04)', async () => {
    mockApi();
    const clicked = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      clicked.push({ href: this.href, download: this.download });
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'drawing.png dosyasını indir' }));

    await vi.waitFor(() => expect(clicked).toEqual([{ href: 'blob:document', download: 'drawing.png' }]));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:document');
  });

  test('shows an error and closes the new tab when the file cannot be loaded', async () => {
    mockApi({ fileStatus: 404 });
    const viewer = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(viewer);
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Gelişim raporu.pdf dosyasını görüntüle' })
    );

    expect((await screen.findByRole('alert')).textContent).toBe('Dosya açılamadı.');
    expect(viewer.close).toHaveBeenCalled();
  });
});
