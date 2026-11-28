import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WeeklySchedulePage from './WeeklySchedulePage.jsx';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('WeeklySchedulePage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists weekly events and allows parent to add an event', async () => {
    const user = userEvent.setup();
    const initialEvents = [
      {
        id: 1,
        childId: 10,
        createdBy: 2,
        creatorName: 'Dr. Can',
        title: 'Psikolog seansı',
        startsAt: '2026-11-24T15:00',
        endsAt: '2026-11-24T15:45',
        eventType: 'therapy',
      },
    ];
    const createdEvent = {
      id: 2,
      childId: 10,
      createdBy: 1,
      creatorName: 'Ayşe Veli',
      title: 'Yüzme dersi',
      startsAt: '2026-11-25T17:00',
      endsAt: '2026-11-25T18:00',
      eventType: 'sport',
    };

    fetch
      .mockResolvedValueOnce(jsonResponse(initialEvents))
      .mockResolvedValueOnce(jsonResponse(createdEvent, 201));

    render(
      <WeeklySchedulePage
        token="tok"
        childId={10}
        userId={1}
        role="parent"
        initialWeek="2026-11-23"
      />
    );

    expect(await screen.findByText('Psikolog seansı')).toBeInTheDocument();
    // Specialist event should not have edit/delete buttons for parent (FR-M3-05)
    expect(screen.queryByRole('button', { name: 'Sil' })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Başlık'), 'Yüzme dersi');
    await user.type(screen.getByLabelText('Tarih'), '2026-11-25');
    await user.type(screen.getByLabelText('Başlangıç saati'), '17:00');
    await user.type(screen.getByLabelText('Bitiş saati'), '18:00');
    await user.selectOptions(screen.getByLabelText('Tür'), 'sport');
    await user.click(screen.getByRole('button', { name: 'Etkinlik ekle' }));

    expect(await screen.findByText('Yüzme dersi')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sil' })).toBeInTheDocument();
  });

  it('shows read-only schedule for child role without add form', async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse([
        {
          id: 1,
          childId: 10,
          createdBy: 1,
          creatorName: 'Ayşe Veli',
          title: 'Matematik çalışması',
          startsAt: '2026-11-24T16:00',
          endsAt: '2026-11-24T17:00',
          eventType: 'education',
        },
      ])
    );

    render(
      <WeeklySchedulePage
        token="tok"
        childId={10}
        userId={5}
        role="child"
        initialWeek="2026-11-23"
      />
    );

    expect(await screen.findByText('Matematik çalışması')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Etkinlik ekle' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Düzenle' })).not.toBeInTheDocument();
  });

  it('switches weeks and deletes own event', async () => {
    const user = userEvent.setup();
    fetch
      .mockResolvedValueOnce(
        jsonResponse([
          {
            id: 3,
            childId: 10,
            createdBy: 1,
            creatorName: 'Ayşe Veli',
            title: 'Kitap okuma',
            startsAt: '2026-11-23T19:00',
            endsAt: '2026-11-23T19:30',
            eventType: 'general',
          },
        ])
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse([]));

    render(
      <WeeklySchedulePage
        token="tok"
        childId={10}
        userId={1}
        role="parent"
        initialWeek="2026-11-23"
      />
    );

    expect(await screen.findByText('Kitap okuma')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sil' }));

    await waitFor(() => {
      expect(screen.queryByText('Kitap okuma')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Sonraki hafta' }));
    expect(await screen.findByText('Bu hafta için planlanmış etkinlik yok.')).toBeInTheDocument();
  });
});
