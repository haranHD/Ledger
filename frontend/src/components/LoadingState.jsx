import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function LoadingState({ label }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center py-14 text-slate-500">
      <Loader2 className="w-6 h-6 animate-spin text-blue-600 mb-2.5" />
      <p className="text-sm font-medium">{label || t('common.loadingData')}</p>
    </div>
  );
}
