import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Receipt } from 'lucide-react';
import TransactionForm from '../components/TransactionForm';
import { TransactionTypeBadge } from '../components/Badge';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import { extractErrorMessage, transactionService } from '../services/api';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDate } from '../utils/formatDate';
import { useLanguage } from '../hooks/useLanguage';

export default function TransactionEntryPage({ mode = 'LENDING' }) {
  const isRepayment = mode === 'REPAYMENT';
  const { language, t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const vehicleId = searchParams.get('vehicleId') || '';
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadRecent = useCallback(async () => {
    setError('');
    try {
      const res = await transactionService.list({
        type: mode,
        vehicleId,
        sort: 'newest',
        limit: 8,
      });
      setRecent(res.transactions || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [mode, vehicleId]);

  useEffect(() => {
    setLoading(true);
    loadRecent();
  }, [loadRecent]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-6 shadow-card">
        <div className="flex items-start gap-3 mb-5 pb-4 border-b border-slate-100">
          <div
            className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
              isRepayment
                ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                : 'bg-blue-50 text-blue-600 border-blue-200'
            }`}
          >
            {isRepayment ? (
              <ArrowDownLeft className="w-5 h-5" />
            ) : (
              <ArrowUpRight className="w-5 h-5" />
            )}
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isRepayment ? t('repayments.pageTitle') : t('lending.pageTitle')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isRepayment ? t('repayments.pageSubtitle') : t('lending.pageSubtitle')}
            </p>
          </div>
        </div>

        <TransactionForm
          key={`${mode}:${vehicleId}`}
          mode={mode}
          selectedVehicleId={vehicleId}
          onVehicleChange={(id) => setSearchParams(id ? { vehicleId: id } : {}, { replace: true })}
          onSuccess={loadRecent}
        />
      </div>

      <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {isRepayment ? t('repayments.recentTitle') : t('lending.recentTitle')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isRepayment ? t('repayments.recentSub') : t('lending.recentSub')}
            </p>
          </div>
          <Link
            to={vehicleId ? `/transactions?vehicleId=${encodeURIComponent(vehicleId)}` : "/transactions"}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 shrink-0"
          >
            {t('common.viewAll')}
          </Link>
        </div>

        {loading ? (
          <LoadingState label={t('transactions.loadingRecent')} />
        ) : error ? (
          <p className="p-5 text-xs text-red-600">{error}</p>
        ) : recent.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={isRepayment ? t('repayments.emptyTitle') : t('lending.emptyTitle')}
            description={isRepayment ? t('repayments.emptySub') : t('lending.emptySub')}
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {recent.map((tx) => (
              <div key={tx._id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    to={`/customers/${tx.customer._id}`}
                    className="text-sm font-medium text-slate-900 hover:text-blue-600 truncate block"
                  >
                    {tx.customer.name}
                  </Link>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {formatDate(tx.date, language)} {tx.description ? `· ${tx.description}` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(tx.amount, language)}
                  </p>
                  <div className="mt-1">
                    <TransactionTypeBadge type={tx.transactionType} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
