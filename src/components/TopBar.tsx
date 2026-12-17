import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  LogIn,
  LogOut,
  Minus,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUi,
} from '../context/FinanceContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatMonthLabel } from '../utils/finance';
import { t } from '../utils/i18n';
import type { AppPage } from '../types/finance';

interface TopBarProps {
  onQuickAddExpense: () => void;
  onQuickAddIncome: () => void;
}

const PAGE_TITLE_KEYS: Record<AppPage, string> = {
  dashboard: 'dashboard',
  transactions: 'transactions',
  analytics: 'analytics',
  budgets: 'budgets',
  savings: 'savingsGoals',
  categories: 'categories',
  wallets: 'wallets',
  subscriptions: 'subscriptionsBills',
  settings: 'settings',
  admin: 'Admin Panel',
};

export const TopBar: React.FC<TopBarProps> = ({ onQuickAddExpense, onQuickAddIncome }) => {
  const { state, isDemoMode, isDemoFeatureEnabled } = useFinanceData();
  const { activePage, selectedMonth, globalSearch } = useFinanceUi();
  const {
    setActivePage,
    setGlobalSearch,
    setTheme,
    setAuthModalOpen,
    signOutUser,
    markNotificationRead,
    markAllNotificationsRead,
  } = useFinanceActions();

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchDraft, setSearchDraft] = useState(globalSearch);
  const debouncedSearch = useDebouncedValue(searchDraft, 220);

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSearchDraft(globalSearch);
  }, [globalSearch]);

  useEffect(() => {
    if (debouncedSearch !== globalSearch) {
      setGlobalSearch(debouncedSearch);
    }
  }, [debouncedSearch, globalSearch, setGlobalSearch]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = state.notifications.filter((n) => !n.read).length;
  const lang = state.profile.language;
  const isDark =
    state.profile.theme === 'dark' ||
    (state.profile.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const monthLabel = formatMonthLabel(selectedMonth, lang);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchDraft.trim()) {
      setGlobalSearch(searchDraft);
      setActivePage('transactions');
    }
  };

  return (
    <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 bg-[#F6F7F4]/95 dark:bg-[#171B18]/95 border-b border-[#E7EBE4] dark:border-[#343D35] flex items-center justify-between gap-4">
      {/* Left: Page title & selected month */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="lg:hidden font-serif-display text-lg font-semibold text-[#29322C] dark:text-[#EFF2ED] whitespace-nowrap">
          MoneyFlow
        </span>
        <span className="lg:hidden text-[#747E75]" aria-hidden="true">·</span>
        <h2 className="text-sm sm:text-base font-semibold text-[#29322C] dark:text-[#EFF2ED] truncate">
          {t(lang, PAGE_TITLE_KEYS[activePage])}
        </h2>
        <span className="hidden sm:inline text-[#747E75] dark:text-[#ABB4AA]" aria-hidden="true">·</span>
        <span className="hidden sm:inline text-xs text-[#747E75] dark:text-[#ABB4AA] whitespace-nowrap">
          {monthLabel}
        </span>
      </div>

      {/* Right: Search, Quick Add, Theme, Notifications, Profile */}
      <div className="flex items-center gap-2 shrink-0">
        {searchOpen ? (
          <div className="flex items-center gap-1.5 bg-[#FFFFFF] dark:bg-[#202722] border border-[#E7EBE4] dark:border-[#343D35] rounded-xl px-2.5 py-1.5">
            <Search className="w-3.5 h-3.5 text-[#747E75]" />
            <input
              type="text"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t(lang, 'searchTransactions')}
              aria-label={t(lang, 'searchTransactions')}
              autoFocus
              className="w-36 sm:w-48 bg-transparent text-xs text-[#29322C] dark:text-[#EFF2ED] placeholder:text-[#747E75] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setSearchDraft('');
                setGlobalSearch('');
                setSearchOpen(false);
              }}
              aria-label={t(lang, 'closeSearch')}
              className="text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={t(lang, 'openSearch')}
            title={t(lang, 'openSearch')}
            className="w-9 h-9 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] flex items-center justify-center transition-colors"
          >
            <Search className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onQuickAddExpense}
          className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] transition-colors whitespace-nowrap shrink-0"
        >
          <Minus className="w-3.5 h-3.5 text-[#C98275] dark:text-[#D69689]" />
          <span>{t(lang, 'addExpense')}</span>
        </button>

        <button
          type="button"
          onClick={onQuickAddIncome}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] dark:hover:bg-[#A9C2A9] text-xs font-medium text-white dark:text-[#171B18] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t(lang, 'addIncome')}</span>
          <span className="sm:hidden">{t(lang, 'addShort')}</span>
        </button>

        {/* Theme switcher */}
        <button
          type="button"
          onClick={() => setTheme(isDark ? 'light' : 'dark')}
          aria-label={isDark ? t(lang, 'switchLight') : t(lang, 'switchDark')}
          title={isDark ? t(lang, 'switchLight') : t(lang, 'switchDark')}
          className="w-9 h-9 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] flex items-center justify-center transition-colors"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label={t(lang, 'notifications')}
            className="relative w-9 h-9 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] flex items-center justify-center transition-colors"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#C98275] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-[#FFFFFF] dark:bg-[#202722] border border-[#E7EBE4] dark:border-[#343D35] shadow-lg p-3 z-50">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E7EBE4] dark:border-[#343D35]">
                <span className="text-xs font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                  {t(lang, 'notifications')}
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="text-[11px] font-medium text-[#718A75] dark:text-[#91AA91] hover:underline"
                  >
                    {t(lang, 'markAllRead')}
                  </button>
                )}
              </div>
              {state.notifications.length === 0 ? (
                <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] py-4 text-center">
                  {t(lang, 'allCaughtUp')}
                </p>
              ) : (
                <ul className="space-y-1.5 max-h-64 overflow-y-auto">
                  {state.notifications.map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => markNotificationRead(n.id)}
                        className={`w-full text-left p-2.5 rounded-xl transition-colors ${
                          n.read
                            ? 'opacity-70 hover:bg-[#F6F7F4] dark:hover:bg-[#272F29]'
                            : 'bg-[#EFF2EC]/80 dark:bg-[#272F29]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#29322C] dark:text-[#EFF2ED]">
                            {n.title}
                          </span>
                          <span className="text-[10px] text-[#747E75] tabular-nums">{n.date}</span>
                        </div>
                        <p className="text-[11px] text-[#747E75] dark:text-[#ABB4AA] mt-0.5 leading-relaxed">
                          {n.message}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Profile Menu */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => setProfileOpen((prev) => !prev)}
            aria-label={t(lang, 'accountMenu')}
            className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] hover:bg-[#EFF2EC]/70 dark:hover:bg-[#272F29] transition-colors"
          >
            {!avatarError && state.profile.avatarUrl ? (
              <img
                src={state.profile.avatarUrl}
                alt={state.profile.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-7 h-7 rounded-lg object-cover"
              />
            ) : (
              <div className="w-7 h-7 rounded-lg bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9] flex items-center justify-center text-xs font-semibold">
                {state.profile.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <span className="hidden md:inline text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] max-w-[165px] truncate">
              {state.profile.name}
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-[#FFFFFF] dark:bg-[#202722] border border-[#E7EBE4] dark:border-[#343D35] shadow-lg p-2 z-50">
              <div className="px-2.5 py-2 border-b border-[#E7EBE4] dark:border-[#343D35] mb-1">
                <div className="text-xs font-semibold text-[#29322C] dark:text-[#EFF2ED] truncate">
                  {state.profile.name}
                </div>
                <div className="text-[11px] text-[#747E75] dark:text-[#ABB4AA] truncate">
                  {state.profile.email}
                </div>
                <div className="text-[10px] text-[#718A75] dark:text-[#91AA91] mt-1">
                  {isDemoMode
                    ? isDemoFeatureEnabled
                      ? t(lang, 'exampleWorkspaceLocal')
                      : t(lang, 'localWorkspace')
                    : t(lang, 'cloudSynced')}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActivePage('settings');
                  setProfileOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] hover:bg-[#EFF2EC]/70 dark:hover:bg-[#272F29]"
              >
                <Settings className="w-3.5 h-3.5 text-[#747E75]" />
                <span>{t(lang, 'settings')}</span>
              </button>

              {isDemoMode ? (
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    setAuthModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[#5D765F] dark:text-[#A9C2A9] hover:bg-[#E8EEE6]/70 dark:hover:bg-[#273329]"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>
                    {t(lang, 'signIn')} / {t(lang, 'createAccountLink')}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    signOutUser();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[#C98275] dark:text-[#D69689] hover:bg-[#C98275]/10"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t(lang, 'signOut')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setAuthModalOpen(true);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[#747E75] dark:text-[#ABB4AA] hover:bg-[#EFF2EC]/70 dark:hover:bg-[#272F29]"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>{t(lang, 'accountAccess')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
