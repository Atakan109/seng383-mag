export const ENTRY_TYPES = {
  observation: 'Gözlem',
  session: 'Seans notu',
  assessment: 'Değerlendirme',
};

// Turkish label for an entry type, e.g. "session" -> "Seans notu".
export function entryTypeLabel(type) {
  return ENTRY_TYPES[type] ?? type;
}

// Turkish message for a failed entry request, based on the HTTP status.
export function entryErrorMessage(error, fallback) {
  if (error?.status === 401) {
    return 'Oturumun sona erdi. Lütfen yeniden giriş yap.';
  }
  if (error?.status === 403) {
    return 'Bu işlem için iznin yok.';
  }
  if (error?.status === 400) {
    return 'Başlık, not ve geçerli bir tarih zorunludur.';
  }
  return fallback;
}
