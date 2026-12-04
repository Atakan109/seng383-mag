import { useEffect, useState } from 'react';
import { createEntry, getChildEntries, updateEntry } from '../api.js';
import { entryErrorMessage, entryTypeLabel } from '../entryLabels.js';
import EntryForm from '../components/EntryForm.jsx';

// Newest entry date first, then newest id first (same order as the API).
function byNewest(a, b) {
  if (a.entryDate !== b.entryDate) {
    return a.entryDate < b.entryDate ? 1 : -1;
  }
  return b.id - a.id;
}

// Observation entries of one child (M5). The parent and linked specialists
// read them (FR-M5-05); a specialist adds entries (FR-M5-01) and edits only
// their own (FR-M5-03). Edited entries carry an "edited" label (FR-M5-04).
// The child never gets this page (FR-M5-06); HomePage does not offer it.
function SpecialistEntriesPage({ token, childId, childName, userId, role }) {
  const [entries, setEntries] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [notice, setNotice] = useState('');

  const isSpecialist = role === 'specialist';

  useEffect(() => {
    let ignore = false;

    getChildEntries(token, childId)
      .then((data) => {
        if (!ignore) {
          setEntries(data);
          setLoadState('ready');
        }
      })
      .catch((error) => {
        if (!ignore) {
          setLoadError(entryErrorMessage(error, 'Gözlem kayıtları yüklenemedi.'));
          setLoadState('error');
        }
      });

    return () => {
      ignore = true;
    };
  }, [token, childId]);

  async function handleCreate(entry) {
    const created = await createEntry(token, childId, entry);
    setEntries((current) => [...current, created].sort(byNewest));
    setNotice('Kayıt eklendi.');
  }

  async function handleUpdate(entryId, entry) {
    const updated = await updateEntry(token, childId, entryId, entry);
    setEntries((current) =>
      current.map((item) => (item.id === entryId ? updated : item)).sort(byNewest)
    );
    setEditingId(null);
    setNotice('Kayıt güncellendi.');
  }

  return (
    <main>
      <h1>{childName ? `${childName} – Gözlem kayıtları` : 'Gözlem kayıtları'}</h1>

      {isSpecialist && (
        <EntryForm
          heading="Yeni kayıt"
          submitLabel="Kaydı ekle"
          idPrefix="new-entry"
          onSubmit={handleCreate}
        />
      )}
      {notice && <p role="status">{notice}</p>}

      <h2>Kayıtlar</h2>
      {loadState === 'loading' && <p>Yükleniyor...</p>}
      {loadState === 'error' && <p role="alert">{loadError}</p>}
      {loadState === 'ready' && entries.length === 0 && <p>Henüz kayıt yok.</p>}
      {loadState === 'ready' && entries.length > 0 && (
        <ul>
          {entries.map((entry) => (
            <li key={entry.id}>
              <article aria-label={entry.title}>
                <h3>
                  {entry.title}
                  {entry.edited && <small> (Düzenlendi)</small>}
                </h3>
                <p>
                  {entry.entryDate} · {entryTypeLabel(entry.entryType)}
                  {entry.developmentArea && ` · ${entry.developmentArea}`} ·{' '}
                  {entry.specialist?.name}
                </p>

                {editingId === entry.id ? (
                  <EntryForm
                    initialEntry={entry}
                    submitLabel="Değişiklikleri kaydet"
                    idPrefix={`edit-entry-${entry.id}`}
                    onSubmit={(changes) => handleUpdate(entry.id, changes)}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <>
                    <p>{entry.notes}</p>
                    {isSpecialist && entry.specialist?.id === userId && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotice('');
                          setEditingId(entry.id);
                        }}
                        aria-label={`${entry.title} kaydını düzenle`}
                      >
                        Düzenle
                      </button>
                    )}
                  </>
                )}
              </article>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default SpecialistEntriesPage;
