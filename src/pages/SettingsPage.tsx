import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { useFinanceActions, useFinanceData } from '../context/FinanceContext';
import { ConfirmDialog } from '../components/Modals';
import { CustomDatePicker, CustomSelect, FormattedNumberInput } from '../components/FormControls';
import { auth, resetPasswordEmail } from '../lib/firebase';
import {
  calculateCashFlowSummary,
  formatDateDisplay,
  generateTransactionsCsv,
  getLocalDateString,
} from '../utils/finance';
import {
  exportAnalyticsToExcel,
  exportAnalyticsToPdf,
  exportTransactionsToExcel,
  exportTransactionsToPdf,
} from '../utils/exportReports';
import { t } from '../utils/i18n';
import type {
  CurrencyCode,
  DateFormatOption,
  LanguageCode,
  ThemePreference,
} from '../types/finance';

type SettingsTab = 'general' | 'appearance' | 'rates' | 'data' | 'account';

export const SettingsPage: React.FC = () => {
  const { state, isDemoMode, isDemoFeatureEnabled } = useFinanceData();
  const {
    updateProfile,
    setTheme,
    setAuthModalOpen,
    signOutUser,
    clearDemoData,
    restoreDemoData,
    deleteUserAccount,
    addExchangeRate,
    deleteExchangeRate,
    pushToast,
  } = useFinanceActions();

  const lang = state.profile.language;

  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [name, setName] = useState(state.profile.name);
  const [email, setEmail] = useState(state.profile.email);
  const [currency, setCurrency] = useState<CurrencyCode>(state.profile.currency);
  const [language, setLanguage] = useState<LanguageCode>(state.profile.language);
  const [dateFormat, setDateFormat] = useState<DateFormatOption>(state.profile.dateFormat);
  const [timezone, setTimezone] = useState(state.profile.timezone);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [avatarError, setAvatarError] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [rateFrom, setRateFrom] = useState<CurrencyCode>('USD');
  const [rateTo, setRateTo] = useState<CurrencyCode>('UZS');
  const [rateValue, setRateValue] = useState('');
  const [rateDate, setRateDate] = useState(() => getLocalDateString(state.profile.timezone));
  const [rateError, setRateError] = useState('');
  const [savingRate, setSavingRate] = useState(false);
  const [fetchingCbu, setFetchingCbu] = useState(false);

  const [sendingReset, setSendingReset] = useState(false);
  const [updatingAvatar, setUpdatingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDeleteAccountOpen, setConfirmDeleteAccountOpen] = useState(false);

  const isDirtyRef = useRef(false);
  const lastUidRef = useRef(state.profile.uid);

  const markDirty = () => {
    isDirtyRef.current = true;
    setHasUnsavedChanges(true);
  };

  useEffect(() => {
    const accountSwitched = lastUidRef.current !== state.profile.uid;
    lastUidRef.current = state.profile.uid;
    setEmail(state.profile.email);
    setAvatarError(false);

    if (accountSwitched || !isDirtyRef.current) {
      isDirtyRef.current = false;
      setHasUnsavedChanges(false);
      setName(state.profile.name);
      setCurrency(state.profile.currency);
      setLanguage(state.profile.language);
      setDateFormat(state.profile.dateFormat);
      setTimezone(state.profile.timezone);
    }
  }, [
    state.profile.uid,
    state.profile.email,
    state.profile.name,
    state.profile.currency,
    state.profile.language,
    state.profile.dateFormat,
    state.profile.timezone,
  ]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setProfileError('');
    setSavingProfile(true);
    try {
      await updateProfile({
        name: name.trim() || state.profile.name,
        currency,
        language,
        dateFormat,
        timezone,
      });
      isDirtyRef.current = false;
      setHasUnsavedChanges(false);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : t(lang, 'errSaveFailed'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddExchangeRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRate) return;
    setRateError('');
    if (rateFrom === rateTo) {
      setRateError(t(lang, 'errRateDifferentCurrencies'));
      return;
    }
    const numericRate = Number(rateValue);
    if (!Number.isFinite(numericRate) || numericRate <= 0) {
      setRateError(t(lang, 'errRatePositive'));
      return;
    }
    setSavingRate(true);
    try {
      await addExchangeRate({
        fromCurrency: rateFrom,
        toCurrency: rateTo,
        rate: numericRate,
        effectiveDate: rateDate,
      });
      setRateValue('');
    } catch (err) {
      setRateError(err instanceof Error ? err.message : t(lang, 'errSaveFailed'));
    } finally {
      setSavingRate(false);
    }
  };

  const handleFetchCbuRates = async () => {
    if (fetchingCbu) return;
    setRateError('');
    setFetchingCbu(true);
    try {
      const res = await fetch('/api/exchange-rates/live');
      if (!res.ok) {
        throw new Error('Could not load live CBU rates');
      }
      const data = (await res.json()) as {
        date: string;
        rates: Array<{ fromCurrency: CurrencyCode; toCurrency: CurrencyCode; rate: number }>;
      };
      if (!data.rates || data.rates.length === 0) {
        throw new Error('No CBU rates returned');
      }
      const today = getLocalDateString(state.profile.timezone);
      for (const item of data.rates) {
        await addExchangeRate({
          fromCurrency: item.fromCurrency,
          toCurrency: item.toCurrency,
          rate: item.rate,
          effectiveDate: today,
        });
      }
      pushToast(`CBU live rates synced (${data.rates.map((r) => `${r.fromCurrency}: ${r.rate}`).join(', ')})`);
    } catch (err) {
      setRateError(err instanceof Error ? err.message : 'Unable to fetch live CBU rates');
    } finally {
      setFetchingCbu(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!email || sendingReset) return;
    setSendingReset(true);
    try {
      await resetPasswordEmail(email);
      pushToast(`Password reset link sent to ${email}`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to send password reset email', 'error');
    } finally {
      setSendingReset(false);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || updatingAvatar) return;

    setUpdatingAvatar(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read image file'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Invalid image file'));
          img.onload = () => {
            const size = 256;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas not supported'));
              return;
            }
            const minDim = Math.min(img.width, img.height);
            const sx = (img.width - minDim) / 2;
            const sy = (img.height - minDim) / 2;
            ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });

      await updateProfile({ avatarUrl: dataUrl });
      setAvatarError(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update profile picture', 'error');
    } finally {
      setUpdatingAvatar(false);
    }
  };

  const handleUseGoogleAvatar = async () => {
    const photoUrl = auth.currentUser?.photoURL;
    if (!photoUrl || updatingAvatar) return;
    setUpdatingAvatar(true);
    try {
      await updateProfile({ avatarUrl: photoUrl });
      setAvatarError(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to restore Google photo', 'error');
    } finally {
      setUpdatingAvatar(false);
    }
  };

  const handleExportTransactions = () => {
    const csv = generateTransactionsCsv(state.transactions, state.categories, state.wallets);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'moneyflow-transactions.csv';
    a.click();
    URL.revokeObjectURL(url);
    pushToast(t(lang, 'toastExportedTx'));
  };

  const handleExportAnalytics = () => {
    const summary = {
      exportedAt: new Date().toISOString(),
      currency: state.profile.currency,
      walletsCount: state.wallets.length,
      transactionsCount: state.transactions.length,
      savingsGoalsCount: state.savingsGoals.length,
      subscriptionsCount: state.subscriptions.length,
    };
    const blob = new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'moneyflow-analytics-summary.json';
    a.click();
    URL.revokeObjectURL(url);
    pushToast(t(lang, 'toastExportedAnalytics'));
  };

  const handleExportTransactionsExcel = () => {
    exportTransactionsToExcel(state.transactions, state.categories, state.wallets);
    pushToast('Exported transactions to Excel (.xlsx)');
  };

  const handleExportTransactionsPdf = () => {
    exportTransactionsToPdf({
      transactions: state.transactions,
      categories: state.categories,
      wallets: state.wallets,
      currency: state.profile.currency,
    });
    pushToast('Exported transactions to PDF');
  };

  const handleExportAnalyticsExcel = () => {
    const cf = calculateCashFlowSummary(
      state.transactions,
      state.profile.currency,
      state.exchangeRates,
    );
    exportAnalyticsToExcel({
      transactions: state.transactions,
      categories: state.categories,
      wallets: state.wallets,
      currency: state.profile.currency,
      summary: {
        totalIncome: cf.totalIncome,
        totalExpense: cf.totalExpenses,
        netCashFlow: cf.netSavings,
      },
    });
    pushToast('Exported analytics to Excel (.xlsx)');
  };

  const handleExportAnalyticsPdf = () => {
    const cf = calculateCashFlowSummary(
      state.transactions,
      state.profile.currency,
      state.exchangeRates,
    );
    exportAnalyticsToPdf({
      transactions: state.transactions,
      categories: state.categories,
      wallets: state.wallets,
      currency: state.profile.currency,
      summary: {
        totalIncome: cf.totalIncome,
        totalExpense: cf.totalExpenses,
        netCashFlow: cf.netSavings,
      },
    });
    pushToast('Exported analytics to PDF');
  };

  const themeOptions: Array<{
    id: ThemePreference;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'light', label: t(lang, 'themeLight'), icon: Sun },
    { id: 'dark', label: t(lang, 'themeDark'), icon: Moon },
    { id: 'system', label: t(lang, 'themeSystem'), icon: Monitor },
  ];

  const workspaceLabel = isDemoMode
    ? isDemoFeatureEnabled
      ? t(lang, 'localDemoWorkspace')
      : t(lang, 'localWorkspace')
    : t(lang, 'cloudSqlAccount');

  const providers = auth.currentUser?.providerData.map((p) => p.providerId) ?? [];
  const isGoogleUser = providers.includes('google.com');
  const isPasswordUser = providers.includes('password');

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'general', label: t(lang, 'profileSection'), icon: User },
    { id: 'appearance', label: t(lang, 'appearanceSection'), icon: Palette },
    { id: 'rates', label: t(lang, 'exchangeRatesSection'), icon: ArrowLeftRight },
    { id: 'data', label: t(lang, 'dataSection'), icon: Database },
    { id: 'account', label: t(lang, 'accountSection'), icon: Shield },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-serif-display text-4xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
          {t(lang, 'settings')}
        </h1>
        <p className="text-sm text-[#747E75] dark:text-[#ABB4AA] mt-1">
          {t(lang, 'settingsSubtitle')}
        </p>
      </div>

      {/* Tab Navigation */}
      <nav
        aria-label="Settings sections"
        className="mf-card p-1.5 flex items-center gap-1 overflow-x-auto"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9] font-semibold'
                  : 'text-[#747E75] dark:text-[#ABB4AA] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC]/70 dark:hover:bg-[#272F29]/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Tab 1: Profile & Preferences */}
      {activeTab === 'general' && (
        <form onSubmit={handleSaveProfile} className="space-y-6">
          <section className="mf-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-serif-display text-2xl font-semibold">
                {t(lang, 'profileSection')}
              </h2>
              <span className="text-xs px-2.5 py-1 rounded-full bg-[#EFF2EC] dark:bg-[#272F29] text-[#747E75] dark:text-[#ABB4AA]">
                {workspaceLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {!avatarError && state.profile.avatarUrl ? (
                  <img
                    src={state.profile.avatarUrl}
                    alt={state.profile.name}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className="w-14 h-14 rounded-2xl object-cover border border-[#E7EBE4] dark:border-[#343D35] shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9] flex items-center justify-center text-lg font-semibold shrink-0">
                    {state.profile.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="text-sm font-semibold">{state.profile.name}</div>
                  <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">
                    {state.profile.email || '—'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={updatingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] disabled:opacity-60 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{updatingAvatar ? 'Updating...' : 'Change photo'}</span>
                </button>
                {auth.currentUser?.photoURL &&
                  state.profile.avatarUrl !== auth.currentUser.photoURL && (
                    <button
                      type="button"
                      disabled={updatingAvatar}
                      onClick={handleUseGoogleAvatar}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#718A75]/40 text-xs font-medium text-[#5D765F] dark:text-[#A9C2A9] hover:bg-[#E8EEE6]/60 dark:hover:bg-[#273329]/60 disabled:opacity-60 transition-colors"
                    >
                      <span>Use Google photo</span>
                    </button>
                  )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="settings-name" className="block text-xs font-medium mb-1">
                  {t(lang, 'displayName')}
                </label>
                <input
                  id="settings-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    markDirty();
                    setName(e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm"
                />
              </div>
              <div>
                <label htmlFor="settings-email" className="block text-xs font-medium mb-1">
                  {t(lang, 'emailLabel')}
                </label>
                <input
                  id="settings-email"
                  type="email"
                  value={email}
                  disabled
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm text-[#747E75] dark:text-[#ABB4AA] opacity-80 cursor-not-allowed"
                />
              </div>
            </div>
          </section>

          <section className="mf-card p-6 space-y-4">
            <h2 className="font-serif-display text-2xl font-semibold">
              {t(lang, 'preferencesSection')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="settings-currency" className="block text-xs font-medium mb-1">
                  {t(lang, 'defaultCurrency')}
                </label>
                <CustomSelect
                  id="settings-currency"
                  value={currency}
                  onChange={(val) => {
                    markDirty();
                    setCurrency(val as CurrencyCode);
                  }}
                  options={[
                    { value: 'UZS', label: 'UZS (Uzbek Som)' },
                    { value: 'USD', label: 'USD (US Dollar)' },
                    { value: 'EUR', label: 'EUR (Euro)' },
                  ]}
                />
              </div>
              <div>
                <label htmlFor="settings-language" className="block text-xs font-medium mb-1">
                  {t(lang, 'languageLabel')}
                </label>
                <CustomSelect
                  id="settings-language"
                  value={language}
                  onChange={(val) => {
                    markDirty();
                    setLanguage(val as LanguageCode);
                  }}
                  options={[
                    { value: 'en', label: 'English' },
                    { value: 'uz', label: 'Oʻzbekcha (Uzbek)' },
                    { value: 'ru', label: 'Русский (Russian)' },
                  ]}
                />
              </div>
              <div>
                <label htmlFor="settings-date" className="block text-xs font-medium mb-1">
                  {t(lang, 'dateFormatLabel')}
                </label>
                <CustomSelect
                  id="settings-date"
                  value={dateFormat}
                  onChange={(val) => {
                    markDirty();
                    setDateFormat(val as DateFormatOption);
                  }}
                  options={[
                    { value: 'DD.MM.YYYY', label: 'DD.MM.YYYY' },
                    { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
                    { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
                  ]}
                />
              </div>
              <div>
                <label htmlFor="settings-tz" className="block text-xs font-medium mb-1">
                  {t(lang, 'timezoneLabel')}
                </label>
                <CustomSelect
                  id="settings-tz"
                  value={timezone}
                  onChange={(val) => {
                    markDirty();
                    setTimezone(val);
                  }}
                  options={[
                    { value: 'Asia/Tashkent', label: 'Asia/Tashkent (UTC+5)' },
                    { value: 'Asia/Samarkand', label: 'Asia/Samarkand (UTC+5)' },
                    { value: 'Europe/London', label: 'Europe/London' },
                    { value: 'America/New_York', label: 'America/New_York' },
                  ]}
                />
              </div>
            </div>

            {profileError && (
              <p role="alert" className="text-xs text-[#C98275] dark:text-[#D69689] bg-[#C98275]/10 rounded-xl px-3 py-2">
                {profileError}
              </p>
            )}

            <div className="flex items-center justify-end gap-3">
              {hasUnsavedChanges && (
                <span className="text-xs text-[#BEA16D] dark:text-[#D0B37C] font-medium">
                  Unsaved changes
                </span>
              )}
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] text-xs font-semibold text-white dark:text-[#171B18] disabled:opacity-60 transition-colors"
              >
                {savingProfile ? t(lang, 'saving') : t(lang, 'savePreferences')}
              </button>
            </div>
          </section>
        </form>
      )}

      {/* Tab 2: Appearance */}
      {activeTab === 'appearance' && (
        <section className="mf-card p-6 space-y-4">
          <h2 className="font-serif-display text-2xl font-semibold">{t(lang, 'appearanceSection')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = state.profile.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  className={`flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl border text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#718A75] bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9]'
                      : 'border-[#E7EBE4] dark:border-[#343D35] text-[#747E75] dark:text-[#ABB4AA] hover:bg-[#EFF2EC]/50 dark:hover:bg-[#272F29]/50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Tab 3: Exchange Rates */}
      {activeTab === 'rates' && (
        <section className="mf-card p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif-display text-2xl font-semibold">
                {t(lang, 'exchangeRatesSection')}
              </h2>
              <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-0.5">
                {t(lang, 'exchangeRatesSubtitle')}
              </p>
            </div>
            <button
              type="button"
              disabled={fetchingCbu}
              onClick={handleFetchCbuRates}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#718A75]/40 bg-[#E8EEE6]/70 dark:bg-[#273329]/70 text-xs font-semibold text-[#5D765F] dark:text-[#A9C2A9] hover:bg-[#E8EEE6] dark:hover:bg-[#273329] disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${fetchingCbu ? 'animate-spin' : ''}`} />
              <span>{fetchingCbu ? 'Fetching CBU...' : 'Fetch Live CBU Rates'}</span>
            </button>
          </div>

          <form onSubmit={handleAddExchangeRate} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
            <div>
              <label htmlFor="rate-from" className="block text-xs font-medium mb-1">
                {t(lang, 'fromCurrency')}
              </label>
              <CustomSelect
                id="rate-from"
                value={rateFrom}
                onChange={(val) => setRateFrom(val as CurrencyCode)}
                className="!py-2"
                options={[
                  { value: 'USD', label: 'USD' },
                  { value: 'EUR', label: 'EUR' },
                  { value: 'UZS', label: 'UZS' },
                ]}
              />
            </div>
            <div>
              <label htmlFor="rate-to" className="block text-xs font-medium mb-1">
                {t(lang, 'toCurrency')}
              </label>
              <CustomSelect
                id="rate-to"
                value={rateTo}
                onChange={(val) => setRateTo(val as CurrencyCode)}
                className="!py-2"
                options={[
                  { value: 'UZS', label: 'UZS' },
                  { value: 'USD', label: 'USD' },
                  { value: 'EUR', label: 'EUR' },
                ]}
              />
            </div>
            <div>
              <label htmlFor="rate-value" className="block text-xs font-medium mb-1">
                {t(lang, 'rateLabel')}
              </label>
              <FormattedNumberInput
                id="rate-value"
                value={rateValue}
                onChange={setRateValue}
                allowDecimal
                placeholder="12,850"
                className="!py-2"
              />
            </div>
            <div>
              <label htmlFor="rate-date" className="block text-xs font-medium mb-1">
                {t(lang, 'effectiveDateLabel')}
              </label>
              <CustomDatePicker
                id="rate-date"
                value={rateDate}
                onChange={setRateDate}
                className="!py-2"
              />
            </div>
            <button
              type="submit"
              disabled={savingRate}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] text-xs font-semibold text-white dark:text-[#171B18] disabled:opacity-60 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{savingRate ? t(lang, 'saving') : t(lang, 'addRateBtn')}</span>
            </button>
          </form>

          {rateError && (
            <p role="alert" className="text-xs text-[#C98275] dark:text-[#D69689] bg-[#C98275]/10 rounded-xl px-3 py-2">
              {rateError}
            </p>
          )}

          {state.exchangeRates.length === 0 ? (
            <p className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'noExchangeRates')}</p>
          ) : (
            <ul className="divide-y divide-[#E7EBE4] dark:divide-[#343D35]">
              {state.exchangeRates.map((r) => (
                <li key={r.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="tabular-nums">
                    <span className="font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                      {t(lang, 'ratePreview', {
                        from: r.fromCurrency,
                        rate: r.rate,
                        to: r.toCurrency,
                      })}
                    </span>
                    <span className="text-[#747E75] dark:text-[#ABB4AA] ml-2">
                      ({formatDateDisplay(r.effectiveDate, state.profile.dateFormat)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteExchangeRate(r.id)}
                    aria-label={`${t(lang, 'deleteBtn')} ${r.fromCurrency}/${r.toCurrency}`}
                    className="p-1.5 rounded-lg text-[#747E75] hover:text-[#C98275] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Tab 4: Data & Exports */}
      {activeTab === 'data' && (
        <section className="mf-card p-6 space-y-5">
          <h2 className="font-serif-display text-2xl font-semibold">{t(lang, 'dataSection')}</h2>

          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#747E75] dark:text-[#ABB4AA]">
              {t(lang, 'transactions')}
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleExportTransactions}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={handleExportTransactionsExcel}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#6D967B] dark:text-[#86B194]" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={handleExportTransactionsPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-[#C98275] dark:text-[#D69689]" />
                <span>PDF Report</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#E7EBE4] dark:border-[#343D35]">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#747E75] dark:text-[#ABB4AA]">
              {t(lang, 'analytics')}
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleExportAnalyticsExcel}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#6D967B] dark:text-[#86B194]" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={handleExportAnalyticsPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-[#C98275] dark:text-[#D69689]" />
                <span>PDF Report</span>
              </button>
              <button
                type="button"
                onClick={handleExportAnalytics}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON Summary</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#E7EBE4] dark:border-[#343D35]">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#C98275] dark:text-[#D69689]">
              Workspace Management
            </div>
            <div className="flex flex-wrap gap-2.5">
              {isDemoFeatureEnabled && (
                <button
                  type="button"
                  onClick={restoreDemoData}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t(lang, 'restoreExampleData')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#C98275]/40 text-xs font-medium text-[#C98275] dark:text-[#D69689] hover:bg-[#C98275]/10 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t(lang, 'clearFinancialData')}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Tab 5: Account & Security */}
      {activeTab === 'account' && (
        <section className="mf-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif-display text-2xl font-semibold">{t(lang, 'accountSection')}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs px-2.5 py-1 rounded-full bg-[#EFF2EC] dark:bg-[#272F29] text-[#747E75] dark:text-[#ABB4AA]">
                {workspaceLabel}
              </span>
              {!isDemoMode && isGoogleUser && (
                <span className="text-xs px-2.5 py-1 rounded-full bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9] font-medium">
                  Google Connected
                </span>
              )}
              {!isDemoMode && isPasswordUser && (
                <span className="text-xs px-2.5 py-1 rounded-full bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9] font-medium">
                  Email & Password
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {isDemoMode ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] text-xs font-semibold text-white dark:text-[#171B18] transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{t(lang, 'signInRegister')}</span>
              </button>
            ) : (
              <>
                {isPasswordUser && email && (
                  <button
                    type="button"
                    disabled={sendingReset}
                    onClick={handleSendPasswordReset}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] disabled:opacity-60 transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{sendingReset ? 'Sending...' : 'Send Password Reset Email'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={signOutUser}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t(lang, 'logout')}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setConfirmDeleteAccountOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#C98275]/40 text-xs font-medium text-[#C98275] dark:text-[#D69689] hover:bg-[#C98275]/10 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t(lang, 'deleteAccount')}</span>
            </button>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={confirmClearOpen}
        title={t(lang, 'clearDataTitle')}
        message={t(lang, 'clearDataMsg')}
        confirmLabel={t(lang, 'clearDataBtn')}
        danger
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={async () => {
          await clearDemoData();
          setConfirmClearOpen(false);
        }}
      />

      <ConfirmDialog
        open={confirmDeleteAccountOpen}
        title={t(lang, 'deleteAccountTitle')}
        message={t(lang, 'deleteAccountMsg')}
        confirmLabel={t(lang, 'deleteAccount')}
        danger
        onCancel={() => setConfirmDeleteAccountOpen(false)}
        onConfirm={async () => {
          await deleteUserAccount();
          setConfirmDeleteAccountOpen(false);
        }}
      />
    </div>
  );
};
