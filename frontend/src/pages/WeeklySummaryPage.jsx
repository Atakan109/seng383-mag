import { useRef, useState } from 'react';
import { getWeeklySummary } from '../api.js';
import { addDaysIso, getMondayIso } from '../week.js';

function summaryErrorMessage(error) {
  if (error?.status === 401) {
    return 'Oturumun sona erdi. Lütfen yeniden giriş yap.';
  }
  if (error?.status === 403) {
    return 'Bu çocuğun özetine erişim iznin yok.';
  }
  if (error?.status === 502) {
    return 'Yapay zeka özeti şu anda oluşturulamadı. Lütfen daha sonra tekrar dene.';
  }
  return 'Özet yüklenemedi.';
}

// Id of a source in the list, used by the [T3] / [E5] links in the summary.
function sourceAnchor(code) {
  return `summary-source-${code}`;
}

// Splits the summary text into plain text and links for the record ids it
// cites, e.g. "[T3]". Only ids that are in the sources become links; any
// other bracketed text stays as it is.
function SummaryText({ text, sourceCodes }) {
  const parts = text.split(/(\[[TE]\d+\])/g);
  return (
    <p>
      {parts.map((part, index) => {
        const code = part.slice(1, -1);
        if (/^\[[TE]\d+\]$/.test(part) && sourceCodes.has(code)) {
          return (
            <a key={index} href={`#${sourceAnchor(code)}`}>
              {part}
            </a>
          );
        }
        return part;
      })}
    </p>
  );
}

// Weekly AI summary of one child (M8), for a parent or a linked specialist.
// The summary is made only when the reader asks for it (FR-M8-01). It is
// labelled "AI-generated" (FR-M8-03), shown as a suggestion (FR-M8-06) and
// lists the tasks and entries it is based on, with links to them (FR-M8-04).
// onOpenRecords("tasks" | "entries") opens the page of those records.
// The child never gets this page (FR-M8-07); HomePage does not offer it.
function WeeklySummaryPage({ token, childId, childName, initialWeek, onOpenRecords }) {
  const [weekStart, setWeekStart] = useState(() => initialWeek || getMondayIso());
  const [result, setResult] = useState(null);
  const [loadState, setLoadState] = useState('idle');
  const [loadError, setLoadError] = useState('');
  // Counts the requests, so an answer for a week that is no longer shown is ignored.
  const requestCount = useRef(0);

  function changeWeek(days) {
    requestCount.current += 1;
    setWeekStart((week) => addDaysIso(week, days));
    setResult(null);
    setLoadState('idle');
  }

  async function handleCreate() {
    requestCount.current += 1;
    const thisRequest = requestCount.current;
    setLoadState('loading');
    setResult(null);
    try {
      const data = await getWeeklySummary(token, childId, weekStart);
      if (thisRequest === requestCount.current) {
        setResult(data);
        setLoadState('ready');
      }
    } catch (error) {
      if (thisRequest === requestCount.current) {
        setLoadError(summaryErrorMessage(error));
        setLoadState('error');
      }
    }
  }

  const tasks = result?.sources?.tasks ?? [];
  const entries = result?.sources?.entries ?? [];
  const sourceCodes = new Set([
    ...tasks.map((task) => `T${task.id}`),
    ...entries.map((entry) => `E${entry.id}`),
  ]);

  return (
    <main>
      <h1>{childName ? `${childName} – Haftalık özet` : 'Haftalık özet'}</h1>

      <p>
        <button type="button" onClick={() => changeWeek(-7)} aria-label="Önceki hafta">
          ‹ Önceki hafta
        </button>{' '}
        <span>
          {weekStart} – {addDaysIso(weekStart, 6)}
        </span>{' '}
        <button type="button" onClick={() => changeWeek(7)} aria-label="Sonraki hafta">
          Sonraki hafta ›
        </button>
      </p>
      <button type="button" onClick={handleCreate} disabled={loadState === 'loading'}>
        {loadState === 'loading' ? 'Özet hazırlanıyor...' : 'Özeti oluştur'}
      </button>

      {loadState === 'error' && <p role="alert">{loadError}</p>}

      {loadState === 'ready' && result.summary === null && (
        <p>Bu hafta için özetlenecek görev veya gözlem kaydı yok.</p>
      )}

      {loadState === 'ready' && result.summary !== null && (
        <section aria-label="Yapay zeka özeti">
          <p>
            <strong>Yapay zeka tarafından üretildi ({result.label})</strong>
          </p>
          <SummaryText text={result.summary} sourceCodes={sourceCodes} />
          <p>
            <small>
              Bu özet yalnızca bir öneridir. Karar vermez, teşhis veya tedavi önermez; kararı
              siz verirsiniz. Lütfen aşağıdaki kaynak kayıtlarla karşılaştırın.
            </small>
          </p>
          {result.provider === 'mock' && (
            <p>
              <small>Deneme modu: Bu özet gerçek yapay zeka kullanılmadan hazırlandı.</small>
            </p>
          )}

          <h2>Kaynak kayıtlar</h2>
          {tasks.length > 0 && (
            <>
              <h3>Görevler</h3>
              <ul>
                {tasks.map((task) => (
                  <li key={task.id} id={sourceAnchor(`T${task.id}`)}>
                    [T{task.id}] {task.title} · {task.dueDate} ·{' '}
                    {task.status === 'done' ? 'Tamamlandı' : 'Bekliyor'}
                  </li>
                ))}
              </ul>
              {onOpenRecords && (
                <button type="button" onClick={() => onOpenRecords('tasks')}>
                  Görevler sayfasını aç
                </button>
              )}
            </>
          )}
          {entries.length > 0 && (
            <>
              <h3>Gözlem kayıtları</h3>
              <ul>
                {entries.map((entry) => (
                  <li key={entry.id} id={sourceAnchor(`E${entry.id}`)}>
                    [E{entry.id}] {entry.title} · {entry.entryDate}
                  </li>
                ))}
              </ul>
              {onOpenRecords && (
                <button type="button" onClick={() => onOpenRecords('entries')}>
                  Gözlem kayıtları sayfasını aç
                </button>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}

export default WeeklySummaryPage;
