import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGE_STORAGE_KEY } from '../config/i18n';

export function useLanguage() {
  const { i18n, t } = useTranslation();

  const currentLanguage = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ta')
    ? 'ta'
    : 'en';

  const changeLanguage = useCallback(
    async (lng) => {
      const target = lng === 'ta' ? 'ta' : 'en';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, target);
      }
      await i18n.changeLanguage(target);
    },
    [i18n]
  );

  const toggleLanguage = useCallback(() => {
    changeLanguage(currentLanguage === 'ta' ? 'en' : 'ta');
  }, [changeLanguage, currentLanguage]);

  return {
    language: currentLanguage,
    isTamil: currentLanguage === 'ta',
    changeLanguage,
    toggleLanguage,
    t,
  };
}
