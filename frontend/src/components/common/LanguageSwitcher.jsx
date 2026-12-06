import { Globe } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';

export default function LanguageSwitcher({ variant = 'compact', className = '' }) {
  const { language, changeLanguage, t } = useLanguage();

  const options = [
    { code: 'en', label: t('common.english') },
    { code: 'ta', label: t('common.tamil') },
  ];

  if (variant === 'card') {
    return (
      <div className={`grid grid-cols-2 gap-3 ${className}`} role="group" aria-label={t('common.language')}>
        {options.map((opt) => {
          const active = language === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => changeLanguage(opt.code)}
              aria-pressed={active}
              className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl border text-sm font-medium transition-colors ${
                active
                  ? 'bg-blue-50 border-blue-600 text-blue-700 shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Globe className={`w-4 h-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 ${className}`}
      role="group"
      aria-label={t('common.language')}
    >
      <Globe className="w-3.5 h-3.5 text-slate-500 ml-2 mr-1.5 hidden sm:block shrink-0" />
      {options.map((opt) => {
        const active = language === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => changeLanguage(opt.code)}
            aria-pressed={active}
            className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              active
                ? 'bg-white text-blue-700 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 border border-transparent'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
