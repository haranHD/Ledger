import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Truck,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeft,
  History,
  FileBarChart2,
  Settings,
  LogOut,
  Menu,
  X,
  Landmark,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import TransactionModal from '../components/TransactionModal';
import LanguageSwitcher from '../components/common/LanguageSwitcher';

export default function DashboardLayout() {
  const { admin, logout } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [txModalMode, setTxModalMode] = useState(null);

  const navItems = [
    { to: '/', label: t('dashboard.title'), icon: LayoutDashboard, end: true },
    { to: '/vehicles', label: t('vehicles.title'), icon: Truck },
    { to: '/customers', label: t('customers.title'), icon: Users },
    { to: '/lending', label: t('lending.navLabel'), icon: ArrowUpRight },
    { to: '/repayment', label: t('repayments.navLabel'), icon: ArrowDownLeft },
    { to: '/transactions', label: t('transactions.title'), icon: History },
    { to: '/reports', label: t('reports.title'), icon: FileBarChart2 },
    { to: '/settings', label: t('settings.title'), icon: Settings },
  ];

  const pageTitle = (() => {
    if (location.pathname === '/') return t('dashboard.overview');
    if (location.pathname.startsWith('/customers/')) return t('ledger.title');
    const match = navItems.find(
      (item) => item.to !== '/' && location.pathname.startsWith(item.to)
    );
    return match ? match.label : t('common.digitalLedger');
  })();

  const handleQuickSuccess = () => {
    window.dispatchEvent(new CustomEvent('ledger:refresh'));
  };

  const handleBack = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
      return;
    }

    if (location.pathname.startsWith('/customers/')) {
      navigate('/customers', { replace: true });
    } else if (location.pathname === '/customers' || new URLSearchParams(location.search).has('vehicleId')) {
      navigate('/vehicles', { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Landmark className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-sm font-semibold text-slate-900 tracking-tight block leading-snug truncate">
                {t('common.appName')}
              </span>
              <span className="text-[11px] text-slate-500 block truncate">
                {t('common.sidebarTagline')}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 shrink-0"
            aria-label={t('common.closeNavigation')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="leading-snug">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Mobile Navigation Language Switcher */}
        <div className="px-3 pb-3 lg:hidden">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">{t('common.language')}</span>
            <LanguageSwitcher variant="compact" />
          </div>
        </div>

        <div className="p-3 border-t border-slate-200">
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {admin?.name || t('auth.administrator')}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{admin?.email}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              title={t('auth.logout')}
              className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-white border border-transparent hover:border-slate-200 transition-colors shrink-0"
              aria-label={t('auth.logout')}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label={t('common.openNavigation')}
            >
              <Menu className="w-5 h-5" />
            </button>
            {location.pathname !== '/' && (
              <button
                type="button"
                onClick={handleBack}
                aria-label={t('common.goBack')}
                title={t('common.goBack')}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <ArrowLeft aria-hidden="true" className="h-5 w-5" />
              </button>
            )}
            <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <LanguageSwitcher variant="compact" className="hidden sm:inline-flex" />

            <button
              type="button"
              onClick={() => setTxModalMode('LENDING')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs sm:text-sm font-medium hover:bg-blue-700 transition-colors shadow-xs whitespace-nowrap"
            >
              <ArrowUpRight className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">{t('dashboard.giveMoney')}</span>
              <span className="md:hidden">{t('dashboard.lendShort')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTxModalMode('REPAYMENT')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white text-slate-700 border border-slate-300 text-xs sm:text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <ArrowDownLeft className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="hidden md:inline">{t('dashboard.receivePayment')}</span>
              <span className="md:hidden">{t('dashboard.repayShort')}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <TransactionModal
        isOpen={Boolean(txModalMode)}
        mode={txModalMode || 'LENDING'}
        onClose={() => setTxModalMode(null)}
        onSuccess={handleQuickSuccess}
      />
    </div>
  );
}
