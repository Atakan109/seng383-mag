import { useRef, useState } from 'react';
import { DOCUMENT_ACCEPT, checkDocumentFile, documentErrorMessage } from '../documentLabels.js';

// Form to upload one PDF, JPEG or PNG for a child (FR-M6-01, FR-M6-02).
// onUpload gets the chosen File and should send it. A success message or the
// error is shown under the form until another file is chosen or sent.
function UploadDocumentForm({ onUpload }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [uploading, setUploading] = useState(false);

  function handleChange(event) {
    setError('');
    setNotice('');
    setFile(event.target.files?.[0] ?? null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!file) {
      setError('Lütfen bir dosya seç.');
      return;
    }
    const fileError = checkDocumentFile(file);
    if (fileError) {
      setError(fileError);
      return;
    }

    setUploading(true);
    try {
      await onUpload(file);
      setNotice('Doküman yüklendi.');
      setFile(null);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    } catch (uploadError) {
      setError(documentErrorMessage(uploadError, 'Dosya yüklenemedi. Lütfen tekrar dene.'));
    } finally {
      setUploading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h2>Doküman yükle</h2>
      <p>
        <label htmlFor="document-file">Dosya (PDF, JPEG veya PNG, en fazla 10 MB)</label>{' '}
        <input
          id="document-file"
          ref={inputRef}
          type="file"
          accept={DOCUMENT_ACCEPT}
          onChange={handleChange}
        />
      </p>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <button type="submit" disabled={uploading}>
        {uploading ? 'Yükleniyor...' : 'Yükle'}
      </button>
    </form>
  );
}

export default UploadDocumentForm;
