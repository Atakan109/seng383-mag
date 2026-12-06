// The file types the backend accepts (FR-M6-02) and how they are shown.
export const DOCUMENT_TYPES = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
};

// Same limit as the backend.
export const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;

// For the file picker, so it offers only the accepted types.
export const DOCUMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';

const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];

export const TYPE_ERROR = 'Yalnızca PDF, JPEG veya PNG dosyası yüklenebilir.';
export const SIZE_ERROR = 'Dosya en fazla 10 MB olabilir.';

// Short label for a type, e.g. "application/pdf" -> "PDF".
export function documentTypeLabel(mimeType) {
  return DOCUMENT_TYPES[mimeType] ?? mimeType;
}

// A quick check in the browser before uploading. The backend checks the
// file's content again, so this is only for a faster message.
export function checkDocumentFile(file) {
  const name = file.name.toLowerCase();
  const typeOk =
    Object.hasOwn(DOCUMENT_TYPES, file.type) ||
    ALLOWED_EXTENSIONS.some((extension) => name.endsWith(extension));
  if (!typeOk) {
    return TYPE_ERROR;
  }
  if (file.size > MAX_DOCUMENT_SIZE) {
    return SIZE_ERROR;
  }
  return null;
}

// uploadedAt comes from the backend in UTC ("YYYY-MM-DD HH:MM:SS");
// it is shown as a local date, e.g. "06.12.2026".
export function formatUploadDate(uploadedAt) {
  const date = new Date(`${String(uploadedAt).replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? uploadedAt : date.toLocaleDateString('tr-TR');
}

// Turkish message for a failed document request, based on the HTTP status.
export function documentErrorMessage(error, fallback) {
  if (error?.status === 401) {
    return 'Oturumun sona erdi. Lütfen yeniden giriş yap.';
  }
  if (error?.status === 403) {
    return 'Bu işlem için iznin yok.';
  }
  if (error?.status === 413) {
    return SIZE_ERROR;
  }
  if (error?.status === 400 && error.message === 'Only PDF, JPEG or PNG files are allowed') {
    return TYPE_ERROR;
  }
  return fallback;
}
