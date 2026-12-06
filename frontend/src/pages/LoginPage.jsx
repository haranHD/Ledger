import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Landmark, Lock, Mail } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { extractErrorMessage } from '../services/api';
import ErrorAlert from '../components/ErrorAlert';
import LanguageSwitcher from '../components/common/LanguageSwitcher';

export default function LoginPage() {
  const { isAuthenticated, loading, login } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [email, setEmail] = useState('admin@ledger.local');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!loading && isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError(t('validation.emailAndPasswordRequired'));
      return;
    }

    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(extractErrorMessage(err, 'errors.INVALID_CREDENTIALS'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col px-4 py-6 sm:py-10">
      <div className="w-full max-w-5xl mx-auto flex justify-end mb-6">
        <LanguageSwitcher variant="compact" />
      </div>

      <div className="flex-1 flex flex-col justify-center items-center">
        <div className="w-full max-w-md">
          <div className="flex flex-col items-center text-center mb-8">
            <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm mb-3">
              <Landmark className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              {t('auth.adminTitle')}
            </h1>
            <p className="text-sm text-slate-500 mt-1">{t('common.appTagline')}</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6 sm:p-8">
            <h2 className="text-base font-semibold text-slate-900 mb-1">
              {t('auth.signInHeading')}
            </h2>
            <p className="text-xs text-slate-500 mb-6">{t('auth.signInSubheading')}</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <ErrorAlert message={error} />

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t('auth.emailLabel')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    className="w-full rounded-lg border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t('auth.passwordLabel')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('auth.passwordPlaceholder')}
                    className="w-full rounded-lg border border-slate-300 pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 py-2.5 px-4 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/40 disabled:opacity-50 transition-colors"
              >
                {submitting ? t('auth.loggingIn') : t('auth.login')}
              </button>
            </form>

            <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
              <p className="font-medium text-slate-600 mb-1">
                {t('auth.defaultCredentialsTitle')}
              </p>
              <p>
                {t('auth.defaultCredentialsEmail')}:{' '}
                <code className="text-slate-800">admin@ledger.local</code> &middot;{' '}
                {t('auth.defaultCredentialsPassword')}:{' '}
                <code className="text-slate-800">Admin@1234</code>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
