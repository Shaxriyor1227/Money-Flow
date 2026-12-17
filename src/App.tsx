import React, { Suspense, lazy, memo, useCallback, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, RotateCcw, X } from 'lucide-react';
import {
  FinanceProvider,
  useFinanceActions,
  useFinanceData,
  useFinanceUi,
} from './context/FinanceContext';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardPage } from './pages/DashboardPage';
import { t } from './utils/i18n';
import type {
  Budget,
  Category,
  CategoryType,
  ContributionType,
  SavingsGoal,
  Subscription,
  Transaction,
  TransactionType,
  Wallet,
} from './types/finance';

const TransactionsPage = lazy(() =>
  import('./pages/TransactionsPage').then((m) => ({ default: m.TransactionsPage })),
);
const BudgetsPage = lazy(() =>
  import('./pages/BudgetsPage').then((m) => ({ default: m.BudgetsPage })),
);
const SavingsPage = lazy(() =>
  import('./pages/SavingsPage').then((m) => ({ default: m.SavingsPage })),
);
const CategoriesPage = lazy(() =>
  import('./pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage })),
);
const WalletsPage = lazy(() =>
  import('./pages/WalletsPage').then((m) => ({ default: m.WalletsPage })),
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })),
);
const SubscriptionsPage = lazy(() =>
  import('./pages/SubscriptionsPage').then((m) => ({ default: m.SubscriptionsPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);

const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal })),
);
const TransactionModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.TransactionModal })),
);
const BudgetModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.BudgetModal })),
);
const SavingsGoalModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.SavingsGoalModal })),
);
const ContributionModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.ContributionModal })),
);
const WalletModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.WalletModal })),
);
const CategoryModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.CategoryModal })),
);
const SubscriptionModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.SubscriptionModal })),
);

const PageSkeleton: React.FC = () => (
  <div className="space-y-6" aria-busy="true" aria-label="Loading view">
    <div className="h-32 rounded-[20px] bg-[#EFF2EC] dark:bg-[#202722] animate-pulse" />
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((n) => (
        <div
          key={n}
          className="h-28 rounded-[20px] bg-[#EFF2EC] dark:bg-[#202722] animate-pulse"
        />
      ))}
    </div>
  </div>
);

const ToastRegion = memo(() => {
  const { toasts } = useFinanceUi();
  const { dismissToast } = useFinanceActions();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-16 lg:bottom-6 right-4 sm:right-6 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center justify-between gap-2.5 px-4 py-3 rounded-2xl bg-[#FFFFFF] dark:bg-[#202722] border border-[#E7EBE4] dark:border-[#343D35] shadow-md text-xs font-medium text-[#29322C] dark:text-[#EFF2ED]"
        >
          <div className="flex items-center gap-2">
            {toast.tone === 'error' ? (
              <Info className="w-4 h-4 text-[#C98275] dark:text-[#D69689] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#6D967B] dark:text-[#86B194] shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
});
ToastRegion.displayName = 'ToastRegion';

const AppShell: React.FC = () => {
  const { state, isLoading, loadError } = useFinanceData();
  const { activePage, selectedMonth, authModalOpen } = useFinanceUi();
  const { retryWorkspace } = useFinanceActions();

  const lang = state.profile.language;

  const [txModalState, setTxModalState] = useState<{
    open: boolean;
    type: TransactionType;
    editing: Transaction | null;
  }>({ open: false, type: 'expense', editing: null });

  const [budgetModalState, setBudgetModalState] = useState<{
    open: boolean;
    editing: Budget | null;
  }>({ open: false, editing: null });

  const [goalModalState, setGoalModalState] = useState<{
    open: boolean;
    editing: SavingsGoal | null;
  }>({ open: false, editing: null });

  const [contribModalState, setContribModalState] = useState<{
    goal: SavingsGoal | null;
    mode: ContributionType;
  }>({ goal: null, mode: 'deposit' });

  const [walletModalState, setWalletModalState] = useState<{
    open: boolean;
    editing: Wallet | null;
  }>({ open: false, editing: null });

  const [categoryModalState, setCategoryModalState] = useState<{
    open: boolean;
    defaultType: CategoryType;
    editing: Category | null;
  }>({ open: false, defaultType: 'expense', editing: null });

  const [subModalState, setSubModalState] = useState<{
    open: boolean;
    editing: Subscription | null;
  }>({ open: false, editing: null });

  const openNewTx = useCallback(
    (type: TransactionType = 'expense') =>
      setTxModalState({ open: true, type, editing: null }),
    [],
  );

  const openQuickExpense = useCallback(() => openNewTx('expense'), [openNewTx]);
  const openQuickIncome = useCallback(() => openNewTx('income'), [openNewTx]);
  const openNewWallet = useCallback(
    () => setWalletModalState({ open: true, editing: null }),
    [],
  );

  return (
    <div className="min-h-screen flex bg-[#F6F7F4] dark:bg-[#171B18] text-[#29322C] dark:text-[#EFF2ED]">
      <Sidebar />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          onQuickAddExpense={openQuickExpense}
          onQuickAddIncome={openQuickIncome}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-20 lg:pb-10 max-w-[1440px] w-full mx-auto">
          {loadError && (
            <div
              role="alert"
              className="mb-6 rounded-[20px] border border-[#C98275]/40 bg-[#C98275]/10 px-5 py-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-[#C98275] dark:text-[#D69689] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                    {t(lang, 'cloudSyncErrorTitle')}
                  </div>
                  <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-0.5">
                    {t(lang, 'cloudSyncErrorBody')} ({loadError})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void retryWorkspace()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] text-xs font-semibold text-white dark:text-[#171B18] hover:bg-[#5D765F] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t(lang, 'retryBtn')}</span>
              </button>
            </div>
          )}

          {isLoading ? (
            <PageSkeleton />
          ) : (
            <Suspense fallback={<PageSkeleton />}>
              {activePage === 'dashboard' && (
                <DashboardPage
                  onOpenTransactionModal={openNewTx}
                  onOpenBudgetModal={() => setBudgetModalState({ open: true, editing: null })}
                  onOpenGoalModal={(goal) => setGoalModalState({ open: true, editing: goal ?? null })}
                  onOpenContributeModal={(goal) => setContribModalState({ goal, mode: 'deposit' })}
                  onOpenWalletModal={openNewWallet}
                />
              )}

              {activePage === 'transactions' && (
                <TransactionsPage
                  onAddTransaction={(type) => openNewTx(type ?? 'expense')}
                  onEditTransaction={(tx) =>
                    setTxModalState({ open: true, type: tx.type, editing: tx })
                  }
                />
              )}

              {activePage === 'budgets' && (
                <BudgetsPage
                  onAddBudget={() => setBudgetModalState({ open: true, editing: null })}
                  onEditBudget={(b) => setBudgetModalState({ open: true, editing: b })}
                />
              )}

              {activePage === 'savings' && (
                <SavingsPage
                  onAddGoal={() => setGoalModalState({ open: true, editing: null })}
                  onEditGoal={(g) => setGoalModalState({ open: true, editing: g })}
                  onContribute={(g, mode) => setContribModalState({ goal: g, mode })}
                />
              )}

              {activePage === 'categories' && (
                <CategoriesPage
                  onAddCategory={(type) =>
                    setCategoryModalState({ open: true, defaultType: type, editing: null })
                  }
                  onEditCategory={(cat) =>
                    setCategoryModalState({ open: true, defaultType: cat.type, editing: cat })
                  }
                />
              )}

              {activePage === 'wallets' && (
                <WalletsPage
                  onAddWallet={openNewWallet}
                  onEditWallet={(w) => setWalletModalState({ open: true, editing: w })}
                  onTransfer={() => openNewTx('transfer')}
                />
              )}

              {activePage === 'analytics' && <AnalyticsPage />}

              {activePage === 'subscriptions' && (
                <SubscriptionsPage
                  onAddSubscription={() => setSubModalState({ open: true, editing: null })}
                  onEditSubscription={(s) => setSubModalState({ open: true, editing: s })}
                />
              )}

              {activePage === 'settings' && <SettingsPage />}
              {activePage === 'admin' && <AdminPage />}
            </Suspense>
          )}
        </main>
      </div>

      {/* Lazy-mounted Modals */}
      <Suspense fallback={null}>
        {txModalState.open && (
          <TransactionModal
            open={txModalState.open}
            initialType={txModalState.type}
            editing={txModalState.editing}
            onOpenWalletModal={openNewWallet}
            onClose={() => setTxModalState({ open: false, type: 'expense', editing: null })}
          />
        )}
        {budgetModalState.open && (
          <BudgetModal
            open={budgetModalState.open}
            month={selectedMonth}
            editing={budgetModalState.editing}
            onClose={() => setBudgetModalState({ open: false, editing: null })}
          />
        )}
        {goalModalState.open && (
          <SavingsGoalModal
            open={goalModalState.open}
            editing={goalModalState.editing}
            onClose={() => setGoalModalState({ open: false, editing: null })}
          />
        )}
        {Boolean(contribModalState.goal) && (
          <ContributionModal
            goal={contribModalState.goal}
            initialMode={contribModalState.mode}
            onOpenWalletModal={openNewWallet}
            onClose={() => setContribModalState({ goal: null, mode: 'deposit' })}
          />
        )}
        {walletModalState.open && (
          <WalletModal
            open={walletModalState.open}
            editing={walletModalState.editing}
            onClose={() => setWalletModalState({ open: false, editing: null })}
          />
        )}
        {categoryModalState.open && (
          <CategoryModal
            open={categoryModalState.open}
            defaultType={categoryModalState.defaultType}
            editing={categoryModalState.editing}
            onClose={() =>
              setCategoryModalState({ open: false, defaultType: 'expense', editing: null })
            }
          />
        )}
        {subModalState.open && (
          <SubscriptionModal
            open={subModalState.open}
            editing={subModalState.editing}
            onOpenWalletModal={openNewWallet}
            onClose={() => setSubModalState({ open: false, editing: null })}
          />
        )}
        {authModalOpen && <AuthModal />}
      </Suspense>

      <ToastRegion />
    </div>
  );
};

export default function App() {
  return (
    <FinanceProvider>
      <AppShell />
    </FinanceProvider>
  );
}
