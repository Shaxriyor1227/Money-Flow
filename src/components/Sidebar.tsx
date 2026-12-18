import React, { useEffect, useMemo, useState } from 'react';
import { MoneyFlowLogo } from './MoneyFlowLogo';
import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Coins,
  LayoutDashboard,
  Menu,
  Settings,
  ShieldCheck,
  Tag,
  Target,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUi,
} from '../context/FinanceContext';
import { calculateSavingsSummary } from '../utils/finance';
import { t } from '../utils/i18n';
import type { AppPage } from '../types/finance';

interface NavGroup {
  labelKey: string;
  items: Array<{
    id: AppPage;
    labelKey: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: 'overview',
    items: [
      { id: 'dashboard', labelKey: 'dashboard', icon: LayoutDashboard },
      { id: 'transactions', labelKey: 'transactions', icon: ArrowLeftRight },
      { id: 'analytics', labelKey: 'analytics', icon: BarChart3 },
    ],
  },
  {
    labelKey: 'plan',
    items: [
      { id: 'budgets', labelKey: 'budgets', icon: Target },
      { id: 'savings', labelKey: 'savingsGoals', icon: Coins },
      { id: 'categories', labelKey: 'categories', icon: Tag },
    ],
  },
  {
    labelKey: 'money',
    items: [
      { id: 'wallets', labelKey: 'wallets', icon: WalletIcon },
      { id: 'subscriptions', labelKey: 'subscriptionsBills', icon: CalendarClock },
    ],
  },
  {
    labelKey: 'personal',
    items: [{ id: 'settings', labelKey: 'settings', icon: Settings }],
  },
];

export const Sidebar: React.FC = () => {
  const { state, isAdmin } = useFinanceData();
  const { activePage } = useFinanceUi();
  const { setActivePage } = useFinanceActions();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const lang = state.profile.language;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const savingsSummary = useMemo(
    () => calculateSavingsSummary(state.savingsGoals),
    [state.savingsGoals],
  );

  const handleNav = (page: AppPage) => {
    setActivePage(page);
    setMobileDrawerOpen(false);
  };

  const renderSidebarBody = (isMobile = false) => {
    const isCompact = collapsed && !isMobile;
    return (
      <div className="flex flex-col h-full justify-between px-3 py-4">
        <div>
          {/* Brand lockup */}
          <div className={`flex items-center ${isCompact ? 'justify-center' : 'justify-between px-2'} mb-4`}>
            <button
              type="button"
              onClick={() => handleNav('dashboard')}
              className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#718A75] rounded-xl"
              title="MoneyFlow"
            >
              <MoneyFlowLogo className="w-9 h-9 shrink-0" />
              {!isCompact && (
                <div className="min-w-0">
                  <div className="font-serif-display text-xl font-semibold tracking-tight leading-none text-[#29322C] dark:text-[#EFF2ED]">
                    MoneyFlow
                  </div>
                  <div className="text-[11px] text-[#747E75] dark:text-[#ABB4AA] mt-0.5 truncate">
                    {t(lang, 'tagline')}
                  </div>
                </div>
              )}
            </button>
            {!isMobile && !isCompact && (
              <div className="relative group">
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  aria-label={`${t(lang, 'collapseSidebar')} (Ctrl + B)`}
                  title={`${t(lang, 'collapseSidebar')} (Ctrl + B)`}
                  className="p-1.5 rounded-lg text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute right-0 top-full mt-1.5 z-50 whitespace-nowrap px-2.5 py-1 rounded-lg bg-[#29322C] dark:bg-[#EFF2ED] text-[#FFFFFF] dark:text-[#171B18] text-[11px] font-medium shadow-lg flex items-center gap-1.5"
                >
                  <span>{t(lang, 'collapseSidebar')}</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/15 dark:bg-black/10 font-mono text-[10px]">
                    Ctrl + B
                  </kbd>
                </div>
              </div>
            )}
            {isMobile && (
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label={t(lang, 'closeMenu')}
                className="p-1.5 rounded-lg text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED]"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {!isMobile && isCompact && (
            <div className="flex justify-center mb-4">
              <div className="relative group">
                <button
                  type="button"
                  onClick={() => setCollapsed(false)}
                  aria-label={`${t(lang, 'expandSidebar')} (Ctrl + B)`}
                  title={`${t(lang, 'expandSidebar')} (Ctrl + B)`}
                  className="p-1.5 rounded-lg text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <div
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-full top-1/2 -translate-y-1/2 ml-2 z-50 whitespace-nowrap px-2.5 py-1 rounded-lg bg-[#29322C] dark:bg-[#EFF2ED] text-[#FFFFFF] dark:text-[#171B18] text-[11px] font-medium shadow-lg flex items-center gap-1.5"
                >
                  <span>{t(lang, 'expandSidebar')}</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/15 dark:bg-black/10 font-mono text-[10px]">
                    Ctrl + B
                  </kbd>
                </div>
              </div>
            </div>
          )}

          {/* Compact Profile Card */}
          <div
            className={`mb-4 rounded-2xl bg-[#EFF2EC]/80 dark:bg-[#272F29]/80 border border-[#E7EBE4] dark:border-[#343D35] ${
              isCompact ? 'p-2 flex justify-center' : 'p-3'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {!avatarError && state.profile.avatarUrl ? (
                <img
                  src={state.profile.avatarUrl}
                  alt={state.profile.name}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-9 h-9 rounded-full object-cover border border-[#E7EBE4] dark:border-[#343D35] shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-[#E8EEE6] dark:bg-[#202722] text-[#5D765F] dark:text-[#A9C2A9] flex items-center justify-center text-xs font-semibold shrink-0">
                  {state.profile.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              {!isCompact && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] truncate">
                    {state.profile.name}
                  </div>
                  <div className="text-[11px] text-[#747E75] dark:text-[#ABB4AA] truncate">
                    {t(lang, 'welcomeBack')}
                  </div>
                </div>
              )}
            </div>
            {!isCompact && (
              <div className="mt-2.5">
                <div className="flex items-center justify-between text-[11px] text-[#747E75] dark:text-[#ABB4AA] mb-1">
                  <span>{t(lang, 'goalsProgress')}</span>
                  <span className="tabular-nums font-medium text-[#5D765F] dark:text-[#A9C2A9]">
                    {Math.round(savingsSummary.overallProgressPct)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#FFFFFF] dark:bg-[#202722] overflow-hidden">
                  <div
                    className="h-full w-full rounded-full bg-[#718A75] dark:bg-[#91AA91] transition-transform duration-300 origin-left"
                    style={{
                      transform: `scaleX(${Math.max(0, Math.min(1, savingsSummary.overallProgressPct / 100))})`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Navigation Groups */}
          <nav aria-label="Main navigation" className="space-y-3">
            {NAV_GROUPS.map((group) => (
              <div key={group.labelKey}>
                {!isCompact && (
                  <div className="px-2.5 mb-1.5 text-[11px] font-semibold tracking-wider uppercase text-[#747E75] dark:text-[#ABB4AA]">
                    {t(lang, group.labelKey)}
                  </div>
                )}
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activePage === item.id;
                    const label = t(lang, item.labelKey);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleNav(item.id)}
                          title={isCompact ? label : undefined}
                          aria-label={label}
                          aria-current={active ? 'page' : undefined}
                          className={`w-full flex items-center ${
                            isCompact ? 'justify-center px-2' : 'gap-2.5 px-2.5'
                          } py-2 rounded-xl text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9]'
                              : 'text-[#747E75] dark:text-[#ABB4AA] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC]/70 dark:hover:bg-[#272F29]/70'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          {!isCompact && <span className="truncate">{label}</span>}
                        </button>
                      </li>
                    );
                  })}
                  {group.labelKey === 'personal' && isAdmin && (
                    <li>
                      <button
                        type="button"
                        onClick={() => handleNav('admin')}
                        title={isCompact ? 'Admin Panel' : undefined}
                        aria-label="Admin Panel"
                        aria-current={activePage === 'admin' ? 'page' : undefined}
                        className={`w-full flex items-center ${
                          isCompact ? 'justify-center px-2' : 'gap-2.5 px-2.5'
                        } py-2 rounded-xl text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                          activePage === 'admin'
                            ? 'bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9]'
                            : 'text-[#747E75] dark:text-[#ABB4AA] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC]/70 dark:hover:bg-[#272F29]/70'
                        }`}
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        {!isCompact && <span className="truncate">Admin Panel</span>}
                      </button>
                    </li>
                  )}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        {/* Footer note */}
        {!isCompact && (
          <div className="px-2.5 pt-3 mt-3 border-t border-[#E7EBE4] dark:border-[#343D35] text-[11px] text-[#747E75] dark:text-[#ABB4AA]">
            <span>{state.profile.currency}</span>
            <span aria-hidden="true"> · </span>
            <span>{state.profile.timezone}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen overflow-y-auto overflow-x-hidden no-scrollbar border-r border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] transition-[width] duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[232px]'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full bg-[#FFFFFF] dark:bg-[#202722] border-r border-[#E7EBE4] dark:border-[#343D35] overflow-y-auto no-scrollbar">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-[#FFFFFF]/95 dark:bg-[#202722]/95 border-t border-[#E7EBE4] dark:border-[#343D35] flex items-center justify-around px-2"
      >
        {[
          { id: 'dashboard' as AppPage, labelKey: 'homeTab', icon: LayoutDashboard },
          { id: 'transactions' as AppPage, labelKey: 'activityTab', icon: ArrowLeftRight },
          { id: 'budgets' as AppPage, labelKey: 'budgets', icon: Target },
          { id: 'savings' as AppPage, labelKey: 'jarsTab', icon: Coins },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activePage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleNav(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-medium transition-colors ${
                active
                  ? 'text-[#5D765F] dark:text-[#A9C2A9]'
                  : 'text-[#747E75] dark:text-[#ABB4AA]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="whitespace-nowrap">{t(lang, tab.labelKey)}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label={t(lang, 'openAllPages')}
          className="flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-medium text-[#747E75] dark:text-[#ABB4AA]"
        >
          <Menu className="w-4 h-4" />
          <span className="whitespace-nowrap">{t(lang, 'moreTab')}</span>
        </button>
      </nav>
    </>
  );
};
