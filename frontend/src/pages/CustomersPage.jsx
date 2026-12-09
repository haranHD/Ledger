import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import VehicleSelect from '../components/VehicleSelect';
import { ArrowUpDown, BookOpen, Edit3, Plus, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { customerService, extractErrorMessage, extractSuccessMessage } from '../services/api';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDate } from '../utils/formatDate';
import { useLanguage } from '../hooks/useLanguage';
import { BalanceStatusBadge } from '../components/Badge';
import LoadingState from '../components/LoadingState';
import ErrorAlert from '../components/ErrorAlert';
import EmptyState from '../components/EmptyState';
import AssignCustomerModal from '../components/AssignCustomerModal';
import CustomerFormModal from '../components/CustomerFormModal';
import ConfirmDialog from '../components/ConfirmDialog';
import SelectDropdown from '../components/common/SelectDropdown';
import { useToast } from '../hooks/useToast';

export default function CustomersPage() {
  const { language, t } = useLanguage();
  const formatInterestRate = new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 2,
  });
  const [searchParams, setSearchParams] = useSearchParams();
  const vehicleId = searchParams.get('vehicleId') || '';
  const { showToast } = useToast();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [sort, setSort] = useState('newest');

  const [assignOpen, setAssignOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadCustomers = useCallback(async () => {
    setError('');
    try {
      const data = await customerService.list({
        search: search.trim(),
        pendingOnly: pendingOnly ? 'true' : 'false',
        sort,
        vehicleId,
      });
      setCustomers(data.customers || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, pendingOnly, sort, vehicleId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCustomers();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadCustomers]);

  useEffect(() => {
    const onRefresh = () => loadCustomers();
    window.addEventListener('ledger:refresh', onRefresh);
    return () => window.removeEventListener('ledger:refresh', onRefresh);
  }, [loadCustomers]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await customerService.remove(deleteTarget._id);
      showToast(extractSuccessMessage(res, 'notifications.CUSTOMER_DELETED'));
      setDeleteTarget(null);
      loadCustomers();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {t('customers.registeredCustomers')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('customers.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {vehicleId && (
            <button
              type="button"
              onClick={() => setAssignOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              {t('vehicles.assignExisting')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingCustomer(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors shadow-xs whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            {t('customers.addCustomer')}
          </button>
        </div>
      </div>

      <VehicleSelect
        value={vehicleId}
        allowAll
        onChange={(id) => setSearchParams(id ? { vehicleId: id } : {}, { replace: true })}
      />

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-card flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('customers.searchPlaceholder')}
            className="w-full rounded-lg border border-slate-300 pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none px-3 py-2 rounded-lg border border-slate-200 bg-slate-50">
            <input
              type="checkbox"
              checked={pendingOnly}
              onChange={(e) => setPendingOnly(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            {t('customers.pendingDuesOnly')}
          </label>

          <SelectDropdown
            value={sort}
            onChange={setSort}
            icon={ArrowUpDown}
            size="sm"
            align="right"
            className="min-w-[180px]"
            options={[
              { value: 'newest', label: t('customers.sortNewest') },
              { value: 'oldest', label: t('customers.sortOldest') },
              { value: 'name', label: t('customers.sortName') },
              { value: 'balance_desc', label: t('customers.sortBalanceDesc') },
              { value: 'balance_asc', label: t('customers.sortBalanceAsc') },
            ]}
          />
        </div>
      </div>

      <ErrorAlert message={error} onRetry={loadCustomers} />

      <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
        {loading ? (
          <LoadingState label={t('customers.loadingCustomers')} />
        ) : customers.length === 0 ? (
          <EmptyState
            icon={Users}
            title={
              search || pendingOnly
                ? t('customers.noMatchingTitle')
                : t(vehicleId ? 'vehicles.noAssignedCustomers' : 'customers.noCustomersTitle')
            }
            description={
              search || pendingOnly
                ? t('customers.noMatchingSub')
                : t(vehicleId ? 'vehicles.assignOrRegister' : 'customers.noCustomersSub')
            }
            action={
              !search &&
              !pendingOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCustomer(null);
                    setFormOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
                >
                  <Plus className="w-4 h-4" /> {t('customers.registerButton')}
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">{t('customers.tableCustomer')}</th>
                  <th className="py-3 px-4">{t('customers.tablePhoneAddress')}</th>
                  <th className="py-3 px-4">{t('customers.tableRegistered')}</th>
                  <th className="py-3 px-4 text-right">{t('customers.tableTotalLent')}</th>
                  <th className="py-3 px-4 text-right">{t('customers.tableRepaid')}</th>
                  <th className="py-3 px-4 text-right">{t('customers.tableInterest')}</th>
                  <th className="py-3 px-4 text-right">{t('customers.tableOutstanding')}</th>
                  <th className="py-3 px-4">{t('common.status')}</th>
                  <th className="py-3 px-5 text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {customers.map((customer) => (
                  <tr key={customer._id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <Link
                        to={`/customers/${customer._id}`}
                        className="font-semibold text-slate-900 hover:text-blue-600"
                      >
                        {customer.name}
                      </Link>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        {customer.customerId} · {customer.vehicleId?.name}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-slate-800 tabular-nums text-xs font-medium">
                        {customer.phone}
                      </div>
                      <div className="text-xs text-slate-500 max-w-[220px] truncate mt-0.5">
                        {customer.address || '—'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDate(customer.createdAt, language)}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-700 whitespace-nowrap">
                      {formatCurrency(customer.totalLent, language)}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-emerald-700 whitespace-nowrap">
                      {formatCurrency(customer.totalRepaid, language)}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-700">
                      <div className="whitespace-nowrap">{formatCurrency(customer.totalInterest, language)}</div>
                      {customer.openLoanInterestRates?.length > 0 && (
                        <div className="mt-0.5 text-xs text-slate-500">
                          {t('customers.monthlyRates', {
                            rates: customer.openLoanInterestRates
                              .map((rate) => formatInterestRate.format(rate / 100))
                              .join(', '),
                          })}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrency(customer.outstandingBalance, language)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <BalanceStatusBadge balance={customer.outstandingBalance} />
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/customers/${customer._id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors"
                          title={t('customers.openLedger')}
                        >
                          <BookOpen className="w-3.5 h-3.5 shrink-0" />
                          {t('customers.openLedger')}
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCustomer(customer);
                            setFormOpen(true);
                          }}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                          title={t('common.edit')}
                          aria-label={t('customers.editCustomerAria', { name: customer.name })}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(customer)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title={t('common.delete')}
                          aria-label={t('customers.deleteCustomerAria', { name: customer.name })}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {assignOpen && vehicleId && (
        <AssignCustomerModal
          key={vehicleId}
          vehicleId={vehicleId}
          onClose={() => setAssignOpen(false)}
          onSuccess={() => {
            if (search || pendingOnly) {
              setSearch('');
              setPendingOnly(false);
            } else {
              loadCustomers();
            }
          }}
        />
      )}

      <CustomerFormModal
        vehicleId={vehicleId}
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingCustomer(null);
        }}
        customer={editingCustomer}
        onSuccess={loadCustomers}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={t('customers.deleteTitle')}
        confirmLabel={t('customers.deleteConfirmButton')}
        message={
          deleteTarget ? (
            <div className="space-y-2">
              <p>
                {t('customers.deleteConfirmMessage', {
                  name: deleteTarget.name,
                  customerId: deleteTarget.customerId,
                })}
              </p>
              {deleteTarget.transactionCount > 0 && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  {t('customers.deleteWarningWithTransactions', {
                    count: deleteTarget.transactionCount,
                    balance: formatCurrency(deleteTarget.outstandingBalance, language),
                  })}
                </p>
              )}
            </div>
          ) : null
        }
      />
    </div>
  );
}
