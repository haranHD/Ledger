import { useState } from 'react';
import { Globe, KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { authService, extractErrorMessage, extractSuccessMessage } from '../services/api';
import LanguageSwitcher from '../components/common/LanguageSwitcher';
import ErrorAlert from '../components/ErrorAlert';

export default function SettingsPage() {
  const { admin } = useAuth();
  const { language, t } = useLanguage();
  const { showToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError(t('validation.passwordsRequired'));
      return;
    }
    if (newPassword.length < 8) {
      setError(t('validation.passwordMinLength'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('validation.passwordsDoNotMatch'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await authService.changePassword({ currentPassword, newPassword });
      showToast(extractSuccessMessage(res, 'notifications.PASSWORD_UPDATED'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-base font-semibold text-slate-900">{t('settings.title')}</h2>
        <p className="text-xs text-slate-500 mt-0.5">{t('settings.subtitle')}</p>
      </div>

      {/* Language Preferences */}
      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-card space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t('settings.languageSectionTitle')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('settings.languageSectionSubtitle')}
            </p>
          </div>
        </div>

        <LanguageSwitcher variant="card" />

        <p className="text-xs text-slate-500">
          {t('settings.languageActive', {
            language: language === 'ta' ? t('common.tamil') : t('common.english'),
          })}
        </p>
      </section>

      {/* Admin Profile */}
      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-card space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t('settings.accountSectionTitle')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('auth.administrator')}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 text-sm">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500">{t('settings.accountName')}</p>
            <p className="font-medium text-slate-900 mt-0.5">{admin?.name}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500">{t('settings.accountEmail')}</p>
            <p className="font-medium text-slate-900 mt-0.5">{admin?.email}</p>
          </div>
        </div>
      </section>

      {/* Security / Change Password */}
      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-card space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t('auth.changePasswordTitle')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('auth.changePasswordSubtitle')}
            </p>
          </div>
        </div>

        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <ErrorAlert message={error} />

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              {t('auth.currentPassword')}
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('auth.newPassword')}
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('auth.confirmNewPassword')}
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                required
              />
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              <KeyRound className="w-4 h-4" />
              {submitting ? t('auth.updatingPassword') : t('auth.updatePassword')}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
