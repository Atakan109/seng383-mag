import { useEffect, useState } from 'react';
import { getChildDocuments, getDocumentFile, uploadDocument } from '../api.js';
import { documentErrorMessage, documentTypeLabel, formatUploadDate } from '../documentLabels.js';
import UploadDocumentForm from '../components/UploadDocumentForm.jsx';

// How long a temporary file address stays valid after viewing a document.
const VIEW_URL_LIFETIME_MS = 60 * 1000;

// Documents of one child (M6). The parent and linked specialists upload files
// (FR-M6-01, FR-M6-02), see the list (FR-M6-03) and view or download each file
// (FR-M6-04). The child never gets this page (FR-M6-05); HomePage does not
// offer it and the backend rejects child accounts.
function DocumentsPage({ token, childId, childName }) {
  const [documents, setDocuments] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let ignore = false;

    getChildDocuments(token, childId)
      .then((data) => {
        if (!ignore) {
          setDocuments(data);
          setLoadState('ready');
        }
      })
      .catch((error) => {
        if (!ignore) {
          setLoadError(documentErrorMessage(error, 'Dokümanlar yüklenemedi.'));
          setLoadState('error');
        }
      });

    return () => {
      ignore = true;
    };
  }, [token, childId]);

  async function handleUpload(file) {
    const created = await uploadDocument(token, childId, file);
    // The newest document is shown first, as in the API.
    setDocuments((current) => [created, ...current]);
  }

  // Opens the file in a new tab. The tab is opened right away, inside the
  // click, so the browser does not block it while the file is loading.
  async function handleView(doc) {
    setActionError('');
    const viewer = window.open('', '_blank');
    try {
      const blob = await getDocumentFile(token, childId, doc.id);
      const url = URL.createObjectURL(blob);
      if (viewer) {
        viewer.location.href = url;
      } else {
        setActionError('Tarayıcı yeni sekmeyi engelledi. Dosyayı indirerek açabilirsin.');
      }
      setTimeout(() => URL.revokeObjectURL(url), VIEW_URL_LIFETIME_MS);
    } catch (error) {
      viewer?.close();
      setActionError(documentErrorMessage(error, 'Dosya açılamadı.'));
    }
  }

  // Saves the file with its original name.
  async function handleDownload(doc) {
    setActionError('');
    try {
      const blob = await getDocumentFile(token, childId, doc.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = doc.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setActionError(documentErrorMessage(error, 'Dosya indirilemedi.'));
    }
  }

  return (
    <main>
      <h1>{childName ? `${childName} – Dokümanlar` : 'Dokümanlar'}</h1>

      <UploadDocumentForm onUpload={handleUpload} />

      <h2>Yüklenen dokümanlar</h2>
      {actionError && <p role="alert">{actionError}</p>}
      {loadState === 'loading' && <p>Yükleniyor...</p>}
      {loadState === 'error' && <p role="alert">{loadError}</p>}
      {loadState === 'ready' && documents.length === 0 && <p>Henüz doküman yok.</p>}
      {loadState === 'ready' && documents.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Dosya adı</th>
              <th>Tür</th>
              <th>Yükleyen</th>
              <th>Yükleme tarihi</th>
              <th>İşlemler</th>
            </tr>
          </thead>
          <tbody>
            {documents.map((doc) => (
              <tr key={doc.id}>
                <td>{doc.fileName}</td>
                <td>{documentTypeLabel(doc.mimeType)}</td>
                <td>{doc.uploadedBy?.name}</td>
                <td>{formatUploadDate(doc.uploadedAt)}</td>
                <td>
                  <button
                    type="button"
                    onClick={() => handleView(doc)}
                    aria-label={`${doc.fileName} dosyasını görüntüle`}
                  >
                    Görüntüle
                  </button>{' '}
                  <button
                    type="button"
                    onClick={() => handleDownload(doc)}
                    aria-label={`${doc.fileName} dosyasını indir`}
                  >
                    İndir
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

export default DocumentsPage;
