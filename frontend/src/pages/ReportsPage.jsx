import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import VehicleSelect from '../components/VehicleSelect';
import * as XLSX from 'xlsx';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Wallet,
} from 'lucide-react';
import { dashboardService, extractErrorMessage } from '../services/api';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDate } from '../utils/formatDate';
import { useLanguage } from '../hooks/useLanguage';
import StatCard from '../components/StatCard';
import { BalanceStatusBadge } from '../components/Badge';
import LoadingState from '../components/LoadingState';
import ErrorAlert from '../components/ErrorAlert';
import EmptyState from '../components/EmptyState';
import { useToast } from '../hooks/useToast';

export default function ReportsPage() {
  const { language, t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const vehicleId = searchParams.get('vehicleId') || '';
  const { showToast } = useToast();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const reportRequest = useRef(null);

  const loadReports = useCallback(async () => {
    reportRequest.current?.abort();
    const request = new AbortController();
    reportRequest.current = request;
    setLoading(true);
    setError('');
    setReport(null);
    try {
      const res = await dashboardService.getReports(vehicleId || undefined, request.signal);
      if (!request.signal.aborted) setReport(res);
    } catch (err) {
      if (!request.signal.aborted) setError(extractErrorMessage(err));
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, [vehicleId]);

  useEffect(() => {
    loadReports();
    const onRefresh = () => loadReports();
    window.addEventListener('ledger:refresh', onRefresh);
    return () => {
      reportRequest.current?.abort();
      window.removeEventListener('ledger:refresh', onRefresh);
    };
  }, [loadReports]);

  const scopeMatches = Boolean(report) && (report.vehicle?._id || '') === vehicleId;
  const scopeName = report?.vehicle?.name || t('vehicles.all');
  const fileName = `ledger-report-${vehicleId || 'all-vehicles'}-${new Date().toISOString().slice(0, 10)}`;

  const handleDownloadCsv = async () => {
    setDownloadingCsv(true);
    try {
      const blob = await dashboardService.downloadCsvReport(language, vehicleId || undefined);
      const url = window.URL.createObjectURL(
        new Blob([blob], { type: 'text/csv;charset=utf-8;' })
      );
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${fileName}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast(t('notifications.csvDownloaded'));
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDownloadingCsv(false);
    }
  };

  const handleDownloadExcel = () => {
    if (!report) return;

    const metricCol = t('reports.excelMetric');
    const valueCol = t('reports.excelValue');

    const summaryRows = [
      { [metricCol]: t('vehicles.vehicle'), [valueCol]: scopeName },
      {
        [metricCol]: t('reports.excelGeneratedOn'),
        [valueCol]: formatDate(new Date().toISOString(), language),
      },
      { [metricCol]: t('dashboard.totalCustomers'), [valueCol]: report.summary.totalCustomers },
      {
        [metricCol]: t('reports.excelCustomersWithPending'),
        [valueCol]: report.summary.customersWithPending,
      },
      { [metricCol]: t('reports.excelTotalLent'), [valueCol]: report.summary.totalLent },
      { [metricCol]: t('reports.excelTotalRepaid'), [valueCol]: report.summary.totalRepaid },
      {
        [metricCol]: t('reports.excelTotalOutstanding'),
        [valueCol]: report.summary.totalOutstanding,
      },
    ];

    const customerRows = report.customerBreakdown.map((c) => ({
      [t('vehicles.vehicle')]: c.vehicle?.name || '',
      [t('customers.customerId')]: c.customerId,
      [t('customers.customerName')]: c.name,
      [t('customers.phoneNumber')]: c.phone,
      [t('customers.address')]: c.address || '',
      [t('customers.tableTotalLent')]: c.totalLent,
      [t('customers.tableRepaid')]: c.totalRepaid,
      [t('customers.tableOutstanding')]: c.outstandingBalance,
      [t('common.status')]: c.outstandingBalance > 0 ? t('common.pending') : t('common.settled'),
      [t('reports.excelTransactionsCount')]: c.transactionCount,
      [t('reports.excelLastTransactionDate')]: c.lastTransactionDate
        ? new Date(c.lastTransactionDate).toISOString().slice(0, 10)
        : '',
    }));

    const workbook = XLSX.utils.book_new();
    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    const customersSheet = XLSX.utils.json_to_sheet(customerRows);

    XLSX.utils.book_append_sheet(workbook, summarySheet, t('reports.sheetSummary').slice(0, 31));
    XLSX.utils.book_append_sheet(
      workbook,
      customersSheet,
      t('reports.sheetCustomers').slice(0, 31)
    );

    XLSX.writeFile(workbook, `${fileName}.xlsx`);
    showToast(t('notifications.excelDownloaded'));
  };

  const summary = report?.summary || {
    totalLent: 0,
    totalRepaid: 0,
    totalOutstanding: 0,
    totalCustomers: 0,
    customersWithPending: 0,
  };
  const rows = scopeMatches ? report.customerBreakdown : [];

  return (
    <div className="ledger-report space-y-6">
      <div className="hidden print:block border-b border-slate-300 pb-3 mb-4">
        <h1 className="text-lg font-bold text-slate-900">
          {t('common.appName')} — {t('reports.printableTitle')}
        </h1>
        <p className="text-sm font-medium text-slate-800">{scopeName}</p>
        <p className="text-xs text-slate-600 mt-0.5">
          {t('reports.generatedOn', { date: formatDate(new Date().toISOString(), language) })}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{t('reports.heading')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('reports.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!scopeMatches || loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            <Printer className="w-4 h-4 text-slate-500 shrink-0" />
            {t('vehicles.savePdf')}
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={downloadingCsv || !scopeMatches || loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            <Download className="w-4 h-4 text-slate-500 shrink-0" />
            {downloadingCsv ? t('reports.exportingCsv') : t('reports.downloadCsv')}
          </button>
          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={!scopeMatches || loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs sm:text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            {t('reports.downloadExcel')}
          </button>
        </div>
      </div>

      <div className="max-w-sm no-print">
        <VehicleSelect
          value={vehicleId}
          allowAll
          onChange={(id) => setSearchParams(id ? { vehicleId: id } : {}, { replace: true })}
        />
      </div>
      <ErrorAlert message={error} onRetry={loadReports} />
      {loading && <LoadingState label={t('reports.loadingReports')} />}

      {scopeMatches && !loading && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              label={t('reports.totalLendingAmount')}
              value={formatCurrency(summary.totalLent, language)}
              subtext={t('reports.registeredCount', { count: summary.totalCustomers })}
              icon={ArrowUpRight}
              accent="blue"
            />
            <StatCard
              label={t('reports.totalRepaymentAmount')}
              value={formatCurrency(summary.totalRepaid, language)}
              subtext={t('reports.collectedPercent', {
                percent:
                  summary.totalLent > 0
                    ? Math.round((summary.totalRepaid / summary.totalLent) * 100)
                    : 0,
              })}
              icon={ArrowDownLeft}
              accent="emerald"
            />
            <StatCard
              label={t('reports.totalOutstandingAmount')}
              value={formatCurrency(summary.totalOutstanding, language)}
              subtext={t('reports.pendingCustomersCount', { count: summary.customersWithPending })}
              icon={Wallet}
              accent="amber"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {t('reports.customerBalancesTitle')}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{t('reports.customerBalancesSub')}</p>
              </div>
            </div>

            {rows.length === 0 ? (
              <EmptyState
                icon={FileText}
                title={t('reports.emptyTitle')}
                description={t('reports.emptySub')}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-5">{t('customers.tableCustomer')}</th>
                      <th className="py-3 px-4">{t('customers.phoneNumber')}</th>
                      <th className="py-3 px-4 text-right">{t('customers.tableTotalLent')}</th>
                      <th className="py-3 px-4 text-right">{t('customers.tableRepaid')}</th>
                      <th className="py-3 px-4 text-right">{t('customers.tableOutstanding')}</th>
                      <th className="py-3 px-4">{t('reports.lastActivity')}</th>
                      <th className="py-3 px-5">{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {rows.map((row) => (
                      <tr key={row._id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-5">
                          <Link
                            to={`/customers/${row._id}`}
                            className="font-medium text-slate-900 hover:text-blue-600"
                          >
                            {row.name}
                          </Link>
                          <div className="text-xs text-slate-500">{row.customerId} · {row.vehicle?.name}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {row.phone}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-slate-700 whitespace-nowrap">
                          {formatCurrency(row.totalLent, language)}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-emerald-700 whitespace-nowrap">
                          {formatCurrency(row.totalRepaid, language)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatCurrency(row.outstandingBalance, language)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {row.lastTransactionDate ? formatDate(row.lastTransactionDate, language) : '—'}
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <BalanceStatusBadge balance={row.outstandingBalance} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-sm text-slate-900">
                      <td className="py-3.5 px-5" colSpan={2}>
                        {report.vehicle ? scopeName : t('reports.portfolioTotals')}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums">
                        {formatCurrency(summary.totalLent, language)}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums text-emerald-700">
                        {formatCurrency(summary.totalRepaid, language)}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums text-amber-700">
                        {formatCurrency(summary.totalOutstanding, language)}
                      </td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
