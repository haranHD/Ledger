import { AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function ErrorAlert({ message, onRetry }) {
  const { t } = useTranslation();
  if (!message) return null;

  return (
    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center justify-between gap-4 text-sm text-red-800">
      <div className="flex items-center gap-2.5">
        <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1 rounded-md bg-white border border-red-200 text-xs font-medium text-red-700 hover:bg-red-100 shrink-0"
        >
          {t('common.retry')}
        </button>
      )}
    </div>
  );
}
