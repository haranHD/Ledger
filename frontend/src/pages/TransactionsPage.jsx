import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import VehicleSelect from '../components/VehicleSelect';
import {
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Filter,
  History,
  Search,
} from 'lucide-react';
import { extractErrorMessage, transactionService } from '../services/api';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDate } from '../utils/formatDate';
import { useLanguage } from '../hooks/useLanguage';
import { TransactionTypeBadge } from '../components/Badge';
import LoadingState from '../components/LoadingState';
import ErrorAlert from '../components/ErrorAlert';
import EmptyState from '../components/EmptyState';
import SelectDropdown from '../components/common/SelectDropdown';

export default function TransactionsPage() {
  const { language, t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const vehicleId = searchParams.get('vehicleId') || '';
  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalCount: 0 });
  const [summary, setSummary] = useState({ totalLent: 0, totalRepaid: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [type, setType] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const loadTransactions = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const res = await transactionService.list({
        search: search.trim(),
        type,
        vehicleId,
        startDate,
        endDate,
        sort,
        page,
        limit: 25,
      });
      setTransactions(res.transactions || []);
      setPagination(res.pagination || { page: 1, totalPages: 1, totalCount: 0 });
      setSummary(res.summary || { totalLent: 0, totalRepaid: 0 });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, type, startDate, endDate, sort, page, vehicleId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadTransactions();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadTransactions]);

  useEffect(() => {
    const onRefresh = () => loadTransactions();
    window.addEventListener('ledger:refresh', onRefresh);
    return () => window.removeEventListener('ledger:refresh', onRefresh);
  }, [loadTransactions]);

  const handleResetFilters = () => {
    setSearch('');
    setType('ALL');
    setStartDate('');
    setEndDate('');
    setSort('newest');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-slate-900">{t('transactions.title')}</h2>
        <p className="text-xs text-slate-500 mt-0.5">{t('transactions.subtitle')}</p>
      </div>

      <VehicleSelect
        value={vehicleId}
        allowAll
        onChange={(id) => {
          setPage(1);
          setSearchParams(id ? { vehicleId: id } : {}, { replace: true });
        }}
      />

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-card space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t('transactions.searchPlaceholder')}
              className="w-full rounded-lg border border-slate-300 pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <SelectDropdown
              value={type}
              onChange={(val) => {
                setType(val);
                setPage(1);
              }}
              icon={Filter}
              ariaLabel={t('transactions.tableType')}
              options={[
                { value: 'ALL', label: t('transactions.allTypes') },
                {
                  value: 'LENDING',
                  label: t('transactions.lendingType'),
                  icon: ArrowUpRight,
                  iconClassName: 'text-blue-600',
                },
                {
                  value: 'REPAYMENT',
                  label: t('transactions.repaymentType'),
                  icon: ArrowDownLeft,
                  iconClassName: 'text-emerald-600',
                },
              ]}
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              aria-label={t('common.from')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none tabular-nums"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              aria-label={t('common.to')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none tabular-nums"
            />
          </div>

          <div className="md:col-span-2">
            <SelectDropdown
              value={sort}
              onChange={(val) => {
                setSort(val);
                setPage(1);
              }}
              icon={ArrowUpDown}
              align="right"
              options={[
                { value: 'newest', label: t('transactions.sortNewest') },
                { value: 'oldest', label: t('transactions.sortOldest') },
              ]}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              {t('transactions.matchingEntries')}:{' '}
              <strong className="text-slate-900">{pagination.totalCount}</strong>
            </span>
            <span>
              {t('transactions.filteredLent')}:{' '}
              <strong className="text-blue-700 tabular-nums">
                {formatCurrency(summary.totalLent, language)}
              </strong>
            </span>
            <span>
              {t('transactions.filteredRepaid')}:{' '}
              <strong className="text-emerald-700 tabular-nums">
                {formatCurrency(summary.totalRepaid, language)}
              </strong>
            </span>
          </div>

          {(search || type !== 'ALL' || startDate || endDate || sort !== 'newest') && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-blue-600 hover:text-blue-700 font-medium"
            >
              {t('common.resetFilters')}
            </button>
          )}
        </div>
      </div>

      <ErrorAlert message={error} onRetry={loadTransactions} />

      <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
        {loading ? (
          <LoadingState label={t('transactions.loadingTransactions')} />
        ) : transactions.length === 0 ? (
          <EmptyState
            icon={History}
            title={t('transactions.emptyTitle')}
            description={t('transactions.emptySub')}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-5">{t('transactions.tableCustomer')}</th>
                    <th className="py-3 px-4">{t('transactions.tableType')}</th>
                    <th className="py-3 px-4 text-right">{t('transactions.tableAmount')}</th>
                    <th className="py-3 px-4">{t('transactions.tableDate')}</th>
                    <th className="py-3 px-5">{t('transactions.tableNotes')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {transactions.map((tx) => (
                    <tr key={tx._id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <Link
                          to={`/customers/${tx.customer._id}`}
                          className="font-medium text-slate-900 hover:text-blue-600"
                        >
                          {tx.customer.name}
                        </Link>
                        <div className="text-xs text-slate-500">
                          {tx.customer.customerId} &middot; {tx.customer.phone}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <TransactionTypeBadge type={tx.transactionType} />
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(tx.amount, language)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDate(tx.date, language)}
                      </td>
                      <td className="py-3.5 px-5 text-xs text-slate-600 max-w-xs">
                        {tx.description || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination.totalPages > 1 && (
              <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span>
                  {t('common.pageOf', {
                    page: pagination.page,
                    totalPages: pagination.totalPages,
                  })}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> {t('common.previous')}
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50"
                  >
                    {t('common.next')} <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
