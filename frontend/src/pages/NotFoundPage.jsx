import { Link } from 'react-router-dom';
import { ArrowLeft, FileQuestion } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';

export default function NotFoundPage() {
  const { t } = useLanguage();

  return (
    <div className="min-h-[65vh] flex flex-col items-center justify-center text-center px-4 py-12">
      <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 mb-4">
        <FileQuestion className="w-6 h-6" />
      </div>
      <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
        {t('common.notFoundCode')}
      </p>
      <h2 className="mt-1 text-xl font-semibold text-slate-900">
        {t('common.notFoundTitle')}
      </h2>
      <p className="mt-2 text-sm text-slate-500 max-w-md">
        {t('common.notFoundDescription')}
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        {t('common.backToDashboard')}
      </Link>
    </div>
  );
}
