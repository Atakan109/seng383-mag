import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import SpecialistsPage from './SpecialistsPage.jsx';

const TOKEN = 'test-token';
const CHILD_ID = 7;

const linkedSpecialist = {
  id: 2,
  name: 'Demo Specialist',
  email: 'specialist@mag.test',
  specialistType: 'Speech therapist',
};

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

// Answers the list request with `list`, and every other request with `answer`.
function mockApi(list, answer) {
  const fetchMock = vi.fn((url, options) =>
    options?.method === 'GET' ? jsonResponse(list.body, list.status) : answer()
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage() {
  return render(<SpecialistsPage token={TOKEN} childId={CHILD_ID} childName="Demo Child" />);
}

function fillAndSubmit(email, specialistType) {
  fireEvent.change(screen.getByLabelText('Uzmanın e-postası'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Uzmanlık türü'), { target: { value: specialistType } });
  fireEvent.click(screen.getByRole('button', { name: 'Uzmanı bağla' }));
}

describe('SpecialistsPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  test('lists the linked specialists with name, email and type (FR-M2-03)', async () => {
    const fetchMock = mockApi({ status: 200, body: [linkedSpecialist] });

    renderPage();

    const row = (await screen.findByText('Demo Specialist')).closest('tr');
    expect(within(row).getByText('specialist@mag.test')).toBeTruthy();
    expect(within(row).getByText('Speech therapist')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Demo Child – Uzmanlar' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/children/7/specialists', {
      method: 'GET',
      headers: { Authorization: `Bearer ${TOKEN}` },
      body: undefined,
    });
  });

  test('shows a message when no specialist is linked yet', async () => {
    mockApi({ status: 200, body: [] });

    renderPage();

    expect(await screen.findByText('Henüz bağlı uzman yok.')).toBeTruthy();
  });

  test('links a specialist by email and type (FR-M2-01)', async () => {
    const fetchMock = mockApi({ status: 200, body: [] }, () => jsonResponse(linkedSpecialist, 201));

    renderPage();
    await screen.findByText('Henüz bağlı uzman yok.');
    fillAndSubmit(' specialist@mag.test ', 'Speech therapist');

    expect(await screen.findByText('Demo Specialist bağlandı.')).toBeTruthy();
    expect(screen.getByText('specialist@mag.test')).toBeTruthy();
    const [url, options] = fetchMock.mock.calls[1];
    expect(url).toBe('/api/children/7/specialists');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({
      email: 'specialist@mag.test',
      specialistType: 'Speech therapist',
    });
  });

  test('asks for both fields before sending', async () => {
    const fetchMock = mockApi({ status: 200, body: [] });

    renderPage();
    await screen.findByText('Henüz bağlı uzman yok.');
    fillAndSubmit('specialist@mag.test', '  ');

    expect(screen.getByRole('alert').textContent).toBe('E-posta ve uzmanlık türü zorunludur.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('shows an error when the email is not a registered specialist (FR-M2-02)', async () => {
    mockApi({ status: 200, body: [] }, () =>
      jsonResponse({ error: 'No registered specialist with this email' }, 404)
    );

    renderPage();
    await screen.findByText('Henüz bağlı uzman yok.');
    fillAndSubmit('nobody@mag.test', 'Speech therapist');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Bu e-posta kayıtlı bir uzmana ait değil.'
    );
  });

  test('shows an error when the specialist is already linked', async () => {
    mockApi({ status: 200, body: [linkedSpecialist] }, () =>
      jsonResponse({ error: 'already linked' }, 409)
    );

    renderPage();
    await screen.findByText('Demo Specialist');
    fillAndSubmit('specialist@mag.test', 'Speech therapist');

    expect((await screen.findByRole('alert')).textContent).toBe('Bu uzman zaten bu çocuğa bağlı.');
  });

  test('unlinks a specialist only after the confirmation step (FR-M2-04)', async () => {
    const fetchMock = mockApi({ status: 200, body: [linkedSpecialist] }, () =>
      Promise.resolve({ ok: true, status: 204, json: () => Promise.reject(new Error('no body')) })
    );

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Demo Specialist bağlantısını kaldır' }));

    // Nothing is sent before the parent confirms.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Evet, kaldır' }));

    expect(await screen.findByText('Henüz bağlı uzman yok.')).toBeTruthy();
    const [url, options] = fetchMock.mock.calls[1];
    expect(url).toBe('/api/children/7/specialists/2');
    expect(options.method).toBe('DELETE');
  });

  test('keeps the specialist when the parent cancels', async () => {
    const fetchMock = mockApi({ status: 200, body: [linkedSpecialist] });

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Demo Specialist bağlantısını kaldır' }));
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));

    expect(screen.getByText('Demo Specialist')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Evet, kaldır' })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('shows an error when the specialists cannot be loaded', async () => {
    mockApi({ status: 500, body: {} });

    renderPage();

    expect((await screen.findByRole('alert')).textContent).toBe('Uzmanlar yüklenemedi.');
  });
});
