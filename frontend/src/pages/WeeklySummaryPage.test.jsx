import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import WeeklySummaryPage from './WeeklySummaryPage.jsx';

const TOKEN = 'test-token';
const CHILD_ID = 7;
const WEEK = '2026-11-30';

const summary = {
  weekStart: '2026-11-30',
  weekEnd: '2026-12-06',
  audience: 'parent',
  label: 'AI-generated',
  provider: 'gemini',
  summary: 'Okuma görevi tamamlandı [T1]. Seansta kısa cümleler kurdu [E5]. Bilinmeyen [T99].',
  generatedAt: '2026-12-06T12:00:00.000Z',
  sources: {
    tasks: [{ id: 1, title: 'Read a book', dueDate: '2026-12-01', status: 'done' }],
    entries: [{ id: 5, title: 'Speech session', entryDate: '2026-12-03' }],
  },
};

function mockApi(answers) {
  const queue = [...answers];
  const fetchMock = vi.fn(() => {
    const { body, status = 200 } = queue.shift();
    return Promise.resolve({
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(body),
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage(props = {}) {
  return render(
    <WeeklySummaryPage
      token={TOKEN}
      childId={CHILD_ID}
      childName="Deniz"
      initialWeek={WEEK}
      {...props}
    />
  );
}

function createSummary() {
  fireEvent.click(screen.getByRole('button', { name: 'Özeti oluştur' }));
}

describe('WeeklySummaryPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  test('asks for the summary only when the reader clicks the button (FR-M8-01)', async () => {
    const fetchMock = mockApi([{ body: summary }]);
    renderPage();

    expect(screen.getByRole('heading', { name: 'Deniz – Haftalık özet' })).toBeTruthy();
    expect(screen.getByText('2026-11-30 – 2026-12-06')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();

    createSummary();

    await screen.findByRole('region', { name: 'Yapay zeka özeti' });
    expect(fetchMock).toHaveBeenCalledWith(`/api/children/${CHILD_ID}/summary?week=${WEEK}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${TOKEN}` },
      body: undefined,
    });
  });

  test('shows the AI-generated label and that the summary is only a suggestion (FR-M8-03, FR-M8-06)', async () => {
    mockApi([{ body: summary }]);
    renderPage();
    createSummary();

    const card = await screen.findByRole('region', { name: 'Yapay zeka özeti' });
    expect(within(card).getByText('Yapay zeka tarafından üretildi (AI-generated)')).toBeTruthy();
    expect(within(card).getByText(/Bu özet yalnızca bir öneridir/)).toBeTruthy();
    expect(within(card).queryByText(/Deneme modu/)).toBeNull();
  });

  test('links the cited records to the source list (FR-M8-04)', async () => {
    mockApi([{ body: summary }]);
    renderPage();
    createSummary();

    const taskLink = await screen.findByRole('link', { name: '[T1]' });
    const entryLink = screen.getByRole('link', { name: '[E5]' });
    expect(taskLink.getAttribute('href')).toBe('#summary-source-T1');
    expect(entryLink.getAttribute('href')).toBe('#summary-source-E5');
    expect(document.getElementById('summary-source-T1').textContent).toContain('Read a book');
    expect(document.getElementById('summary-source-E5').textContent).toContain('Speech session');
    // An id that is not one of the sources stays plain text.
    expect(screen.queryByRole('link', { name: '[T99]' })).toBeNull();
    expect(screen.getByText(/Bilinmeyen \[T99\]/)).toBeTruthy();
  });

  test('opens the tasks or entries page of the sources (FR-M8-04)', async () => {
    mockApi([{ body: summary }]);
    const onOpenRecords = vi.fn();
    renderPage({ onOpenRecords });
    createSummary();

    fireEvent.click(await screen.findByRole('button', { name: 'Görevler sayfasını aç' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gözlem kayıtları sayfasını aç' }));

    expect(onOpenRecords.mock.calls).toEqual([['tasks'], ['entries']]);
  });

  test('says when the mock AI made the summary', async () => {
    mockApi([{ body: { ...summary, provider: 'mock' } }]);
    renderPage();
    createSummary();

    expect(await screen.findByText(/Deneme modu/)).toBeTruthy();
  });

  test('says when the week has nothing to summarise', async () => {
    mockApi([{ body: { ...summary, summary: null, sources: { tasks: [], entries: [] } } }]);
    renderPage();
    createSummary();

    expect(
      await screen.findByText('Bu hafta için özetlenecek görev veya gözlem kaydı yok.')
    ).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Yapay zeka özeti' })).toBeNull();
  });

  test('shows an error when the AI service fails or access is denied', async () => {
    mockApi([
      { status: 502, body: { error: 'The AI summary could not be created.' } },
      { status: 403, body: { error: 'No access to this child' } },
    ]);
    renderPage();

    createSummary();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Yapay zeka özeti şu anda oluşturulamadı. Lütfen daha sonra tekrar dene.'
    );
    createSummary();
    await vi.waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('Bu çocuğun özetine erişim iznin yok.')
    );
  });

  test('moving to another week clears the summary and asks for the new week', async () => {
    const fetchMock = mockApi([{ body: summary }, { body: { ...summary, weekStart: '2026-11-23' } }]);
    renderPage();
    createSummary();
    await screen.findByRole('region', { name: 'Yapay zeka özeti' });

    fireEvent.click(screen.getByRole('button', { name: 'Önceki hafta' }));

    expect(screen.queryByRole('region', { name: 'Yapay zeka özeti' })).toBeNull();
    expect(screen.getByText('2026-11-23 – 2026-11-29')).toBeTruthy();
    createSummary();
    await screen.findByRole('region', { name: 'Yapay zeka özeti' });
    expect(fetchMock).toHaveBeenLastCalledWith(
      `/api/children/${CHILD_ID}/summary?week=2026-11-23`,
      expect.anything()
    );
  });
});
