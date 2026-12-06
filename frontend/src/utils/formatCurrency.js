import i18n from '../config/i18n';

function resolveLocale(language) {
  const active = language || i18n.resolvedLanguage || i18n.language || 'en';
  return String(active).startsWith('ta') ? 'ta-IN' : 'en-IN';
}

export function formatCurrency(amount, language) {
  const numeric = Number(amount || 0);
  if (!Number.isFinite(numeric)) return '₹0';
  return new Intl.NumberFormat(resolveLocale(language), {
    style: 'currency',
    currency: 'INR',
    numberingSystem: 'latn',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(numeric);
}
