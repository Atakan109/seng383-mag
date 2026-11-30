import { useEffect, useState } from 'react';
import { getChildSpecialists, linkSpecialist, unlinkSpecialist } from '../api.js';

const EMPTY_FORM = { email: '', specialistType: '' };

// Turkish message for a failed request, based on the HTTP status.
function errorMessage(error, fallback) {
  if (error?.status === 401) {
    return 'Oturumun sona erdi. Lütfen yeniden giriş yap.';
  }
  if (error?.status === 403) {
    return 'Bu çocuğun uzmanlarını yönetme iznin yok.';
  }
  return fallback;
}

// Page for a parent: link a specialist to the child by email and type
// (FR-M2-01, FR-M2-02), see the linked specialists (FR-M2-03) and unlink one
// after a confirmation step (FR-M2-04).
function SpecialistsPage({ token, childId, childName }) {
  const [specialists, setSpecialists] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const [removingId, setRemovingId] = useState(null);
  const [removeError, setRemoveError] = useState('');

  useEffect(() => {
    let ignore = false;

    getChildSpecialists(token, childId)
      .then((data) => {
        if (!ignore) {
          setSpecialists(data);
          setLoadState('ready');
        }
      })
      .catch((error) => {
        if (!ignore) {
          setLoadError(errorMessage(error, 'Uzmanlar yüklenemedi.'));
          setLoadState('error');
        }
      });

    return () => {
      ignore = true;
    };
  }, [token, childId]);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    setSuccess('');

    const link = { email: form.email.trim(), specialistType: form.specialistType.trim() };
    if (!link.email || !link.specialistType) {
      setFormError('E-posta ve uzmanlık türü zorunludur.');
      return;
    }

    setSubmitting(true);
    try {
      const linked = await linkSpecialist(token, childId, link);
      setSpecialists((current) => [...current, linked]);
      setForm(EMPTY_FORM);
      setSuccess(`${linked.name} bağlandı.`);
    } catch (error) {
      if (error?.status === 404) {
        setFormError('Bu e-posta kayıtlı bir uzmana ait değil.');
      } else if (error?.status === 409) {
        setFormError('Bu uzman zaten bu çocuğa bağlı.');
      } else {
        setFormError(errorMessage(error, 'Uzman bağlanamadı. Lütfen tekrar dene.'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnlink(specialistId) {
    setRemovingId(specialistId);
    setRemoveError('');
    setSuccess('');
    try {
      await unlinkSpecialist(token, childId, specialistId);
      setSpecialists((current) => current.filter((item) => item.id !== specialistId));
      setConfirmId(null);
    } catch (error) {
      setRemoveError(errorMessage(error, 'Bağlantı kaldırılamadı. Lütfen tekrar dene.'));
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <main>
      <h1>{childName ? `${childName} – Uzmanlar` : 'Uzmanlar'}</h1>

      <form onSubmit={handleSubmit} noValidate>
        <h2>Uzman bağla</h2>
        <p>
          <label htmlFor="specialist-email">Uzmanın e-postası</label>
          <input
            id="specialist-email"
            name="email"
            type="email"
            value={form.email}
            onChange={handleChange}
            required
          />
        </p>
        <p>
          <label htmlFor="specialist-type">Uzmanlık türü</label>
          <input
            id="specialist-type"
            name="specialistType"
            value={form.specialistType}
            onChange={handleChange}
            placeholder="Örn. Dil ve konuşma terapisti"
            required
          />
        </p>
        {formError && <p role="alert">{formError}</p>}
        {success && <p role="status">{success}</p>}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Bağlanıyor...' : 'Uzmanı bağla'}
        </button>
      </form>

      <h2>Bağlı uzmanlar</h2>
      {loadState === 'loading' && <p>Yükleniyor...</p>}
      {loadState === 'error' && <p role="alert">{loadError}</p>}
      {removeError && <p role="alert">{removeError}</p>}
      {loadState === 'ready' && specialists.length === 0 && <p>Henüz bağlı uzman yok.</p>}
      {loadState === 'ready' && specialists.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Ad</th>
              <th>E-posta</th>
              <th>Uzmanlık türü</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {specialists.map((specialist) => (
              <tr key={specialist.id}>
                <td>{specialist.name}</td>
                <td>{specialist.email}</td>
                <td>{specialist.specialistType}</td>
                <td>
                  {confirmId === specialist.id ? (
                    <>
                      Emin misin?{' '}
                      <button
                        type="button"
                        onClick={() => handleUnlink(specialist.id)}
                        disabled={removingId !== null}
                      >
                        {removingId === specialist.id ? 'Kaldırılıyor...' : 'Evet, kaldır'}
                      </button>{' '}
                      <button type="button" onClick={() => setConfirmId(null)}>
                        Vazgeç
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmId(specialist.id)}
                      aria-label={`${specialist.name} bağlantısını kaldır`}
                    >
                      Bağlantıyı kaldır
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

export default SpecialistsPage;
