import { ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function TransactionTypeBadge({ type }) {
  const { t } = useTranslation();
  if (type === 'INTEREST') {
    return (
      <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
        {t('ledger.typeInterest')}
      </span>
    );
  }
  const isLending = type === 'LENDING';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium border whitespace-nowrap ${
        isLending
          ? 'bg-blue-50 text-blue-700 border-blue-200'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
      }`}
    >
      {isLending ? (
        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
      )}
      {isLending ? t('ledger.typeLending') : t('ledger.typeRepayment')}
    </span>
  );
}

export function BalanceStatusBadge({ balance }) {
  const { t } = useTranslation();
  const hasPending = Number(balance) > 0;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium border whitespace-nowrap ${
        hasPending
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
      }`}
    >
      {hasPending ? t('common.pending') : t('common.settled')}
    </span>
  );
}
