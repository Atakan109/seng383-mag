import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App.jsx';

const parentLogin = {
  token: 'parent-token',
  user: { id: 1, name: 'Demo Parent', email: 'parent@mag.test', role: 'parent' },
};

const emptyStats = { total: 0, done: 0, completionRate: null, byArea: [] };

function weekStats(done, total) {
  const completionRate = total === 0 ? null : Math.round((done / total) * 100);
  return {
    total,
    done,
    completionRate,
    byArea: [{ developmentArea: 'Language', total, done, completionRate }],
  };
}

// Answers fetch calls by URL, like the backend would.
function mockApi({
  login = { status: 200, body: parentLogin },
  children = { status: 200, body: [] },
  tasks = { status: 200, body: [] },
  stats = { status: 200, body: emptyStats },
} = {}) {
  const fetchMock = vi.fn((url) => {
    let answer = children;
    if (url === '/api/auth/login') {
      answer = login;
    } else if (url.endsWith('/tasks')) {
      answer = tasks;
    } else if (url.includes('/statistics/weekly')) {
      answer = stats;
    }
    return Promise.resolve({
      ok: answer.status >= 200 && answer.status < 300,
      status: answer.status,
      json: () => Promise.resolve(answer.body),
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function fillAndSubmit(email, password) {
  fireEvent.change(screen.getByLabelText('E-posta'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Şifre'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Giriş yap' }));
}

function saveLogin(session) {
  localStorage.setItem('mag-session', JSON.stringify(session));
}

describe('Login and role-based home', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  test('shows the login page when nobody is logged in', () => {
    mockApi();

    render(<App />);

    expect(screen.getByRole('heading', { name: 'Giriş yap' })).toBeTruthy();
  });

  test('logs in, sends email and password, and shows the parent home page', async () => {
    const fetchMock = mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] } });

    render(<App />);
    fillAndSubmit(' parent@mag.test ', 'secret');

    expect(await screen.findByText('Merhaba, Demo Parent (Veli)')).toBeTruthy();
    expect(await screen.findByText('Demo Child')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Çocuklarım' })).toBeTruthy();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      email: 'parent@mag.test',
      password: 'secret',
    });
  });

  test('sends the token when loading the children', async () => {
    const fetchMock = mockApi();

    render(<App />);
    fillAndSubmit('parent@mag.test', 'secret');

    await screen.findByText('Henüz çocuk yok.');
    expect(fetchMock).toHaveBeenCalledWith('/api/children', {
      headers: { Authorization: 'Bearer parent-token' },
    });
  });

  test('shows an error and stays on the login page with a wrong password (FR-M1-02)', async () => {
    mockApi({ login: { status: 401, body: { error: 'Wrong email or password' } } });

    render(<App />);
    fillAndSubmit('parent@mag.test', 'wrong');

    expect((await screen.findByRole('alert')).textContent).toBe('E-posta veya şifre hatalı.');
    expect(screen.getByRole('heading', { name: 'Giriş yap' })).toBeTruthy();
  });

  test('shows an error when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    render(<App />);
    fillAndSubmit('parent@mag.test', 'secret');

    expect((await screen.findByRole('alert')).textContent).toBe('Sunucuya bağlanılamadı.');
  });

  test('keeps the user logged in after a page refresh', async () => {
    mockApi();
    saveLogin(parentLogin);

    render(<App />);

    expect(await screen.findByText('Merhaba, Demo Parent (Veli)')).toBeTruthy();
  });

  test('logs out and goes back to the login page (FR-M1-06)', async () => {
    mockApi();
    saveLogin(parentLogin);

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Çıkış yap' }));

    expect(screen.getByRole('heading', { name: 'Giriş yap' })).toBeTruthy();
    expect(localStorage.getItem('mag-session')).toBeNull();
  });

  test('goes back to the login page when the token is no longer valid', async () => {
    mockApi({ children: { status: 401, body: { error: 'Invalid or expired token' } } });
    saveLogin(parentLogin);

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Giriş yap' })).toBeTruthy();
  });

  test('a specialist sees the linked children with the specialist type (FR-M1-05)', async () => {
    mockApi({
      children: { status: 200, body: [{ id: 3, name: 'Demo Child', specialistType: 'Speech therapist' }] },
    });
    saveLogin({ token: 't', user: { id: 2, name: 'Demo Specialist', role: 'specialist' } });

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Bağlı olduğum çocuklar' })).toBeTruthy();
    expect(screen.getByText('Demo Child – Speech therapist')).toBeTruthy();
  });

  test('a child sees the child home page, not a list of children (FR-M1-05)', async () => {
    mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] } });
    saveLogin({ token: 't', user: { id: 3, name: 'Demo Child', role: 'child' } });

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Hoş geldin!' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Çocuklarım' })).toBeNull();
  });

  test('shows an error when the children cannot be loaded', async () => {
    mockApi({ children: { status: 500, body: {} } });
    saveLogin(parentLogin);

    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toBe('Bilgiler yüklenemedi.');
  });
});

describe('Opening the task pages from the home page (M4)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  test('a parent opens the tasks of a child and goes back home', async () => {
    const fetchMock = mockApi({
      children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] },
      tasks: {
        status: 200,
        body: [{ id: 7, title: 'Read a book', status: 'pending', assignedBy: { id: 1 } }],
      },
    });
    saveLogin(parentLogin);

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Demo Child için görevler' }));

    expect(await screen.findByRole('heading', { name: 'Görevler' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Görev ata' })).toBeTruthy();
    expect(await screen.findByText('Read a book')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/children/3/tasks', expect.anything());

    fireEvent.click(screen.getByRole('button', { name: 'Ana sayfaya dön' }));

    expect(await screen.findByRole('heading', { name: 'Çocuklarım' })).toBeTruthy();
  });

  test('a specialist can open the tasks page of a linked child', async () => {
    mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child', specialistType: 'Speech therapist' }] } });
    saveLogin({ token: 't', user: { id: 2, name: 'Demo Specialist', role: 'specialist' } });

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Demo Child için görevler' }));

    expect(await screen.findByRole('heading', { name: 'Görev ata' })).toBeTruthy();
  });

  test('a child opens its own tasks without the assign form', async () => {
    const fetchMock = mockApi({
      children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] },
      tasks: { status: 200, body: [{ id: 7, title: 'Read a book', status: 'pending' }] },
    });
    saveLogin({ token: 't', user: { id: 3, name: 'Demo Child', role: 'child' } });

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Görevlerim' }));

    expect(await screen.findByRole('heading', { name: 'Görevlerim' })).toBeTruthy();
    expect(await screen.findByText('Read a book')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Görev ata' })).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('/api/children/3/tasks', expect.anything());
  });
});

describe('Opening the specialists page from the home page (M2)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  test('a parent opens the specialists page of a child (FR-M2-03)', async () => {
    const fetchMock = mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] } });
    saveLogin(parentLogin);

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Demo Child için uzmanlar' }));

    expect(await screen.findByRole('heading', { name: 'Demo Child – Uzmanlar' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/children/3/specialists', expect.anything());
  });

  test('a specialist does not see the specialists button', async () => {
    mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child', specialistType: 'Speech therapist' }] } });
    saveLogin({ token: 't', user: { id: 2, name: 'Demo Specialist', role: 'specialist' } });

    render(<App />);

    expect(await screen.findByRole('button', { name: 'Demo Child için görevler' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Demo Child için uzmanlar' })).toBeNull();
  });

  test('a parent opens the observation entries of a child (FR-M5-05)', async () => {
    const fetchMock = mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] } });
    saveLogin(parentLogin);

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Demo Child için gözlem kayıtları' }));

    expect(
      await screen.findByRole('heading', { name: 'Demo Child – Gözlem kayıtları' })
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/children/3/entries', expect.anything());
  });

  test('a specialist can open the observation entries of a linked child', async () => {
    mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child', specialistType: 'Speech therapist' }] } });
    saveLogin({ token: 't', user: { id: 2, name: 'Demo Specialist', role: 'specialist' } });

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Demo Child için gözlem kayıtları' }));

    expect(await screen.findByRole('heading', { name: 'Yeni kayıt' })).toBeTruthy();
  });

  test('a child does not get a way to open observation entries (FR-M5-06)', async () => {
    mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] } });
    saveLogin({ token: 't', user: { id: 3, name: 'Demo Child', role: 'child' } });

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Hoş geldin!' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /gözlem kayıtları/i })).toBeNull();
  });

  test('a parent opens the documents of a child (FR-M6-03)', async () => {
    const fetchMock = mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] } });
    saveLogin(parentLogin);

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Demo Child için dokümanlar' }));

    expect(await screen.findByRole('heading', { name: 'Demo Child – Dokümanlar' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/children/3/documents', expect.anything());
  });

  test('a child does not get a way to open documents (FR-M6-05)', async () => {
    mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] } });
    saveLogin({ token: 't', user: { id: 3, name: 'Demo Child', role: 'child' } });

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Hoş geldin!' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /dokümanlar/i })).toBeNull();
  });

  test('a specialist opens the weekly AI summary of a linked child (FR-M8-01)', async () => {
    mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child', specialistType: 'Speech therapist' }] } });
    saveLogin({ token: 't', user: { id: 2, name: 'Demo Specialist', role: 'specialist' } });

    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Demo Child için haftalık özet' }));

    expect(await screen.findByRole('heading', { name: 'Demo Child – Haftalık özet' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Özeti oluştur' })).toBeTruthy();
  });

  test('a child does not get a way to open the AI summary (FR-M8-07)', async () => {
    mockApi({ children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] } });
    saveLogin({ token: 't', user: { id: 3, name: 'Demo Child', role: 'child' } });

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Hoş geldin!' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /özet/i })).toBeNull();
  });
});

describe('Weekly statistics on the home pages (M7)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  test('the parent home page shows the weekly statistics of each child (FR-M7-03)', async () => {
    const fetchMock = mockApi({
      children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] },
      stats: { status: 200, body: weekStats(3, 5) },
    });
    saveLogin(parentLogin);

    render(<App />);

    expect(await screen.findByText('Tamamlanma oranı: %60 (3/5 görev)')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Demo Child – Haftalık istatistik' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/^\/api\/children\/3\/statistics\/weekly\?week=\d{4}-\d{2}-\d{2}$/),
      expect.anything()
    );
  });

  test('the child home page shows the weekly progress (FR-M7-05)', async () => {
    mockApi({
      children: { status: 200, body: [{ id: 3, name: 'Demo Child' }] },
      stats: { status: 200, body: weekStats(1, 4) },
    });
    saveLogin({ token: 't', user: { id: 3, name: 'Demo Child', role: 'child' } });

    render(<App />);

    expect(await screen.findByText('Bu hafta 4 görevinden 1 tanesini tamamladın!')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Bu haftaki ilerlemem' })).toBeTruthy();
  });

  test('the specialist home page has no statistics card', async () => {
    const fetchMock = mockApi({
      children: { status: 200, body: [{ id: 3, name: 'Demo Child', specialistType: 'Speech therapist' }] },
    });
    saveLogin({ token: 't', user: { id: 2, name: 'Demo Specialist', role: 'specialist' } });

    render(<App />);

    await screen.findByRole('button', { name: 'Demo Child için görevler' });
    expect(screen.queryByRole('heading', { name: /Haftalık istatistik/ })).toBeNull();
    expect(fetchMock.mock.calls.some(([url]) => url.includes('/statistics/'))).toBe(false);
  });

  test('the child progress is updated after marking a task as done (FR-M7-04)', async () => {
    let taskDone = false;
    const fetchMock = vi.fn((url, options = {}) => {
      let body = [{ id: 3, name: 'Demo Child' }];
      if (url.includes('/statistics/weekly')) {
        body = weekStats(taskDone ? 1 : 0, 1);
      } else if (url.endsWith('/tasks/7') && options.method === 'PATCH') {
        taskDone = true;
        body = { id: 7, title: 'Read a book', status: 'done' };
      } else if (url.endsWith('/tasks')) {
        body = [{ id: 7, title: 'Read a book', status: taskDone ? 'done' : 'pending' }];
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
    });
    vi.stubGlobal('fetch', fetchMock);
    saveLogin({ token: 't', user: { id: 3, name: 'Demo Child', role: 'child' } });

    render(<App />);
    expect(await screen.findByText('Bu hafta 1 görevinden 0 tanesini tamamladın!')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Görevlerim' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Read a book görevini tamamlandı olarak işaretle' })
    );
    await screen.findByText('Tamamlandı');
    fireEvent.click(screen.getByRole('button', { name: 'Ana sayfaya dön' }));

    expect(await screen.findByText('Bu hafta 1 görevinden 1 tanesini tamamladın!')).toBeTruthy();
  });
});
