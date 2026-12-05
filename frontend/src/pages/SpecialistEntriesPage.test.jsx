import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import SpecialistEntriesPage from './SpecialistEntriesPage.jsx';

const TOKEN = 'test-token';
const CHILD_ID = 7;
const ME = 2;
const OTHER_SPECIALIST = 5;

const myEntry = {
  id: 1,
  childId: CHILD_ID,
  entryDate: '2026-12-01',
  entryType: 'session',
  developmentArea: 'Language',
  title: 'Speech session',
  notes: 'Used two-word sentences.',
  edited: false,
  specialist: { id: ME, name: 'Dr. Can' },
};
const editedEntry = {
  id: 2,
  childId: CHILD_ID,
  entryDate: '2026-11-28',
  entryType: 'observation',
  developmentArea: 'Social',
  title: 'Group play',
  notes: 'Shared toys with peers.',
  edited: true,
  specialist: { id: OTHER_SPECIALIST, name: 'Dr. Elif' },
};

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

// Answers GET with the list and POST/PUT with the given answer.
function mockApi({ list = [myEntry, editedEntry], listStatus = 200, save } = {}) {
  const fetchMock = vi.fn((url, options = {}) => {
    if (!options.method || options.method === 'GET') {
      return jsonResponse(list, listStatus);
    }
    return jsonResponse(save.body, save.status ?? 200);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage({ role = 'specialist', userId = ME } = {}) {
  return render(
    <SpecialistEntriesPage
      token={TOKEN}
      childId={CHILD_ID}
      childName="Deniz"
      userId={userId}
      role={role}
    />
  );
}

describe('SpecialistEntriesPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  test('lists the entries with their details (FR-M5-05)', async () => {
    const fetchMock = mockApi();
    renderPage({ role: 'parent', userId: 1 });

    const entry = await screen.findByRole('article', { name: 'Speech session' });
    expect(within(entry).getByText('Used two-word sentences.')).toBeTruthy();
    expect(within(entry).getByText(/2026-12-01 · Seans notu · Language · Dr\. Can/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Deniz – Gözlem kayıtları' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(`/api/children/${CHILD_ID}/entries`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${TOKEN}` },
      body: undefined,
    });
  });

  test('shows the edited label only on edited entries (FR-M5-04)', async () => {
    mockApi();
    renderPage({ role: 'parent', userId: 1 });

    const edited = await screen.findByRole('article', { name: 'Group play' });
    const notEdited = screen.getByRole('article', { name: 'Speech session' });
    expect(within(edited).getByText('(Düzenlendi)')).toBeTruthy();
    expect(within(notEdited).queryByText('(Düzenlendi)')).toBeNull();
  });

  test('the parent sees no form and no edit buttons', async () => {
    mockApi();
    renderPage({ role: 'parent', userId: 1 });

    await screen.findByRole('article', { name: 'Speech session' });
    expect(screen.queryByRole('heading', { name: 'Yeni kayıt' })).toBeNull();
    expect(screen.queryByRole('button', { name: /düzenle/i })).toBeNull();
  });

  test('a specialist can edit only their own entries (FR-M5-03)', async () => {
    mockApi();
    renderPage();

    await screen.findByRole('article', { name: 'Speech session' });
    expect(screen.getByRole('button', { name: 'Speech session kaydını düzenle' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Group play kaydını düzenle' })).toBeNull();
  });

  test('shows a message when there are no entries', async () => {
    mockApi({ list: [] });
    renderPage();

    expect(await screen.findByText('Henüz kayıt yok.')).toBeTruthy();
  });

  test('shows an error when access is denied', async () => {
    mockApi({ list: { error: 'No access to this child' }, listStatus: 403 });
    renderPage();

    expect((await screen.findByRole('alert')).textContent).toBe('Bu işlem için iznin yok.');
  });

  test('a specialist adds an entry and it appears at the top (FR-M5-01)', async () => {
    const created = {
      ...myEntry,
      id: 3,
      entryDate: '2026-12-03',
      title: 'Reading check',
      notes: 'Read a short story aloud.',
    };
    const fetchMock = mockApi({ save: { status: 201, body: created } });
    renderPage();
    await screen.findByRole('article', { name: 'Speech session' });

    fireEvent.change(screen.getByLabelText('Tarih', { selector: '#new-entry-date' }), {
      target: { value: '2026-12-03' },
    });
    fireEvent.change(screen.getByLabelText('Başlık', { selector: '#new-entry-title' }), {
      target: { value: 'Reading check' },
    });
    fireEvent.change(screen.getByLabelText('Notlar', { selector: '#new-entry-notes' }), {
      target: { value: 'Read a short story aloud.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydı ekle' }));

    expect((await screen.findByRole('status')).textContent).toBe('Kayıt eklendi.');
    const titles = screen.getAllByRole('article').map((item) => item.getAttribute('aria-label'));
    expect(titles).toEqual(['Reading check', 'Speech session', 'Group play']);

    const [url, options] = fetchMock.mock.calls.at(-1);
    expect(url).toBe(`/api/children/${CHILD_ID}/entries`);
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({
      entryDate: '2026-12-03',
      entryType: 'observation',
      developmentArea: '',
      title: 'Reading check',
      notes: 'Read a short story aloud.',
    });
  });

  test('a specialist edits their entry and the edited label appears (FR-M5-03, FR-M5-04)', async () => {
    const updated = { ...myEntry, notes: 'Used three-word sentences.', edited: true };
    const fetchMock = mockApi({ save: { status: 200, body: updated } });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Speech session kaydını düzenle' }));
    const entry = screen.getByRole('article', { name: 'Speech session' });
    fireEvent.change(within(entry).getByLabelText('Notlar'), {
      target: { value: 'Used three-word sentences.' },
    });
    fireEvent.click(within(entry).getByRole('button', { name: 'Değişiklikleri kaydet' }));

    expect((await screen.findByRole('status')).textContent).toBe('Kayıt güncellendi.');
    const saved = screen.getByRole('article', { name: 'Speech session' });
    expect(within(saved).getByText('Used three-word sentences.')).toBeTruthy();
    expect(within(saved).getByText('(Düzenlendi)')).toBeTruthy();

    const [url, options] = fetchMock.mock.calls.at(-1);
    expect(url).toBe(`/api/children/${CHILD_ID}/entries/${myEntry.id}`);
    expect(options.method).toBe('PUT');
  });

  test('cancelling an edit keeps the entry unchanged', async () => {
    const fetchMock = mockApi();
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Speech session kaydını düzenle' }));
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));

    expect(screen.getByText('Used two-word sentences.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
