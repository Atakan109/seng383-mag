import { useState } from 'react';
import { ENTRY_TYPES, entryErrorMessage } from '../entryLabels.js';

function today() {
  return new Date().toISOString().slice(0, 10);
}

function toForm(entry) {
  return {
    entryDate: entry?.entryDate ?? today(),
    entryType: entry?.entryType ?? 'observation',
    developmentArea: entry?.developmentArea ?? '',
    title: entry?.title ?? '',
    notes: entry?.notes ?? '',
  };
}

// Form for a specialist's observation entry, used both to add a new entry
// (FR-M5-01) and to edit one (FR-M5-03). Title and notes are required (FR-M5-02).
// onSubmit gets the cleaned entry and should save it; if it throws, the error
// is shown. idPrefix keeps the label ids unique when two forms are on the page.
function EntryForm({ initialEntry, heading, submitLabel, onSubmit, onCancel, idPrefix = 'entry' }) {
  const [form, setForm] = useState(() => toForm(initialEntry));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const entry = {
      entryDate: form.entryDate,
      entryType: form.entryType,
      developmentArea: form.developmentArea.trim(),
      title: form.title.trim(),
      notes: form.notes.trim(),
    };
    if (!entry.title || !entry.notes) {
      setError('Başlık ve not zorunludur.');
      return;
    }
    if (!entry.entryDate) {
      setError('Tarih zorunludur.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(entry);
      if (!initialEntry) {
        setForm(toForm(null));
      }
    } catch (requestError) {
      setError(entryErrorMessage(requestError, 'Kayıt kaydedilemedi. Lütfen tekrar dene.'));
    } finally {
      setSubmitting(false);
    }
  }

  const id = (name) => `${idPrefix}-${name}`;

  return (
    <form onSubmit={handleSubmit} noValidate>
      {heading && <h2>{heading}</h2>}
      <p>
        <label htmlFor={id('date')}>Tarih</label>
        <input
          id={id('date')}
          name="entryDate"
          type="date"
          value={form.entryDate}
          onChange={handleChange}
          required
        />
      </p>
      <p>
        <label htmlFor={id('type')}>Tür</label>
        <select id={id('type')} name="entryType" value={form.entryType} onChange={handleChange}>
          {Object.entries(ENTRY_TYPES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </p>
      <p>
        <label htmlFor={id('area')}>Gelişim alanı</label>
        <input
          id={id('area')}
          name="developmentArea"
          value={form.developmentArea}
          onChange={handleChange}
        />
      </p>
      <p>
        <label htmlFor={id('title')}>Başlık</label>
        <input id={id('title')} name="title" value={form.title} onChange={handleChange} required />
      </p>
      <p>
        <label htmlFor={id('notes')}>Notlar</label>
        <textarea
          id={id('notes')}
          name="notes"
          value={form.notes}
          onChange={handleChange}
          required
        />
      </p>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={submitting}>
        {submitting ? 'Kaydediliyor...' : submitLabel}
      </button>
      {onCancel && (
        <>
          {' '}
          <button type="button" onClick={onCancel} disabled={submitting}>
            Vazgeç
          </button>
        </>
      )}
    </form>
  );
}

export default EntryForm;
