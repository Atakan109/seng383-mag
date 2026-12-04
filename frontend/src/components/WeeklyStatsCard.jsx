import { useEffect, useState } from 'react';
import { getWeeklyStats } from '../api.js';
import { addDaysIso, getMondayIso } from '../week.js';

function statsErrorMessage(error) {
  if (error?.status === 401) {
    return 'Oturumun sona erdi. Lütfen yeniden giriş yap.';
  }
  if (error?.status === 403) {
    return 'Bu çocuğun istatistiklerine erişim iznin yok.';
  }
  return 'İstatistikler yüklenemedi.';
}

function percent(rate) {
  return rate === null ? '–' : `%${rate}`;
}

// Weekly task completion statistics of one child (M7).
// variant "parent": card on the parent home page with a table by area (FR-M7-03).
// variant "child": simpler progress widget on the child home page (FR-M7-05).
// The numbers are loaded each time the card is shown, so a task the child
// marked as done is counted when the home page opens again (FR-M7-04).
// The week buttons move between weeks (FR-M7-06).
function WeeklyStatsCard({ token, childId, childName, variant = 'parent', initialWeek }) {
  const [weekStart, setWeekStart] = useState(() => initialWeek || getMondayIso());
  const [stats, setStats] = useState(null);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let ignore = false;
    setLoadState('loading');

    getWeeklyStats(token, childId, weekStart)
      .then((data) => {
        if (!ignore) {
          setStats(data);
          setLoadState('ready');
        }
      })
      .catch((error) => {
        if (!ignore) {
          setLoadError(statsErrorMessage(error));
          setLoadState('error');
        }
      });

    return () => {
      ignore = true;
    };
  }, [token, childId, weekStart]);

  const isChild = variant === 'child';
  const heading = isChild
    ? 'Bu haftaki ilerlemem'
    : `${childName ? `${childName} – ` : ''}Haftalık istatistik`;

  return (
    <section aria-label={heading}>
      <h2>{heading}</h2>
      <p>
        <button
          type="button"
          onClick={() => setWeekStart((week) => addDaysIso(week, -7))}
          aria-label="Önceki hafta"
        >
          ‹ Önceki hafta
        </button>{' '}
        <span>
          {weekStart} – {addDaysIso(weekStart, 6)}
        </span>{' '}
        <button
          type="button"
          onClick={() => setWeekStart((week) => addDaysIso(week, 7))}
          aria-label="Sonraki hafta"
        >
          Sonraki hafta ›
        </button>
      </p>

      {loadState === 'loading' && <p>Yükleniyor...</p>}
      {loadState === 'error' && <p role="alert">{loadError}</p>}
      {loadState === 'ready' && stats.total === 0 && <p>Bu hafta görev yok.</p>}

      {loadState === 'ready' && stats.total > 0 && (
        <>
          <p>
            {isChild
              ? `Bu hafta ${stats.total} görevinden ${stats.done} tanesini tamamladın!`
              : `Tamamlanma oranı: ${percent(stats.completionRate)} (${stats.done}/${stats.total} görev)`}
          </p>
          <progress
            value={stats.completionRate}
            max="100"
            aria-label="Haftalık tamamlanma oranı"
          >
            {percent(stats.completionRate)}
          </progress>

          {isChild ? (
            <ul aria-label="Alanlara göre ilerleme">
              {stats.byArea.map((area) => (
                <li key={area.developmentArea ?? 'none'}>
                  {area.developmentArea ?? 'Diğer'}: {area.done}/{area.total}
                </li>
              ))}
            </ul>
          ) : (
            <table aria-label="Gelişim alanlarına göre">
              <thead>
                <tr>
                  <th>Gelişim alanı</th>
                  <th>Tamamlanan</th>
                  <th>Oran</th>
                </tr>
              </thead>
              <tbody>
                {stats.byArea.map((area) => (
                  <tr key={area.developmentArea ?? 'none'}>
                    <td>{area.developmentArea ?? 'Diğer'}</td>
                    <td>
                      {area.done}/{area.total}
                    </td>
                    <td>{percent(area.completionRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}

export default WeeklyStatsCard;
