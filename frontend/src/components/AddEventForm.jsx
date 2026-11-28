import { useEffect, useState } from 'react';
import { createChildEvent, updateChildEvent } from '../api.js';

const EVENT_TYPES = [
  { value: 'general', label: 'Genel' },
  { value: 'therapy', label: 'Terapi / Seans' },
  { value: 'education', label: 'Eğitim / Ders' },
  { value: 'sport', label: 'Spor / Aktivite' },
  { value: 'health', label: 'Sağlık / Kontrol' },
];

function splitIsoDateTime(isoString) {
  if (!isoString) {
    return { date: '', time: '' };
  }
  const [datePart = '', timePart = ''] = String(isoString).split('T');
  return { date: datePart, time: timePart.slice(0, 5) };
}

// Form for adding or editing a scheduled event (FR-M3-01, FR-M3-02, FR-M3-05).
function AddEventForm({ token, childId, editingEvent = null, onSaved, onCancelEdit }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [eventType, setEventType] = useState('general');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (editingEvent) {
      const start = splitIsoDateTime(editingEvent.startsAt);
      const end = splitIsoDateTime(editingEvent.endsAt);
      setTitle(editingEvent.title || '');
      setDate(start.date);
      setStartTime(start.time);
      setEndTime(end.time);
      setEventType(editingEvent.eventType || 'general');
      setError('');
    } else {
      setTitle('');
      setDate('');
      setStartTime('');
      setEndTime('');
      setEventType('general');
      setError('');
    }
  }, [editingEvent]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!title.trim() || !date || !startTime || !endTime) {
      setError('Başlık, tarih, başlangıç ve bitiş saati zorunludur.');
      return;
    }

    if (endTime <= startTime) {
      setError('Bitiş saati başlangıç saatinden sonra olmalıdır.');
      return;
    }

    const payload = {
      title: title.trim(),
      startsAt: `${date}T${startTime}`,
      endsAt: `${date}T${endTime}`,
      eventType,
    };

    setSubmitting(true);
    try {
      const saved = editingEvent
        ? await updateChildEvent(token, childId, editingEvent.id, payload)
        : await createChildEvent(token, childId, payload);

      if (!editingEvent) {
        setTitle('');
        setDate('');
        setStartTime('');
        setEndTime('');
        setEventType('general');
      }
      onSaved(saved, Boolean(editingEvent));
    } catch (err) {
      setError(err.message || 'Etkinlik kaydedilemedi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} aria-label={editingEvent ? 'Etkinliği düzenle' : 'Etkinlik ekle'}>
      <h2>{editingEvent ? 'Etkinliği düzenle' : 'Yeni etkinlik ekle'}</h2>

      {error && <p role="alert">{error}</p>}

      <div>
        <label htmlFor="event-title">Başlık</label>
        <input
          id="event-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="event-date">Tarih</label>
        <input
          id="event-date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="event-start-time">Başlangıç saati</label>
        <input
          id="event-start-time"
          type="time"
          value={startTime}
          onChange={(e) => setStartTime(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="event-end-time">Bitiş saati</label>
        <input
          id="event-end-time"
          type="time"
          value={endTime}
          onChange={(e) => setEndTime(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="event-type">Tür</label>
        <select
          id="event-type"
          value={eventType}
          onChange={(e) => setEventType(e.target.value)}
        >
          {EVENT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <button type="submit" disabled={submitting}>
        {submitting ? 'Kaydediliyor...' : editingEvent ? 'Güncelle' : 'Etkinlik ekle'}
      </button>

      {editingEvent && onCancelEdit && (
        <button type="button" onClick={onCancelEdit} disabled={submitting}>
          İptal
        </button>
      )}
    </form>
  );
}

export default AddEventForm;
