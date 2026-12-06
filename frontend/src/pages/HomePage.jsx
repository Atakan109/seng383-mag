import { useEffect, useState } from 'react';
import WeeklySchedulePage from './WeeklySchedulePage.jsx';
import ChildTasksPage from './ChildTasksPage.jsx';
import AssignedTasksPage from './AssignedTasksPage.jsx';
import SpecialistsPage from './SpecialistsPage.jsx';
import SpecialistEntriesPage from './SpecialistEntriesPage.jsx';
import DocumentsPage from './DocumentsPage.jsx';
import WeeklySummaryPage from './WeeklySummaryPage.jsx';
import WeeklyStatsCard from '../components/WeeklyStatsCard.jsx';

const ROLE_LABELS = {
  parent: 'Veli',
  specialist: 'Uzman',
  child: 'Çocuk',
};

const LIST_TITLES = {
  parent: 'Çocuklarım',
  specialist: 'Bağlı olduğum çocuklar',
};

// The first screen after login. Each role sees only its own screen (FR-M1-05).
// The module pages (tasks, schedule, ...) are opened from here.
function HomePage({ session, onLogout }) {
  const { token, user } = session;
  const [children, setChildren] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  // The module page that is open, for example { name: 'tasks', childId: 1 }.
  // null means the home page itself.
  const [openPage, setOpenPage] = useState(null);

  useEffect(() => {
    let ignore = false;

    async function loadChildren() {
      try {
        const res = await fetch('/api/children', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          // The token expired or is no longer valid: log in again.
          onLogout();
          return;
        }
        if (!res.ok) {
          throw new Error(`Request failed: ${res.status}`);
        }
        const data = await res.json();
        if (!ignore) {
          setChildren(data);
          setLoadState('ready');
        }
      } catch {
        if (!ignore) {
          setLoadState('error');
        }
      }
    }

    loadChildren();
    return () => {
      ignore = true;
    };
  }, [token, onLogout]);

  return (
    <main>
      <header>
        <p>
          Merhaba, {user.name} ({ROLE_LABELS[user.role] ?? user.role})
        </p>
        {openPage !== null && (
          <button type="button" onClick={() => setOpenPage(null)}>
            Ana sayfaya dön
          </button>
        )}
        <button type="button" onClick={onLogout}>
          Çıkış yap
        </button>
      </header>

      {loadState === 'loading' && <p>Yükleniyor...</p>}
      {loadState === 'error' && <p role="alert">Bilgiler yüklenemedi.</p>}

      {loadState === 'ready' && openPage?.name === 'schedule' && (
        <WeeklySchedulePage
          token={token}
          childId={openPage.childId}
          userId={user.id}
          role={user.role}
        />
      )}

      {/* The child marks its own tasks as done (FR-M4-03, FR-M4-04). */}
      {loadState === 'ready' && openPage?.name === 'tasks' && user.role === 'child' && (
        <ChildTasksPage token={token} childId={openPage.childId} />
      )}

      {/* A parent or a linked specialist assigns tasks and follows them (FR-M4-01, FR-M4-05). */}
      {loadState === 'ready' && openPage?.name === 'tasks' && user.role !== 'child' && (
        <AssignedTasksPage token={token} childId={openPage.childId} userId={user.id} />
      )}

      {/* Only a parent links and unlinks specialists (FR-M2-01 … FR-M2-04). */}
      {loadState === 'ready' && openPage?.name === 'specialists' && user.role === 'parent' && (
        <SpecialistsPage
          token={token}
          childId={openPage.childId}
          childName={children.find((child) => child.id === openPage.childId)?.name}
        />
      )}

      {/* Parents and linked specialists only; children never see entries (FR-M5-05, FR-M5-06). */}
      {loadState === 'ready' && openPage?.name === 'entries' && user.role !== 'child' && (
        <SpecialistEntriesPage
          token={token}
          childId={openPage.childId}
          childName={children.find((child) => child.id === openPage.childId)?.name}
          userId={user.id}
          role={user.role}
        />
      )}

      {/* Parents and linked specialists only; children never see documents (FR-M6-05). */}
      {loadState === 'ready' && openPage?.name === 'documents' && user.role !== 'child' && (
        <DocumentsPage
          token={token}
          childId={openPage.childId}
          childName={children.find((child) => child.id === openPage.childId)?.name}
        />
      )}

      {/* Parents and linked specialists only; children get no summaries (FR-M8-07). */}
      {loadState === 'ready' && openPage?.name === 'summary' && user.role !== 'child' && (
        <WeeklySummaryPage
          token={token}
          childId={openPage.childId}
          childName={children.find((child) => child.id === openPage.childId)?.name}
          onOpenRecords={(name) => setOpenPage({ name, childId: openPage.childId })}
        />
      )}

      {loadState === 'ready' && openPage === null && user.role === 'child' && (
        <section>
          <h1>Hoş geldin!</h1>
          {children[0] && (
            <>
              <button
                type="button"
                onClick={() => setOpenPage({ name: 'schedule', childId: children[0].id })}
              >
                Haftalık programım
              </button>{' '}
              <button
                type="button"
                onClick={() => setOpenPage({ name: 'tasks', childId: children[0].id })}
              >
                Görevlerim
              </button>
              {/* Weekly progress on the child dashboard (FR-M7-05). */}
              <WeeklyStatsCard token={token} childId={children[0].id} variant="child" />
            </>
          )}
        </section>
      )}

      {loadState === 'ready' && openPage === null && user.role !== 'child' && (
        <section>
          <h1>{LIST_TITLES[user.role]}</h1>
          {children.length === 0 ? (
            <p>Henüz çocuk yok.</p>
          ) : (
            <ul>
              {children.map((child) => (
                <li key={child.id}>
                  {child.name}
                  {child.specialistType && ` – ${child.specialistType}`}{' '}
                  <button
                    type="button"
                    onClick={() => setOpenPage({ name: 'schedule', childId: child.id })}
                  >
                    Haftalık program
                  </button>{' '}
                  <button
                    type="button"
                    onClick={() => setOpenPage({ name: 'tasks', childId: child.id })}
                    aria-label={`${child.name} için görevler`}
                  >
                    Görevler
                  </button>{' '}
                  <button
                    type="button"
                    onClick={() => setOpenPage({ name: 'entries', childId: child.id })}
                    aria-label={`${child.name} için gözlem kayıtları`}
                  >
                    Gözlem kayıtları
                  </button>{' '}
                  <button
                    type="button"
                    onClick={() => setOpenPage({ name: 'documents', childId: child.id })}
                    aria-label={`${child.name} için dokümanlar`}
                  >
                    Dokümanlar
                  </button>{' '}
                  <button
                    type="button"
                    onClick={() => setOpenPage({ name: 'summary', childId: child.id })}
                    aria-label={`${child.name} için haftalık özet`}
                  >
                    Haftalık özet
                  </button>
                  {user.role === 'parent' && (
                    <>
                      {' '}
                      <button
                        type="button"
                        onClick={() => setOpenPage({ name: 'specialists', childId: child.id })}
                        aria-label={`${child.name} için uzmanlar`}
                      >
                        Uzmanlar
                      </button>
                      {/* Weekly statistics on the parent dashboard (FR-M7-03). */}
                      <WeeklyStatsCard token={token} childId={child.id} childName={child.name} />
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}

export default HomePage;
