import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import WeeklyStatsCard from './WeeklyStatsCard.jsx';

const TOKEN = 'test-token';
const CHILD_ID = 7;
const WEEK = '2026-11-30';

const stats = {
  weekStart: WEEK,
  weekEnd: '2026-12-06',
  total: 5,
  done: 3,
  completionRate: 60,
  byArea: [
    { developmentArea: 'Language', total: 2, done: 1, completionRate: 50 },
    { developmentArea: 'Motor', total: 3, done: 2, completionRate: 67 },
  ],
};
const emptyStats = { ...stats, total: 0, done: 0, completionRate: null, byArea: [] };

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

function mockStats(answer = stats, status = 200) {
  const fetchMock = vi.fn(() => jsonResponse(answer, status));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderCard(props = {}) {
  return render(
    <WeeklyStatsCard
      token={TOKEN}
      childId={CHILD_ID}
      childName="Deniz"
      initialWeek={WEEK}
      {...props}
    />
  );
}

describe('WeeklyStatsCard', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  test('loads the statistics of the selected week with the token', async () => {
    const fetchMock = mockStats();
    renderCard();

    await screen.findByText('Tamamlanma oranı: %60 (3/5 görev)');
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/children/${CHILD_ID}/statistics/weekly?week=${WEEK}`,
      { method: 'GET', headers: { Authorization: `Bearer ${TOKEN}` }, body: undefined }
    );
  });

  test('the parent card shows the overall rate and a table by area (FR-M7-01, FR-M7-02)', async () => {
    mockStats();
    renderCard();

    expect(await screen.findByText('Tamamlanma oranı: %60 (3/5 görev)')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Deniz – Haftalık istatistik' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Haftalık tamamlanma oranı' }).value).toBe(60);

    const table = screen.getByRole('table', { name: 'Gelişim alanlarına göre' });
    const motorRow = within(table).getByText('Motor').closest('tr');
    expect(within(motorRow).getByText('2/3')).toBeTruthy();
    expect(within(motorRow).getByText('%67')).toBeTruthy();
  });

  test('the child widget uses simpler words and a list (FR-M7-05)', async () => {
    mockStats();
    renderCard({ variant: 'child' });

    expect(await screen.findByText('Bu hafta 5 görevinden 3 tanesini tamamladın!')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Bu haftaki ilerlemem' })).toBeTruthy();
    expect(screen.getByText('Language: 1/2')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  test('moves to the previous and next week (FR-M7-06)', async () => {
    const fetchMock = mockStats();
    renderCard();
    await screen.findByText('2026-11-30 – 2026-12-06');

    fireEvent.click(screen.getByRole('button', { name: 'Önceki hafta' }));
    expect(await screen.findByText('2026-11-23 – 2026-11-29')).toBeTruthy();
    expect(fetchMock).toHaveBeenLastCalledWith(
      `/api/children/${CHILD_ID}/statistics/weekly?week=2026-11-23`,
      expect.anything()
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sonraki hafta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki hafta' }));
    expect(await screen.findByText('2026-12-07 – 2026-12-13')).toBeTruthy();
    expect(fetchMock).toHaveBeenLastCalledWith(
      `/api/children/${CHILD_ID}/statistics/weekly?week=2026-12-07`,
      expect.anything()
    );
  });

  test('shows a message for a week without tasks', async () => {
    mockStats(emptyStats);
    renderCard();

    expect(await screen.findByText('Bu hafta görev yok.')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  test('labels tasks without an area as "Diğer"', async () => {
    mockStats({
      ...stats,
      total: 1,
      done: 1,
      completionRate: 100,
      byArea: [{ developmentArea: null, total: 1, done: 1, completionRate: 100 }],
    });
    renderCard();

    expect(await screen.findByText('Diğer')).toBeTruthy();
  });

  test('shows an error when access is denied', async () => {
    mockStats({ error: 'No access to this child' }, 403);
    renderCard();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Bu çocuğun istatistiklerine erişim iznin yok.'
    );
  });

  test('shows a general error when the server fails', async () => {
    mockStats({}, 500);
    renderCard();

    expect((await screen.findByRole('alert')).textContent).toBe('İstatistikler yüklenemedi.');
  });
});
