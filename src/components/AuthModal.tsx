import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  registerWithEmail,
  resetPasswordEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUi,
} from '../context/FinanceContext';
import { t } from '../utils/i18n';

type AuthMode = 'login' | 'register' | 'forgot';

function mapFirebaseError(err: unknown, lang: 'en' | 'uz' | 'ru', fallbackKey: string): string {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : '';
  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return t(lang, 'errEmailAuthDisabled');
  }
  if (code === 'auth/email-already-in-use' || msg.includes('email-already-in-use')) {
    return t(lang, 'errEmailInUse');
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    msg.includes('invalid-credential')
  ) {
    return t(lang, 'errInvalidCredentials');
  }
  if (code === 'auth/too-many-requests' || msg.includes('too-many-requests')) {
    return t(lang, 'errTooManyRequests');
  }
  return msg || t(lang, fallbackKey);
}

export const AuthModal: React.FC = () => {
  const { state, isDemoFeatureEnabled } = useFinanceData();
  const { authModalOpen } = useFinanceUi();
  const { setAuthModalOpen, pushToast } = useFinanceActions();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!authModalOpen) return null;

  const lang = state.profile.language;

  const handleGoogleSignIn = async () => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await signInWithGoogle(rememberMe);
      pushToast(t(lang, 'toastSignedInGoogle'));
      setAuthModalOpen(false);
    } catch (err) {
      setError(mapFirebaseError(err, lang, 'errGoogleAuthFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(t(lang, 'errInvalidEmail'));
      return;
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      try {
        await resetPasswordEmail(trimmedEmail);
        pushToast(t(lang, 'toastResetSent'));
        setMode('login');
      } catch (err) {
        setError(mapFirebaseError(err, lang, 'errResetEmailFailed'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setError(t(lang, 'errPasswordLength'));
      return;
    }

    if (mode === 'register') {
      if (!name.trim()) {
        setError(t(lang, 'errFullNameRequired'));
        return;
      }
      if (password !== confirmPassword) {
        setError(t(lang, 'errPasswordsMismatch'));
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(trimmedEmail, password, rememberMe);
        pushToast(t(lang, 'toastWelcomeBack'));
      } else {
        await registerWithEmail(name.trim(), trimmedEmail, password, rememberMe);
        pushToast(t(lang, 'toastAccountCreated'));
      }
      setAuthModalOpen(false);
    } catch (err) {
      setError(mapFirebaseError(err, lang, 'errAuthFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-[22px] bg-[#FFFFFF] dark:bg-[#202722] border border-[#E7EBE4] dark:border-[#343D35] shadow-xl p-6 sm:p-7 relative">
        <button
          type="button"
          onClick={() => setAuthModalOpen(false)}
          aria-label={t(lang, 'closeModal')}
          className="absolute top-5 right-5 p-1.5 rounded-xl text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mb-5">
          <div className="text-[11px] font-semibold tracking-widest uppercase text-[#718A75] dark:text-[#91AA91]">
            MoneyFlow
          </div>
          <h3
            id="auth-modal-title"
            className="font-serif-display text-3xl font-semibold text-[#29322C] dark:text-[#EFF2ED] mt-1"
          >
            {mode === 'login' && `${t(lang, 'welcomeBack')}.`}
            {mode === 'register' && t(lang, 'authBeginCalmly')}
            {mode === 'forgot' && t(lang, 'authResetAccess')}
          </h3>
          <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-1">
            {mode === 'login' && t(lang, 'authLoginSubtitle')}
            {mode === 'register' && t(lang, 'authRegisterSubtitle')}
            {mode === 'forgot' && t(lang, 'authForgotSubtitle')}
          </p>
        </div>

        {mode !== 'forgot' && (
          <div className="mb-4">
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleSignIn}
              className="w-full py-2.5 px-4 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#272F29] hover:bg-[#EFF2EC] dark:hover:bg-[#313B32] text-sm font-medium text-[#29322C] dark:text-[#EFF2ED] flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>{t(lang, 'continueWithGoogle')}</span>
            </button>

            <div className="flex items-center gap-3 my-4 text-[11px] text-[#747E75]">
              <span className="flex-1 h-px bg-[#E7EBE4] dark:bg-[#343D35]" />
              <span>{t(lang, 'orWithEmail')}</span>
              <span className="flex-1 h-px bg-[#E7EBE4] dark:bg-[#343D35]" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] mb-1">
                {t(lang, 'fullName')}
              </label>
              <input
                id="auth-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ro'zmamatov Shaxriyor"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm text-[#29322C] dark:text-[#EFF2ED] focus:outline-none focus:ring-2 focus:ring-[#718A75]"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] mb-1">
              {t(lang, 'email')}
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm text-[#29322C] dark:text-[#EFF2ED] focus:outline-none focus:ring-2 focus:ring-[#718A75]"
            />
          </div>

          {mode !== 'forgot' && (
            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] mb-1">
                {t(lang, 'password')}
              </label>
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm text-[#29322C] dark:text-[#EFF2ED] focus:outline-none focus:ring-2 focus:ring-[#718A75]"
              />
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label htmlFor="auth-confirm" className="block text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] mb-1">
                {t(lang, 'confirmPassword')}
              </label>
              <input
                id="auth-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm text-[#29322C] dark:text-[#EFF2ED] focus:outline-none focus:ring-2 focus:ring-[#718A75]"
              />
            </div>
          )}

          {mode !== 'forgot' && (
            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 text-[#747E75] dark:text-[#ABB4AA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-[#E7EBE4] accent-[#718A75]"
                />
                <span>{t(lang, 'rememberMe')}</span>
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('forgot');
                  }}
                  className="text-[#718A75] dark:text-[#91AA91] hover:underline"
                >
                  {t(lang, 'forgotPassword')}
                </button>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-[#C98275] dark:text-[#D69689] bg-[#C98275]/10 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] dark:hover:bg-[#A9C2A9] text-sm font-medium text-white dark:text-[#171B18] transition-colors disabled:opacity-60"
          >
            {submitting
              ? t(lang, 'pleaseWait')
              : mode === 'login'
                ? t(lang, 'signIn')
                : mode === 'register'
                  ? t(lang, 'createAccountBtn')
                  : t(lang, 'sendResetLink')}
          </button>
        </form>

        <div className="mt-4 pt-3 border-t border-[#E7EBE4] dark:border-[#343D35] flex items-center justify-between text-xs text-[#747E75] dark:text-[#ABB4AA]">
          {mode === 'login' ? (
            <button
              type="button"
              onClick={() => {
                setError('');
                setMode('register');
              }}
              className="hover:text-[#29322C] dark:hover:text-[#EFF2ED]"
            >
              {t(lang, 'needAccount')}{' '}
              <span className="text-[#5D765F] dark:text-[#A9C2A9] font-medium">
                {t(lang, 'registerLink')}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setError('');
                setMode('login');
              }}
              className="hover:text-[#29322C] dark:hover:text-[#EFF2ED]"
            >
              {t(lang, 'alreadyHaveAccount')}{' '}
              <span className="text-[#5D765F] dark:text-[#A9C2A9] font-medium">
                {t(lang, 'signIn')}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="hover:text-[#29322C] dark:hover:text-[#EFF2ED]"
          >
            {isDemoFeatureEnabled ? t(lang, 'continueDemo') : t(lang, 'continueLocally')}
          </button>
        </div>
      </div>
    </div>
  );
};
