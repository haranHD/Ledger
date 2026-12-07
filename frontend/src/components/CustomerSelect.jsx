import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, User } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { formatCurrency } from '../utils/formatCurrency';

export default function CustomerSelect({
  customers = [],
  value = '',
  onChange,
  loading = false,
  disabled = false,
  mode = 'LENDING',
  showVehicle = false,
}) {
  const { language, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c._id === value) || null,
    [customers, value]
  );

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.customerId.toLowerCase().includes(q) ||
        String(c.phone || '').toLowerCase().includes(q)
    );
  }, [customers, query]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };

    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 10);
    } else {
      setQuery('');
    }
  }, [open]);

  const handleSelect = (customerId) => {
    onChange?.(customerId);
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (!disabled && !loading) setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((idx) =>
        filteredCustomers.length ? (idx + 1) % filteredCustomers.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((idx) =>
        filteredCustomers.length
          ? (idx - 1 + filteredCustomers.length) % filteredCustomers.length
          : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredCustomers[highlightedIndex];
      if (target) handleSelect(target._id);
    }
  };

  const isRepayment = mode === 'REPAYMENT';

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <button
        type="button"
        disabled={disabled || loading}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`w-full flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors focus:outline-none focus:ring-2 ${
          open
            ? 'border-blue-600 ring-2 ring-blue-600/20 bg-white'
            : 'border-slate-300 bg-white hover:border-slate-400 focus:border-blue-600 focus:ring-blue-600/20'
        } disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
            <User className="w-3.5 h-3.5" />
          </div>
          {loading ? (
            <span className="text-slate-400 truncate">{t('lending.loadingCustomers')}</span>
          ) : selectedCustomer ? (
            <div className="flex items-center justify-between gap-2 min-w-0 flex-1">
              <div className="truncate">
                <span className="font-medium text-slate-900">{selectedCustomer.name}</span>
                <span className="ml-1.5 text-xs text-slate-500 font-mono">
                  ({selectedCustomer.customerId})
                </span>
              </div>
              <span
                className={`text-xs font-semibold tabular-nums shrink-0 px-2 py-0.5 rounded-full border ${
                  Number(selectedCustomer.outstandingBalance) > 0
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {formatCurrency(selectedCustomer.outstandingBalance, language)}
              </span>
            </div>
          ) : (
            <span className="text-slate-400 truncate">{t('lending.chooseCustomer')}</span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-blue-600' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1.5 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
        >
          <div className="p-2 border-b border-slate-100 bg-slate-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('lending.searchCustomerPlaceholder')}
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
            {filteredCustomers.length === 0 ? (
              <div className="py-6 px-4 text-center text-xs text-slate-500">
                {customers.length === 0 && isRepayment && !query.trim()
                  ? t('repayments.noCustomersWithPending')
                  : t('lending.noCustomerMatch')}
              </div>
            ) : (
              filteredCustomers.map((customer, index) => {
                const isSelected = customer._id === value;
                const isHighlighted = index === highlightedIndex;
                const balance = Number(customer.outstandingBalance || 0);
                const zeroForRepay = isRepayment && balance <= 0;

                return (
                  <button
                    key={customer._id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    onClick={() => handleSelect(customer._id)}
                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-blue-50/80'
                        : isHighlighted
                        ? 'bg-slate-50'
                        : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-blue-600 text-white' : 'text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium truncate ${
                            zeroForRepay ? 'text-slate-500' : 'text-slate-900'
                          }`}
                        >
                          {customer.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate tabular-nums">
                          <span className="font-mono">{customer.customerId}</span> &middot;{' '}
                          {customer.phone}
                          {showVehicle && customer.vehicleId?.name && ` · ${customer.vehicleId.name}`}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums border ${
                          balance > 0
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {formatCurrency(balance, language)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
