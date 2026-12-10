import VehicleSelect from './VehicleSelect';
import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Info, MessageCircle } from 'lucide-react';
import ErrorAlert from './ErrorAlert';
import CustomerSelect from './CustomerSelect';
import {
  customerService,
  extractErrorMessage,
  extractSuccessMessage,
  transactionService,
} from '../services/api';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDate, getTodayInputValue } from '../utils/formatDate';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';

const WHATSAPP_SENDER = '9025451148';

function buildTransactionWhatsAppUrl(transaction, language, t) {
  const raw = transaction.customer.phone.replace(/[\s()-]/g, '');
  let recipient;
  if (/^[0-9]{10}$/.test(raw)) recipient = `91${raw}`;
  else if (/^\+[1-9]\d{6,14}$/.test(raw)) recipient = raw.slice(1);
  else if (/^0091\d{10}$/.test(raw)) recipient = raw.slice(2);
  else if (/^91\d{10}$/.test(raw)) recipient = raw;
  else if (/^0\d{10}$/.test(raw)) recipient = `91${raw.slice(1)}`;
  if (!recipient) return null;

  const message = t(transaction.transactionType === 'REPAYMENT' ? 'whatsapp.repayment' : 'whatsapp.lending', {
    name: transaction.customer.name,
    vehicle: transaction.customer.vehicleName ?? '—',
    amount: formatCurrency(transaction.amount, language),
    date: formatDate(transaction.date, language),
    rate: transaction.monthlyInterestRate,
  });
  return `https://wa.me/${recipient}?text=${encodeURIComponent(message)}`;
}

export default function TransactionForm({
  mode = 'LENDING',
  initialCustomerId = '',
  selectedVehicleId,
  onVehicleChange,
  lockCustomer = false,
  onSuccess,
  onCancel,
}) {
  const isRepayment = mode === 'REPAYMENT';
  const { language, t } = useLanguage();
  const { showToast } = useToast();

  const [formVehicleId, setFormVehicleId] = useState('');
  const vehicleId = selectedVehicleId ?? formVehicleId;
  const [customers, setCustomers] = useState([]);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayInputValue());
  const [monthlyInterestRate, setMonthlyInterestRate] = useState('2');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);

  useEffect(() => {
    setCustomerId(initialCustomerId || '');
  }, [initialCustomerId]);

  const loadCustomers = async (isCurrent = () => true) => {
    if (!vehicleId && !lockCustomer) {
      setCustomers([]);
      setLoadingCustomers(false);
      return;
    }
    setLoadingCustomers(true);
    try {
      const asOf = isRepayment && date ? date : undefined;
      const data = lockCustomer
        ? await customerService.getById(initialCustomerId, { asOf })
        : await customerService.list({ sort: 'name', vehicleId, asOf });
      if (isCurrent()) setCustomers(lockCustomer ? [data.customer] : data.customers);
    } catch (err) {
      if (isCurrent()) setError(extractErrorMessage(err));
    } finally {
      if (isCurrent()) setLoadingCustomers(false);
    }
  };

  const repaymentDate = isRepayment ? date : undefined;
  useEffect(() => {
    let active = true;
    loadCustomers(() => active);
    return () => { active = false; };
  }, [vehicleId, initialCustomerId, lockCustomer, repaymentDate]);

  const dropdownCustomers = useMemo(() => {
    if (isRepayment && !lockCustomer) {
      return customers.filter((c) => Number(c.outstandingBalance || 0) > 0);
    }
    return customers;
  }, [customers, isRepayment, lockCustomer]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c._id === customerId) || null,
    [customers, customerId]
  );

  const numericAmount = Number(amount);
  const hasValidAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  const existingBalance = selectedCustomer ? Number(selectedCustomer.outstandingBalance || 0) : 0;

  const projectedBalance = useMemo(() => {
    if (!selectedCustomer) return 0;
    if (!hasValidAmount) return existingBalance;
    if (isRepayment) {
      return Math.round((existingBalance - numericAmount + Number.EPSILON) * 100) / 100;
    }
    return Math.round((existingBalance + numericAmount + Number.EPSILON) * 100) / 100;
  }, [selectedCustomer, existingBalance, hasValidAmount, isRepayment, numericAmount]);

  const exceedsBalance =
    isRepayment &&
    selectedCustomer &&
    hasValidAmount &&
    Math.round(numericAmount * 100) > Math.round(existingBalance * 100);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessInfo(null);

    if (!selectedCustomer) {
      setError(t('validation.selectCustomer'));
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError(t('validation.amountPositive'));
      return;
    }
    if (isRepayment && selectedCustomer) {
      if (existingBalance <= 0) {
        setError(t('validation.noPendingBalance', { name: selectedCustomer.name }));
        return;
      }
      if (Math.round(numericAmount * 100) > Math.round(existingBalance * 100)) {
        setError(
          t('validation.repaymentExceedsBalance', {
            amount: formatCurrency(numericAmount, language),
            balance: formatCurrency(existingBalance, language),
          })
        );
        return;
      }
    }
    if (!date) {
      setError(t('validation.dateRequired'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await transactionService.create({
        customerId,
        vehicleId: vehicleId || undefined,
        transactionType: mode,
        amount: Math.round((numericAmount + Number.EPSILON) * 100) / 100,
        date,
        ...(!isRepayment && { monthlyInterestRate: Number(monthlyInterestRate) }),
        description: description.trim(),
      });

      const localizedMsg = extractSuccessMessage(
        res,
        isRepayment ? 'notifications.REPAYMENT_RECORDED' : 'notifications.LENDING_RECORDED'
      );
      showToast(localizedMsg);
      setSuccessInfo({ message: localizedMsg, transaction: res.transaction });
      setAmount('');
      setDescription('');
      if (isRepayment && !lockCustomer && Number(res?.customerSummary?.outstandingBalance || 0) <= 0) {
        setCustomerId('');
      }
      if (!onCancel) await loadCustomers();
      onSuccess?.(res);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappUrl = successInfo && buildTransactionWhatsAppUrl(successInfo.transaction, language, t);
  const successPanel = successInfo && (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 space-y-2 text-sm text-emerald-800">
      <div className="flex items-center gap-2.5">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>{successInfo.message}</span>
      </div>
      {whatsappUrl ? (
        <>
          <p className="text-xs text-slate-600">{t('whatsapp.sender', { phone: WHATSAPP_SENDER })}</p>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-800"
          >
            <MessageCircle className="w-4 h-4" />
            {t('whatsapp.send')}
          </a>
        </>
      ) : (
        <p className="text-xs text-slate-600">{t('whatsapp.invalidPhone')}</p>
      )}
    </div>
  );

  if (onCancel && successInfo) {
    return (
      <div className="space-y-4">
        {successPanel}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t('common.closeModal')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <ErrorAlert message={error} />
      {!lockCustomer && (
        <VehicleSelect
          value={vehicleId}
          disabled={submitting}
          onChange={(id) => {
            setError('');
            setSuccessInfo(null);
            setCustomerId('');
            setCustomers([]);
            if (onVehicleChange) onVehicleChange(id);
            else setFormVehicleId(id);
          }}
        />
      )}

      {successPanel}

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1.5">
          {t('lending.selectCustomer')} <span className="text-red-500">*</span>
        </label>
        <CustomerSelect
          customers={dropdownCustomers}
          value={customerId}
          loading={loadingCustomers}
          disabled={lockCustomer || !vehicleId || submitting}
          mode={mode}
          onChange={(selectedId) => {
            setCustomerId(selectedId);
            setError('');
            setSuccessInfo(null);
          }}
        />
      </div>

      {selectedCustomer && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <Info className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              <strong className="text-slate-900">{selectedCustomer.name}</strong> ({selectedCustomer.phone})
            </span>
          </div>
          <div className="text-slate-600">
            {t('lending.currentOutstanding')}:{' '}
            <strong
              className={`tabular-nums ${
                existingBalance > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {formatCurrency(existingBalance, language)}
            </strong>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            {isRepayment ? t('repayments.amountReceived') : t('lending.amountGiven')}{' '}
            <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-500">
              ₹
            </span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={isRepayment && selectedCustomer ? existingBalance || undefined : undefined}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError('');
              }}
              placeholder="0.00"
              className={`w-full rounded-lg border pl-8 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 tabular-nums ${
                exceedsBalance
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                  : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
              }`}
              required
            />
          </div>
          {exceedsBalance && (
            <p className="mt-1 text-xs text-red-600">
              {t('validation.repaymentExceedsInline', {
                balance: formatCurrency(existingBalance, language),
              })}
            </p>
          )}
          {isRepayment && selectedCustomer && existingBalance > 0 && (
            <button
              type="button"
              onClick={() => setAmount(String(existingBalance))}
              className="mt-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 text-left"
            >
              {t('repayments.settleFullBalance', {
                balance: formatCurrency(existingBalance, language),
              })}
            </button>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            {isRepayment ? t('repayments.paymentDate') : t('lending.transactionDate')}{' '}
            <span className="text-red-500">*</span>
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => {
              if (isRepayment) {
                setCustomers([]);
                setLoadingCustomers(true);
              }
              setDate(e.target.value);
            }}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 tabular-nums"
            required
          />
        </div>
      </div>

      {!isRepayment && (
        <label className="block text-sm font-medium text-slate-700">
          {t('lending.monthlyInterestRate')}
          <input
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={monthlyInterestRate}
            onChange={(e) => setMonthlyInterestRate(e.target.value)}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            required
          />
          <span className="mt-1.5 block text-xs font-normal text-slate-500">
            {t('lending.monthlyInterestTiming')}
          </span>
        </label>
      )}

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1.5">
          {isRepayment ? t('repayments.paymentNotes') : t('lending.notesLabel')}
        </label>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={
            isRepayment ? t('repayments.notesPlaceholder') : t('lending.notesPlaceholder')
          }
          className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 resize-none"
        />
      </div>

      {selectedCustomer && hasValidAmount && !exceedsBalance && (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1.5">
          <div className="flex justify-between gap-2 text-slate-600">
            <span>{t('lending.existingBalance')}</span>
            <span className="tabular-nums font-medium">
              {formatCurrency(existingBalance, language)}
            </span>
          </div>
          <div className="flex justify-between gap-2 text-slate-600">
            <span>{isRepayment ? t('repayments.amountReceived') : t('lending.amountGiven')}</span>
            <span
              className={`tabular-nums font-medium ${
                isRepayment ? 'text-emerald-700' : 'text-blue-700'
              }`}
            >
              {isRepayment ? '−' : '+'} {formatCurrency(numericAmount, language)}
            </span>
          </div>
          <div className="border-t border-slate-200 pt-1.5 flex justify-between gap-2 text-slate-900 font-semibold">
            <span>
              {isRepayment ? t('repayments.remainingBalance') : t('lending.newOutstandingBalance')}
            </span>
            <span className="tabular-nums">{formatCurrency(projectedBalance, language)}</span>
          </div>
        </div>
      )}

      <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            {t('common.cancel')}
          </button>
        )}
        <button
          type="submit"
          disabled={
            submitting ||
            (isRepayment && loadingCustomers) ||
            exceedsBalance ||
            (isRepayment && selectedCustomer && existingBalance <= 0)
          }
          className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white rounded-lg disabled:opacity-50 transition-colors ${
            isRepayment
              ? 'bg-emerald-600 hover:bg-emerald-700'
              : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {isRepayment ? (
            <ArrowDownLeft className="w-4 h-4 shrink-0" />
          ) : (
            <ArrowUpRight className="w-4 h-4 shrink-0" />
          )}
          {submitting
            ? t('common.saving')
            : isRepayment
            ? t('repayments.saveButton')
            : t('lending.saveButton')}
        </button>
      </div>
    </form>
  );
}
