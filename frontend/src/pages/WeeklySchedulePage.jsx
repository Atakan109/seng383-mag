import { useEffect, useState } from 'react';
import { deleteChildEvent, getChildEvents } from '../api.js';
import AddEventForm from '../components/AddEventForm.jsx';

const DAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

const TYPE_LABELS = {
  general: 'Genel',
  therapy: 'Terapi / Seans',
  education: 'Eğitim / Ders',
  sport: 'Spor / Aktivite',
  health: 'Sağlık / Kontrol',
};

// Returns Monday (YYYY-MM-DD) of the week containing the given Date.
export function getMondayIso(baseDate = new Date()) {
  const d = new Date(Date.UTC(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate()));
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function addDaysIso(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatDayLabel(isoDateTime) {
  if (!isoDateTime) {
    return '';
  }
  const datePart = String(isoDateTime).slice(0, 10);
  const d = new Date(`${datePart}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) {
    return datePart;
  }
  const dayIndex = (d.getUTCDay() + 6) % 7;
  return `${datePart} (${DAY_NAMES[dayIndex]})`;
}

function formatTimeRange(startsAt, endsAt) {
  const start = String(startsAt || '').split('T')[1]?.slice(0, 5) || '';
  const end = String(endsAt || '').split('T')[1]?.slice(0, 5) || '';
  return start && end ? `${start} – ${end}` : start;
}

// Weekly schedule page for parent, specialist, and child (FR-M3-01 .. FR-M3-06).
function WeeklySchedulePage({ token, childId, userId, role, initialWeek }) {
  const [weekStart, setWeekStart] = useState(() => initialWeek || getMondayIso());
  const [events, setEvents] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [editingEvent, setEditingEvent] = useState(null);

  const canCreate = role === 'parent' || role === 'specialist';

  useEffect(() => {
    let ignore = false;
    setLoadState('loading');
    setLoadError('');

    getChildEvents(token, childId, weekStart)
      .then((data) => {
        if (!ignore) {
          setEvents(data);
          setLoadState('ready');
        }
      })
      .catch((err) => {
        if (!ignore) {
          setLoadError(err.message || 'Program yüklenemedi.');
          setLoadState('error');
        }
      });

    return () => {
      ignore = true;
    };
  }, [token, childId, weekStart]);

  function handleSaved(savedEvent, isEdit) {
    const eventDate = String(savedEvent.startsAt || '').slice(0, 10);
    const weekEnd = addDaysIso(weekStart, 7);
    const inSelectedWeek = eventDate >= weekStart && eventDate < weekEnd;

    setEvents((current) => {
      const without = current.filter((item) => item.id !== savedEvent.id);
      if (!inSelectedWeek) {
        return without;
      }
      return [...without, savedEvent].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    });

    if (isEdit) {
      setEditingEvent(null);
    }
  }

  async function handleDelete(eventId) {
    setActionError('');
    try {
      await deleteChildEvent(token, childId, eventId);
      setEvents((current) => current.filter((item) => item.id !== eventId));
      if (editingEvent?.id === eventId) {
        setEditingEvent(null);
      }
    } catch (err) {
      setActionError(err.message || 'Etkinlik silinemedi.');
    }
  }

  const weekEndDisplay = addDaysIso(weekStart, 6);

  return (
    <main>
      <h1>Haftalık Program</h1>

      <div aria-label="Hafta seçimi">
        <button type="button" onClick={() => setWeekStart((w) => addDaysIso(w, -7))}>
          Önceki hafta
        </button>
        <span>
          {' '}
          {weekStart} – {weekEndDisplay}{' '}
        </span>
        <button type="button" onClick={() => setWeekStart((w) => addDaysIso(w, 7))}>
          Sonraki hafta
        </button>
      </div>

      {canCreate && (
        <AddEventForm
          token={token}
          childId={childId}
          editingEvent={editingEvent}
          onSaved={handleSaved}
          onCancelEdit={() => setEditingEvent(null)}
        />
      )}

      <h2>Etkinlikler</h2>
      {actionError && <p role="alert">{actionError}</p>}
      {loadState === 'loading' && <p>Yükleniyor...</p>}
      {loadState === 'error' && <p role="alert">{loadError}</p>}
      {loadState === 'ready' && events.length === 0 && (
        <p>Bu hafta için planlanmış etkinlik yok.</p>
      )}
      {loadState === 'ready' && events.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Gün</th>
              <th>Saat</th>
              <th>Etkinlik</th>
              <th>Tür</th>
              <th>Ekleyen</th>
              {canCreate && <th>İşlemler</th>}
            </tr>
          </thead>
          <tbody>
            {events.map((event) => {
              const isOwner = event.createdBy === userId;
              return (
                <tr key={event.id}>
                  <td>{formatDayLabel(event.startsAt)}</td>
                  <td>{formatTimeRange(event.startsAt, event.endsAt)}</td>
                  <td>{event.title}</td>
                  <td>{TYPE_LABELS[event.eventType] ?? event.eventType}</td>
                  <td>{event.creatorName}</td>
                  {canCreate && (
                    <td>
                      {isOwner && (
                        <>
                          <button type="button" onClick={() => setEditingEvent(event)}>
                            Düzenle
                          </button>
                          <button type="button" onClick={() => handleDelete(event.id)}>
                            Sil
                          </button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </main>
  );
}

export default WeeklySchedulePage;
