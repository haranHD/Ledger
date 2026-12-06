import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import en from '../locales/en.json';
import ta from '../locales/ta.json';

export const LANGUAGE_STORAGE_KEY = 'ledger_language';

function syncDocumentLanguage(lng) {
  const normalized = lng && String(lng).startsWith('ta') ? 'ta' : 'en';
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalized;
    document.title =
      normalized === 'ta'
        ? 'லெட்ஜர்ஃப்ளோ — டிஜிட்டல் கடன் மற்றும் வசூல் மேலாண்மை'
        : 'LedgerFlow — Digital Money Lending & Payment Tracking';
  }
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      ta: { translation: ta },
    },
    fallbackLng: 'en',
    supportedLngs: ['en', 'ta'],
    load: 'languageOnly',
    detection: {
      order: ['localStorage'],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: ['localStorage'],
    },
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });

syncDocumentLanguage(i18n.resolvedLanguage || i18n.language || 'en');

i18n.on('languageChanged', (lng) => {
  syncDocumentLanguage(lng);
});

export default i18n;
