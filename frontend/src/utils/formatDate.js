import i18n from '../config/i18n';

function resolveLocale(language) {
  const active = language || i18n.resolvedLanguage || i18n.language || 'en';
  return String(active).startsWith('ta') ? 'ta-IN' : 'en-IN';
}

export function formatDate(dateInput, language, options = {}) {
  if (!dateInput) return '—';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(resolveLocale(language), {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    numberingSystem: 'latn',
    timeZone: 'UTC',
    ...options,
  }).format(date);
}

export function formatShortDate(dateInput, language) {
  return formatDate(dateInput, language, { day: '2-digit', month: 'short' });
}

export function getTodayInputValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
