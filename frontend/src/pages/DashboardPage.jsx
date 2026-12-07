import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Clock,
  IndianRupee,
  Receipt,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { dashboardService, extractErrorMessage } from '../services/api';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDate } from '../utils/formatDate';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import StatCard from '../components/StatCard';
import { TransactionTypeBadge } from '../components/Badge';
import LoadingState from '../components/LoadingState';
import ErrorAlert from '../components/ErrorAlert';
import EmptyState from '../components/EmptyState';
import TransactionModal from '../components/TransactionModal';

export default function DashboardPage() {
  const { admin } = useAuth();
  const { language, t } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [collectTargetId, setCollectTargetId] = useState('');

  const fetchDashboard = useCallback(async () => {
    setError('');
    try {
      const res = await dashboardService.getSummary();
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
    const onRefresh = () => fetchDashboard();
    window.addEventListener('ledger:refresh', onRefresh);
    return () => window.removeEventListener('ledger:refresh', onRefresh);
  }, [fetchDashboard]);

  if (loading) {
    return <LoadingState label={t('dashboard.loadingMetrics')} />;
  }

  if (error && !data) {
    return <ErrorAlert message={error} onRetry={fetchDashboard} />;
  }

  const summary = data?.summary || {
    totalLent: 0,
    totalCollected: 0,
    totalOutstanding: 0,
    totalCustomers: 0,
    totalTransactions: 0,
    customersWithPending: 0,
  };
  const recentTransactions = data?.recentTransactions || [];
  const pendingBalances = data?.pendingBalances || [];
  const vehicles = data?.vehicles || [];

  const collectedPercent =
    summary.totalLent > 0 ? Math.round((summary.totalCollected / summary.totalLent) * 100) : 0;
  const outstandingPercent = summary.totalLent > 0 ? Math.max(0, 100 - collectedPercent) : 0;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-slate-600">
          {t('dashboard.welcomeMessage', {
            name: admin?.name || t('auth.administrator'),
          })}
        </p>
      </div>

      {error && <ErrorAlert message={error} onRetry={fetchDashboard} />}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label={t('dashboard.totalMoneyLent')}
          value={formatCurrency(summary.totalLent, language)}
          subtext={t('dashboard.entriesCount', { count: summary.totalTransactions })}
          icon={ArrowUpRight}
          accent="blue"
        />
        <StatCard
          label={t('dashboard.totalMoneyCollected')}
          value={formatCurrency(summary.totalCollected, language)}
          subtext={
            summary.totalLent > 0
              ? t('dashboard.recoveryRate', { percent: collectedPercent })
              : t('dashboard.noRepaymentsYet')
          }
          icon={ArrowDownLeft}
          accent="emerald"
        />
        <StatCard
          label={t('dashboard.totalOutstandingBalance')}
          value={formatCurrency(summary.totalOutstanding, language)}
          subtext={t('dashboard.customersWithPendingDues', {
            count: summary.customersWithPending,
          })}
          icon={Wallet}
          accent="amber"
        />
        <StatCard
          label={t('dashboard.totalCustomers')}
          value={summary.totalCustomers}
          subtext={t('dashboard.registeredAccounts')}
          icon={Users}
          accent="slate"
        />
      </div>

      {/* Portfolio Ratio Indicator */}
      {summary.totalLent > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-xs">
            <span className="font-semibold text-slate-800">{t('dashboard.portfolioOverview')}</span>
            <div className="flex flex-wrap items-center gap-4 text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                {t('dashboard.collectedShare')}:{' '}
                <strong className="text-slate-900 tabular-nums">{collectedPercent}%</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                {t('dashboard.outstandingShare')}:{' '}
                <strong className="text-slate-900 tabular-nums">{outstandingPercent}%</strong>
              </span>
            </div>
          </div>
          <div
            className="h-2.5 w-full rounded-full bg-amber-100 overflow-hidden flex"
            role="img"
            aria-label={`${t('dashboard.collectedShare')} ${collectedPercent}%, ${t(
              'dashboard.outstandingShare'
            )} ${outstandingPercent}%`}
          >
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${collectedPercent}%` }}
              title={`${t('dashboard.collectedShare')}: ${formatCurrency(
                summary.totalCollected,
                language
              )}`}
            />
            <div
              className="h-full bg-amber-400 transition-all duration-300"
              style={{ width: `${outstandingPercent}%` }}
              title={`${t('dashboard.outstandingShare')}: ${formatCurrency(
                summary.totalOutstanding,
                language
              )}`}
            />
          </div>
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">{t('vehicles.registered')}</h2>
          <Link to="/vehicles" className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700">
            {t(vehicles.length ? 'vehicles.manage' : 'vehicles.add')} <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
        {vehicles.length ? (
          <ul className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {vehicles.map((vehicle) => (
              <li key={vehicle._id} className="min-w-0">
                <Link
                  to={`/customers?vehicleId=${vehicle._id}`}
                  className="flex h-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 hover:border-blue-200 hover:bg-blue-50/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                    <Truck aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-medium text-slate-900">{vehicle.name}</span>
                    <span className="block text-xs text-slate-600">{t('vehicles.customerCount', { count: vehicle.customerCount })}</span>
                  </span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-4 text-sm text-slate-600">{t('vehicles.noneRegistered')}</p>
        )}
      </section>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {t('dashboard.recentTransactions')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('dashboard.recentTransactionsSub')}
              </p>
            </div>
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 shrink-0"
            >
              {t('common.viewAll')} <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentTransactions.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title={t('dashboard.noTransactionsTitle')}
              description={t('dashboard.noTransactionsSub')}
              action={
                <Link
                  to="/customers"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
                >
                  {t('dashboard.manageCustomers')}
                </Link>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-5">{t('transactions.tableCustomer')}</th>
                    <th className="py-3 px-4">{t('transactions.tableType')}</th>
                    <th className="py-3 px-4 text-right">{t('transactions.tableAmount')}</th>
                    <th className="py-3 px-4">{t('transactions.tableDate')}</th>
                    <th className="py-3 px-5">{t('common.description')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentTransactions.map((tx) => (
                    <tr key={tx._id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <Link
                          to={`/customers/${tx.customer._id}`}
                          className="font-medium text-slate-900 hover:text-blue-600"
                        >
                          {tx.customer.name}
                        </Link>
                        <div className="text-xs text-slate-400">{tx.customer.customerId}</div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <TransactionTypeBadge type={tx.transactionType} />
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(tx.amount, language)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 tabular-nums whitespace-nowrap text-xs">
                        {formatDate(tx.date, language)}
                      </td>
                      <td className="py-3.5 px-5 text-slate-500 max-w-[200px] truncate text-xs">
                        {tx.description || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {t('dashboard.customerWisePending')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('dashboard.customerWisePendingSub')}
              </p>
            </div>
            <Link
              to="/reports"
              className="text-xs font-medium text-blue-600 hover:text-blue-700 shrink-0"
            >
              {t('dashboard.reportLink')}
            </Link>
          </div>

          {pendingBalances.length === 0 ? (
            <EmptyState
              icon={Clock}
              title={t('dashboard.allSettledTitle')}
              description={t('dashboard.allSettledSub')}
            />
          ) : (
            <div className="divide-y divide-slate-100 flex-1 overflow-y-auto max-h-[420px]">
              {pendingBalances.map((c) => (
                <div
                  key={c._id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/customers/${c._id}`}
                      className="text-sm font-medium text-slate-900 hover:text-blue-600 truncate block"
                    >
                      {c.name}
                    </Link>
                    <p className="text-xs text-slate-500 truncate">
                      {c.customerId} &middot; {c.phone}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold text-amber-700 tabular-nums">
                      {formatCurrency(c.outstandingBalance, language)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCollectTargetId(c._id)}
                      className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 hover:text-emerald-800"
                    >
                      <IndianRupee className="w-3 h-3" /> {t('dashboard.collect')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <TransactionModal
        isOpen={Boolean(collectTargetId)}
        mode="REPAYMENT"
        initialCustomerId={collectTargetId}
        lockCustomer
        onClose={() => setCollectTargetId('')}
        onSuccess={fetchDashboard}
      />
    </div>
  );
}
