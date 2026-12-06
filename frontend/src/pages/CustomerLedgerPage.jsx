import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Calendar,
  MapPin,
  Phone,
  Printer,
  Wallet,
} from 'lucide-react';
import { customerService, extractErrorMessage } from '../services/api';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDate } from '../utils/formatDate';
import { useLanguage } from '../hooks/useLanguage';
import StatCard from '../components/StatCard';
import { BalanceStatusBadge, TransactionTypeBadge } from '../components/Badge';
import LoadingState from '../components/LoadingState';
import ErrorAlert from '../components/ErrorAlert';
import EmptyState from '../components/EmptyState';
import TransactionModal from '../components/TransactionModal';

export default function CustomerLedgerPage() {
  const { id } = useParams();
  const { language, t } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [txModalMode, setTxModalMode] = useState(null);

  const loadLedger = useCallback(async () => {
    setError('');
    try {
      const params = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const res = await customerService.getLedger(id, params);
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, startDate, endDate]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  useEffect(() => {
    const onRefresh = () => loadLedger();
    window.addEventListener('ledger:refresh', onRefresh);
    return () => window.removeEventListener('ledger:refresh', onRefresh);
  }, [loadLedger]);

  if (loading) {
    return <LoadingState label={t('ledger.loadingLedger')} />;
  }

  if (error && !data) {
    return (
      <div className="space-y-4">
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" /> {t('common.backToCustomers')}
        </Link>
        <ErrorAlert message={error} onRetry={loadLedger} />
      </div>
    );
  }

  const customer = data?.customer;
  const ledger = data?.ledger || [];
  const filterSummary = data?.filterSummary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 w-fit"
        >
          <ArrowLeft className="w-4 h-4" /> {t('common.backToCustomers')}
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-medium hover:bg-slate-50 transition-colors"
          >
            <Printer className="w-4 h-4 shrink-0" />
            {t('ledger.printLedger')}
          </button>
          <button
            type="button"
            onClick={() => setTxModalMode('LENDING')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs sm:text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <ArrowUpRight className="w-4 h-4 shrink-0" />
            {t('dashboard.giveMoney')}
          </button>
          <button
            type="button"
            disabled={!customer || customer.outstandingBalance <= 0}
            onClick={() => setTxModalMode('REPAYMENT')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs sm:text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
          >
            <ArrowDownLeft className="w-4 h-4 shrink-0" />
            {t('repayments.saveButton')}
          </button>
        </div>
      </div>

      {/* Customer Profile Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-semibold text-slate-900">{customer.name}</h2>
              <span className="px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-mono font-medium text-slate-700">
                {customer.customerId}
              </span>
              <BalanceStatusBadge balance={customer.outstandingBalance} />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                {customer.phone}
              </span>
              {customer.address && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {customer.address}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                {t('customers.registeredLabel', {
                  date: formatDate(customer.createdAt, language),
                })}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label={t('ledger.totalAmountGiven')}
          value={formatCurrency(customer.totalLent, language)}
          icon={ArrowUpRight}
          accent="blue"
        />
        <StatCard
          label={t('ledger.totalAmountReceived')}
          value={formatCurrency(customer.totalRepaid, language)}
          icon={ArrowDownLeft}
          accent="emerald"
        />
        <StatCard
          label={t('ledger.outstandingBalance')}
          value={formatCurrency(customer.outstandingBalance, language)}
          subtext={t('ledger.entriesCount', { count: customer.transactionCount })}
          icon={Wallet}
          accent={customer.outstandingBalance > 0 ? 'amber' : 'emerald'}
        />
      </div>

      <ErrorAlert message={error} onRetry={loadLedger} />

      {/* Ledger History Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{t('ledger.statementTitle')}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('ledger.statementSubtitle')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 no-print">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>{t('common.from')}</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none tabular-nums"
              />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>{t('common.to')}</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none tabular-nums"
              />
            </div>
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                {t('common.clear')}
              </button>
            )}
          </div>
        </div>

        {ledger.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={
              filterSummary.isFiltered ? t('ledger.emptyFilteredTitle') : t('ledger.emptyTitle')
            }
            description={
              filterSummary.isFiltered ? t('ledger.emptyFilteredSub') : t('ledger.emptySub')
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">{t('common.date')}</th>
                  <th className="py-3 px-4">{t('ledger.transactionColumn')}</th>
                  <th className="py-3 px-4">{t('ledger.notesColumn')}</th>
                  <th className="py-3 px-4 text-right">{t('ledger.amountColumn')}</th>
                  <th className="py-3 px-5 text-right">{t('ledger.balanceColumn')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filterSummary.isFiltered && startDate && (
                  <tr className="bg-slate-50/60 text-xs text-slate-600">
                    <td className="py-3 px-5 tabular-nums">{formatDate(startDate, language)}</td>
                    <td className="py-3 px-4 font-medium">{t('ledger.openingBalance')}</td>
                    <td className="py-3 px-4">{t('ledger.openingBalanceNote')}</td>
                    <td className="py-3 px-4 text-right">—</td>
                    <td className="py-3 px-5 text-right font-semibold text-slate-800 tabular-nums">
                      {formatCurrency(filterSummary.openingBalance, language)}
                    </td>
                  </tr>
                )}
                {ledger.map((entry) => {
                  const isLending = entry.transactionType === 'LENDING';
                  return (
                    <tr key={entry._id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-5 text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                        {formatDate(entry.date, language)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <TransactionTypeBadge type={entry.transactionType} />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                        {entry.description || '—'}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-semibold tabular-nums whitespace-nowrap ${
                          isLending ? 'text-blue-700' : 'text-emerald-700'
                        }`}
                      >
                        {isLending ? '+' : '−'} {formatCurrency(entry.amount, language)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(entry.runningBalance, language)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <TransactionModal
        isOpen={Boolean(txModalMode)}
        mode={txModalMode || 'LENDING'}
        initialCustomerId={customer._id}
        lockCustomer
        onClose={() => setTxModalMode(null)}
        onSuccess={loadLedger}
      />
    </div>
  );
}
