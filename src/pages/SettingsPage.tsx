import React, { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileText, LogIn, LogOut, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useFinanceActions, useFinanceData } from '../context/FinanceContext';
import { ConfirmDialog } from '../components/Modals';
import { CustomDatePicker, CustomSelect, FormattedNumberInput } from '../components/FormControls';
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

  const [name, setName] = useState(state.profile.name);
  const [email, setEmail] = useState(state.profile.email);
  const [currency, setCurrency] = useState<CurrencyCode>(state.profile.currency);
  const [language, setLanguage] = useState<LanguageCode>(state.profile.language);
  const [dateFormat, setDateFormat] = useState<DateFormatOption>(state.profile.dateFormat);
  const [timezone, setTimezone] = useState(state.profile.timezone);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [avatarError, setAvatarError] = useState(false);

  const [rateFrom, setRateFrom] = useState<CurrencyCode>('USD');
  const [rateTo, setRateTo] = useState<CurrencyCode>('UZS');
  const [rateValue, setRateValue] = useState('');
  const [rateDate, setRateDate] = useState(() => getLocalDateString(state.profile.timezone));
  const [rateError, setRateError] = useState('');
  const [savingRate, setSavingRate] = useState(false);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDeleteAccountOpen, setConfirmDeleteAccountOpen] = useState(false);

  const isDirtyRef = useRef(false);
  const lastUidRef = useRef(state.profile.uid);

  // Sync settings form state whenever profile updates from Cloud SQL bootstrap, clear/restore, or sign-out
  useEffect(() => {
    const accountSwitched = lastUidRef.current !== state.profile.uid;
    lastUidRef.current = state.profile.uid;
    setEmail(state.profile.email);
    setAvatarError(false);

    if (accountSwitched || !isDirtyRef.current) {
      isDirtyRef.current = false;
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
    if (!rateDate) {
      setRateError(t(lang, 'errDateRequired'));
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

  const themeLabels: Record<ThemePreference, string> = {
    light: t(lang, 'themeLight'),
    dark: t(lang, 'themeDark'),
    system: t(lang, 'themeSystem'),
  };

  const workspaceLabel = isDemoMode
    ? isDemoFeatureEnabled
      ? t(lang, 'localDemoWorkspace')
      : t(lang, 'localWorkspace')
    : t(lang, 'cloudSqlAccount');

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

      {/* Profile & Preferences Form */}
      <form onSubmit={handleSaveProfile} className="space-y-6">
        <section className="mf-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-serif-display text-2xl font-semibold">
              {t(lang, 'profileSection')}
            </h2>
            <span className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{workspaceLabel}</span>
          </div>

          <div className="flex items-center gap-4">
            {!avatarError && state.profile.avatarUrl ? (
              <img
                src={state.profile.avatarUrl}
                alt={state.profile.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-16 h-16 rounded-2xl object-cover border border-[#E7EBE4] dark:border-[#343D35]"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9] flex items-center justify-center text-lg font-semibold">
                {state.profile.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <div className="text-sm font-semibold">{state.profile.name}</div>
              <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{email}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label htmlFor="settings-name" className="block text-xs font-medium mb-1">
                {t(lang, 'displayName')}
              </label>
              <input
                id="settings-name"
                type="text"
                value={name}
                onChange={(e) => {
                  isDirtyRef.current = true;
                  setName(e.target.value);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm"
              />
            </div>
            <div>
              <label htmlFor="settings-email" className="block text-xs font-medium mb-1">
                {t(lang, 'email')}
              </label>
              <input
                id="settings-email"
                type="email"
                value={email}
                disabled
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#EFF2EC]/50 dark:bg-[#272F29]/50 text-sm text-[#747E75] dark:text-[#ABB4AA]"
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
                  isDirtyRef.current = true;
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
                  isDirtyRef.current = true;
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
                  isDirtyRef.current = true;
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
                  isDirtyRef.current = true;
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

          <div className="pt-2">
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

      {/* Appearance */}
      <section className="mf-card p-6 space-y-3">
        <h2 className="font-serif-display text-2xl font-semibold">
          {t(lang, 'appearanceSection')}
        </h2>
        <div className="grid grid-cols-3 gap-3 max-w-md">
          {(['light', 'dark', 'system'] as ThemePreference[]).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setTheme(opt)}
              className={`py-2.5 px-4 rounded-xl border text-xs font-semibold transition-colors ${
                state.profile.theme === opt
                  ? 'border-[#718A75] bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9]'
                  : 'border-[#E7EBE4] dark:border-[#343D35] text-[#747E75] dark:text-[#ABB4AA]'
              }`}
            >
              {themeLabels[opt]}
            </button>
          ))}
        </div>
      </section>

      {/* Exchange Rates */}
      <section className="mf-card p-6 space-y-4">
        <div>
          <h2 className="font-serif-display text-2xl font-semibold">
            {t(lang, 'exchangeRatesSection')}
          </h2>
          <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-0.5">
            {t(lang, 'exchangeRatesSubtitle')}
          </p>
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

      {/* Data */}
      <section className="mf-card p-6 space-y-4">
        <h2 className="font-serif-display text-2xl font-semibold">{t(lang, 'dataSection')}</h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportTransactions}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'exportTransactions')} (CSV)</span>
          </button>
          <button
            type="button"
            onClick={handleExportTransactionsExcel}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#6D967B] dark:text-[#86B194]" />
            <span>Transactions (Excel)</span>
          </button>
          <button
            type="button"
            onClick={handleExportTransactionsPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-[#C98275] dark:text-[#D69689]" />
            <span>Transactions (PDF)</span>
          </button>
          <button
            type="button"
            onClick={handleExportAnalyticsExcel}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#6D967B] dark:text-[#86B194]" />
            <span>Analytics (Excel)</span>
          </button>
          <button
            type="button"
            onClick={handleExportAnalyticsPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-[#C98275] dark:text-[#D69689]" />
            <span>Analytics (PDF)</span>
          </button>
          <button
            type="button"
            onClick={handleExportAnalytics}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'exportAnalytics')} (JSON)</span>
          </button>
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
      </section>

      {/* Account */}
      <section className="mf-card p-6 space-y-4">
        <h2 className="font-serif-display text-2xl font-semibold">{t(lang, 'accountSection')}</h2>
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
            <button
              type="button"
              onClick={signOutUser}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t(lang, 'logout')}</span>
            </button>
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
