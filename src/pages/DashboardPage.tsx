import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  Wallet as WalletIcon,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUi,
} from '../context/FinanceContext';
import { CategoryIcon } from '../components/CategoryIcon';
import { CustomMonthPicker } from '../components/FormControls';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { SavingsJarIllustration } from '../components/SavingsJarIllustration';
import { getCurrentMonthKey } from '../data/demoData';
import {
  calculateBudgetStatuses,
  calculateBudgetSummary,
  calculateCategoryBreakdown,
  calculateMonthSummary,
  calculateMonthlyRecurringDetailed,
  calculateTotalBalanceDetailed,
  formatCurrencyBuckets,
  formatDateDisplay,
  formatMoney,
  formatMonthLabel,
  getLocalDateString,
  getMonthKey,
} from '../utils/finance';
import { t } from '../utils/i18n';
import type { Category, SavingsGoal, TransactionType } from '../types/finance';

const DashboardDonutChart = lazy(() => import('../components/DashboardDonutChart'));

interface DashboardPageProps {
  onOpenTransactionModal: (type: TransactionType) => void;
  onOpenBudgetModal: () => void;
  onOpenGoalModal: (goal?: SavingsGoal | null) => void;
  onOpenContributeModal: (goal: SavingsGoal) => void;
  onOpenWalletModal: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onOpenTransactionModal,
  onOpenBudgetModal,
  onOpenGoalModal,
  onOpenContributeModal,
  onOpenWalletModal,
}) => {
  const { state } = useFinanceData();
  const { selectedMonth } = useFinanceUi();
  const { setSelectedMonth, setActivePage, markSubscriptionPaid } = useFinanceActions();

  const [payingSubId, setPayingSubId] = useState<number | null>(null);
  const currency = state.profile.currency;
  const lang = state.profile.language;
  const tz = state.profile.timezone;
  const todayStr = getLocalDateString(tz);

  const categoryMap = useMemo(() => {
    const map = new Map<number, Category>();
    for (let i = 0; i < state.categories.length; i++) {
      map.set(state.categories[i].id, state.categories[i]);
    }
    return map;
  }, [state.categories]);

  const balanceDetail = useMemo(
    () =>
      calculateTotalBalanceDetailed(
        state.wallets,
        state.transactions,
        state.savingsContributions,
        currency,
        state.exchangeRates,
        todayStr,
      ),
    [state.wallets, state.transactions, state.savingsContributions, currency, state.exchangeRates, todayStr],
  );
  const totalBalance = balanceDetail.total;

  const monthSummary = useMemo(
    () =>
      calculateMonthSummary(
        state.transactions,
        selectedMonth,
        currency,
        state.exchangeRates,
      ),
    [state.transactions, selectedMonth, currency, state.exchangeRates],
  );

  const monthTransactions = useMemo(
    () => state.transactions.filter((tx) => getMonthKey(tx.date) === selectedMonth),
    [state.transactions, selectedMonth],
  );

  const budgetStatuses = useMemo(
    () =>
      calculateBudgetStatuses(
        state.budgets,
        state.categories,
        state.transactions,
        selectedMonth,
        currency,
        state.exchangeRates,
      ),
    [state.budgets, state.categories, state.transactions, selectedMonth, currency, state.exchangeRates],
  );

  const budgetSummary = useMemo(
    () =>
      calculateBudgetSummary(
        budgetStatuses,
        state.transactions,
        selectedMonth,
        currency,
        state.exchangeRates,
      ),
    [budgetStatuses, state.transactions, selectedMonth, currency, state.exchangeRates],
  );

  const expenseBreakdown = useMemo(
    () =>
      calculateCategoryBreakdown(
        monthTransactions,
        state.categories,
        'expense',
        currency,
        state.exchangeRates,
      ),
    [monthTransactions, state.categories, currency, state.exchangeRates],
  );

  const recurringDetail = useMemo(
    () =>
      calculateMonthlyRecurringDetailed(
        state.subscriptions,
        currency,
        state.exchangeRates,
        todayStr,
      ),
    [state.subscriptions, currency, state.exchangeRates, todayStr],
  );

  const groupedRecent = useMemo(() => {
    const recentTxs = [...state.transactions]
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
      .slice(0, 7);

    return recentTxs.reduce<Array<{ date: string; items: typeof recentTxs }>>((groups, tx) => {
      const last = groups[groups.length - 1];
      if (last && last.date === tx.date) {
        last.items.push(tx);
      } else {
        groups.push({ date: tx.date, items: [tx] });
      }
      return groups;
    }, []);
  }, [state.transactions]);

  const upcomingSubs = useMemo(
    () =>
      state.subscriptions
        .filter((s) => s.isActive)
        .sort((a, b) => a.nextPaymentDate.localeCompare(b.nextPaymentDate))
        .slice(0, 6),
    [state.subscriptions],
  );

  const balanceTrendPct =
    totalBalance > 0 ? Math.round((monthSummary.netSavings / totalBalance) * 1000) / 10 : 0;

  const isBrandNewWorkspace =
    state.wallets.length === 0 &&
    state.transactions.length === 0 &&
    state.budgets.length === 0 &&
    state.savingsGoals.length === 0;

  return (
    <div className="space-y-6">
      {/* A. Editorial Dashboard Header */}
      <section className="mf-card bg-dotted-editorial p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#718A75] dark:text-[#91AA91]">
            {t(lang, 'lifeMoney')}
          </p>
          <h1 className="font-serif-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#29322C] dark:text-[#EFF2ED] mt-1.5 leading-[1.08] [text-wrap:balance]">
            {t(lang, 'moneySoftly')}
          </h1>
          <p className="text-sm text-[#747E75] dark:text-[#ABB4AA] mt-2">
            {t(lang, 'dashboardSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <CustomMonthPicker
            id="dashboard-month"
            ariaLabel={t(lang, 'selectMonth')}
            value={selectedMonth}
            onChange={setSelectedMonth}
          />

          <button
            type="button"
            onClick={() => setSelectedMonth(getCurrentMonthKey(new Date(), tz))}
            className="px-3.5 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] transition-colors whitespace-nowrap shrink-0"
          >
            {t(lang, 'today')}
          </button>

          <button
            type="button"
            onClick={() => onOpenTransactionModal('expense')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#C98275]/40 bg-[#FFFFFF] dark:bg-[#202722] hover:bg-[#C98275]/10 text-xs font-semibold text-[#29322C] dark:text-[#EFF2ED] transition-colors whitespace-nowrap shrink-0"
          >
            <Minus className="w-3.5 h-3.5 text-[#C98275] dark:text-[#D69689]" />
            <span>{t(lang, 'addExpense')}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenTransactionModal('income')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] text-xs font-semibold text-white dark:text-[#171B18] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t(lang, 'addIncome')}</span>
          </button>
        </div>
      </section>

      {/* Calm Onboarding Card for New Clean Accounts */}
      {isBrandNewWorkspace && (
        <EmptyStateCard
          icon={<Sparkles className="w-5 h-5" />}
          title={t(lang, 'emptyDashboardTitle')}
          description={t(lang, 'emptyDashboardSubtitle')}
          primaryAction={{
            label: t(lang, 'createAWallet'),
            onClick: onOpenWalletModal,
            icon: <WalletIcon className="w-3.5 h-3.5" />,
          }}
          secondaryAction={{
            label: t(lang, 'addFirstTransaction'),
            onClick: () => onOpenTransactionModal('expense'),
            icon: <Plus className="w-3.5 h-3.5" />,
          }}
        />
      )}

      {/* B. Four Financial Summary Cards */}
      <section aria-label="Financial overview" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Balance */}
        <div className="mf-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#747E75] dark:text-[#ABB4AA]">
              {t(lang, 'totalBalance')}
            </span>
            <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#6D967B] dark:text-[#86B194] tabular-nums">
              <ArrowUpRight className="w-3.5 h-3.5" />
              {balanceTrendPct >= 0 ? `+${balanceTrendPct}%` : `${balanceTrendPct}%`}
            </span>
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-[#29322C] dark:text-[#EFF2ED] tabular-nums">
            {formatMoney(totalBalance, currency)}
          </div>
          <div className="mt-2 text-xs text-[#747E75] dark:text-[#ABB4AA]">
            {t(lang, 'acrossWallets', { count: state.wallets.length })}
            {balanceDetail.hasUnconverted && (
              <div className="text-[11px] text-[#BEA16D] dark:text-[#D0B37C] mt-0.5">
                {t(lang, 'unconvertedForeignNote', {
                  amounts: formatCurrencyBuckets(balanceDetail.unconvertedByCurrency),
                })}
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Monthly Income */}
        <div className="mf-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#747E75] dark:text-[#ABB4AA]">
              {t(lang, 'monthlyIncome')}
            </span>
            <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#6D967B] dark:text-[#86B194] tabular-nums">
              <ArrowUpRight className="w-3.5 h-3.5" />
              {monthSummary.incomeDeltaPct >= 0
                ? `+${monthSummary.incomeDeltaPct}%`
                : `${monthSummary.incomeDeltaPct}%`}
            </span>
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-[#6D967B] dark:text-[#86B194] tabular-nums">
            {formatMoney(monthSummary.totalIncome, currency)}
          </div>
          <div className="mt-2 text-xs text-[#747E75] dark:text-[#ABB4AA]">
            {t(lang, 'comparedLastMonth')}
          </div>
        </div>

        {/* Card 3: Monthly Expenses */}
        <div className="mf-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#747E75] dark:text-[#ABB4AA]">
              {t(lang, 'monthlyExpenses')}
            </span>
            <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#C98275] dark:text-[#D69689] tabular-nums">
              <ArrowDownRight className="w-3.5 h-3.5" />
              {t(lang, 'pctOfBudget', { pct: Math.round(budgetSummary.utilizationPct) })}
            </span>
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-[#C98275] dark:text-[#D69689] tabular-nums">
            {formatMoney(monthSummary.totalExpenses, currency)}
          </div>
          <div className="mt-2 text-xs text-[#747E75] dark:text-[#ABB4AA] tabular-nums">
            {budgetSummary.totalBudget > 0 ? (
              <>
                {t(lang, 'budgetLimitSubtitle', {
                  limit: formatMoney(budgetSummary.totalBudget, currency),
                })}
                {budgetSummary.unbudgetedSpent > 0 && (
                  <div className="text-[11px] text-[#747E75] mt-0.5">
                    {t(lang, 'unbudgetedExpensesNote', {
                      amount: formatMoney(budgetSummary.unbudgetedSpent, currency),
                    })}
                  </div>
                )}
              </>
            ) : (
              t(lang, 'setCategoryLimits')
            )}
          </div>
        </div>

        {/* Card 4: Net Savings */}
        <div className="mf-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#747E75] dark:text-[#ABB4AA]">
              {t(lang, 'netSavings')}
            </span>
            <span className="text-xs font-medium text-[#789D91] dark:text-[#93B6A8] tabular-nums">
              {t(lang, 'savingsRateBadge', { rate: monthSummary.savingsRate })}
            </span>
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-[#29322C] dark:text-[#EFF2ED] tabular-nums">
            {formatMoney(monthSummary.netSavings, currency)}
          </div>
          <div className="mt-2.5 space-y-1.5">
            <div className="h-1.5 rounded-full bg-[#EFF2EC] dark:bg-[#272F29] overflow-hidden">
              <div
                className="h-full w-full rounded-full bg-[#789D91] dark:bg-[#93B6A8] transition-transform duration-300 origin-left"
                style={{
                  transform: `scaleX(${Math.max(0, Math.min(1, monthSummary.savingsRate / 100))})`,
                }}
              />
            </div>
            <div className="text-[11px] text-[#747E75] dark:text-[#ABB4AA] tabular-nums">
              {t(lang, 'incomeMinusExpenses', { rate: monthSummary.savingsRate })}
            </div>
          </div>
        </div>
      </section>

      {/* C & D. Middle Row: Budget vs Actual + Where It Went */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* C. Budget vs Actual */}
        <section className="mf-card p-6 xl:col-span-7 min-w-0">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                {t(lang, 'budgetVsActual')}
              </h2>
              <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-0.5">
                {t(lang, 'spendingProgressMonth')}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBudgetModal}
              className="px-3 py-1.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'adjustBudget')}
            </button>
          </div>

          {budgetStatuses.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'noBudgetsYet')}</p>
              <button
                type="button"
                onClick={onOpenBudgetModal}
                className="mt-3 px-4 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] text-xs font-semibold text-white dark:text-[#171B18] hover:bg-[#5D765F] transition-colors"
              >
                {t(lang, 'createMonthlyBudget')}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {budgetStatuses.map(({ budget, category, spent, remaining, utilizationPct, status }) => {
                const barColor =
                  status === 'exceeded'
                    ? '#C98275'
                    : status === 'warning'
                      ? '#BEA16D'
                      : category.color;
                return (
                  <div key={budget.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${category.color}20`, color: category.color }}
                        >
                          <CategoryIcon name={category.icon} className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-[#29322C] dark:text-[#EFF2ED] truncate">
                              {category.name}
                            </span>
                            {status === 'exceeded' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C98275] dark:text-[#D69689]">
                                <AlertTriangle className="w-3 h-3" />
                                {t(lang, 'overBudget')}
                              </span>
                            )}
                            {status === 'warning' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#BEA16D] dark:text-[#D0B37C]">
                                {t(lang, 'approachingLimit')}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#747E75] dark:text-[#ABB4AA] tabular-nums">
                            {remaining >= 0
                              ? t(lang, 'remainingAmount', { amount: formatMoney(remaining, currency) })
                              : t(lang, 'overLimitAmount', {
                                  amount: formatMoney(Math.abs(remaining), currency),
                                })}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-xs font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                          {formatMoney(spent, currency)}
                        </div>
                        <div className="text-[11px] text-[#747E75] dark:text-[#ABB4AA]">
                          {t(lang, 'ofAmount', { amount: formatMoney(budget.limitAmount, currency) })}
                        </div>
                      </div>
                    </div>

                    <div className="h-2 rounded-full bg-[#EFF2EC] dark:bg-[#272F29] overflow-hidden">
                      <div
                        className="h-full w-full rounded-full transition-transform duration-300 origin-left"
                        style={{
                          transform: `scaleX(${Math.max(0, Math.min(1, utilizationPct / 100))})`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* D. Where Your Money Goes */}
        <section className="mf-card p-6 xl:col-span-5 min-w-0 flex flex-col justify-between">
          <div>
            <h2 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
              {t(lang, 'whereItWent')}
            </h2>
            <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-0.5">
              {t(lang, 'spendingDistributionFor', { month: formatMonthLabel(selectedMonth, lang) })}
            </p>
          </div>

          {expenseBreakdown.length === 0 ? (
            <div className="py-14 text-center text-sm text-[#747E75] dark:text-[#ABB4AA]">
              {t(lang, 'noExpensesMonth')}
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="my-4 h-[220px] w-full rounded-2xl bg-[#EFF2EC] dark:bg-[#272F29] animate-pulse" />
              }
            >
              <DashboardDonutChart
                data={expenseBreakdown}
                currency={currency}
                totalSpentLabel={t(lang, 'totalSpent')}
                totalExpenses={monthSummary.totalExpenses}
              />
            </Suspense>
          )}

          {expenseBreakdown.length > 0 && (
            <ul className="space-y-2 mt-2">
              {expenseBreakdown.slice(0, 6).map((item) => (
                <li key={item.name} className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-[#29322C] dark:text-[#EFF2ED] truncate">{item.name}</span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                    <span className="text-[#747E75] dark:text-[#ABB4AA]">{item.percentage}%</span>
                    <span className="font-medium text-[#29322C] dark:text-[#EFF2ED]">
                      {formatMoney(item.amount, currency)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* E. Full Width: Savings Jars */}
      <section className="mf-card bg-dotted-editorial p-6 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-serif-display text-3xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
              {t(lang, 'savingsJars')}
            </h2>
            <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-0.5">
              {t(lang, 'littleByLittle')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActivePage('savings')}
              className="px-3.5 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors whitespace-nowrap"
            >
              {t(lang, 'viewAllGoals')}
            </button>
            <button
              type="button"
              onClick={() => onOpenGoalModal(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] text-xs font-semibold text-white dark:text-[#171B18] hover:bg-[#5D765F] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'newJar')}</span>
            </button>
          </div>
        </div>

        {state.savingsGoals.length === 0 ? (
          <div className="bg-[#FFFFFF] dark:bg-[#202722] rounded-2xl border border-[#E7EBE4] dark:border-[#343D35] p-8 text-center">
            <p className="text-sm text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'createFirstJar')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {state.savingsGoals.map((goal) => {
              const pct =
                goal.targetAmount > 0
                  ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
                  : 0;
              const completed = goal.isCompleted || goal.currentAmount >= goal.targetAmount;
              return (
                <div
                  key={goal.id}
                  className="bg-[#FFFFFF] dark:bg-[#202722] rounded-[20px] border border-[#E7EBE4] dark:border-[#343D35] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-center gap-4">
                    <SavingsJarIllustration
                      percentage={pct}
                      color={goal.color}
                      isCompleted={completed}
                      label={goal.name}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-semibold text-[#29322C] dark:text-[#EFF2ED] truncate">
                          {goal.name}
                        </h3>
                      </div>
                      <div className="mt-1.5 text-sm font-semibold text-[#5D765F] dark:text-[#A9C2A9] tabular-nums">
                        {formatMoney(goal.currentAmount, currency)}
                      </div>
                      <div className="text-xs text-[#747E75] dark:text-[#ABB4AA] tabular-nums">
                        {t(lang, 'ofTargetPct', {
                          target: formatMoney(goal.targetAmount, currency),
                          pct,
                        })}
                      </div>
                      {completed && (
                        <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#6D967B] dark:text-[#86B194]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t(lang, 'goalReached')}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-[#E7EBE4] dark:border-[#343D35]">
                    <button
                      type="button"
                      onClick={() => onOpenContributeModal(goal)}
                      className="flex-1 py-2 px-3 rounded-xl bg-[#E8EEE6] dark:bg-[#273329] hover:bg-[#dce5da] dark:hover:bg-[#313f32] text-xs font-semibold text-[#5D765F] dark:text-[#A9C2A9] transition-colors whitespace-nowrap"
                    >
                      {t(lang, 'addMoney')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenGoalModal(goal)}
                      aria-label={`Edit ${goal.name}`}
                      className="p-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* F & G. Bottom Row: Recent Transactions + Subscriptions & Bills */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* F. Recent Transactions */}
        <section className="mf-card p-6 xl:col-span-7 min-w-0">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                {t(lang, 'recentTransactions')}
              </h2>
              <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-0.5 tabular-nums">
                {t(lang, 'totalRecordedEntries', { count: state.transactions.length })}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('transactions')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#5D765F] dark:text-[#A9C2A9] hover:underline whitespace-nowrap shrink-0"
            >
              <span>{t(lang, 'viewAll')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {groupedRecent.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#747E75] dark:text-[#ABB4AA]">
              {t(lang, 'noRecentActivity')}
            </div>
          ) : (
            <div className="space-y-5">
              {groupedRecent.map((group) => (
                <div key={group.date}>
                  <div className="text-[11px] font-medium text-[#747E75] dark:text-[#ABB4AA] mb-2 tabular-nums">
                    {formatDateDisplay(group.date, state.profile.dateFormat)}
                  </div>
                  <div className="divide-y divide-[#E7EBE4] dark:divide-[#343D35]">
                    {group.items.map((tx) => {
                      const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                      const amountColor =
                        tx.type === 'income'
                          ? 'text-[#6D967B] dark:text-[#86B194]'
                          : tx.type === 'expense'
                            ? 'text-[#C98275] dark:text-[#D69689]'
                            : 'text-[#747E75] dark:text-[#ABB4AA]';
                      return (
                        <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: `${cat?.color ?? '#789D91'}1f`,
                                color: cat?.color ?? '#789D91',
                              }}
                            >
                              <CategoryIcon name={cat?.icon ?? 'ArrowLeftRight'} className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-[#29322C] dark:text-[#EFF2ED] truncate">
                                {tx.description}
                              </div>
                              <div className="text-xs text-[#747E75] dark:text-[#ABB4AA] truncate">
                                {tx.type === 'transfer'
                                  ? t(lang, 'transfer')
                                  : cat?.name ?? t(lang, 'uncategorized')}
                                <span aria-hidden="true"> · </span>
                                <span className="tabular-nums">
                                  {formatDateDisplay(tx.date, state.profile.dateFormat)}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className={`text-sm font-semibold tabular-nums shrink-0 ${amountColor}`}>
                            {tx.type === 'income'
                              ? formatMoney(tx.amount, tx.currency, true)
                              : tx.type === 'expense'
                                ? formatMoney(-tx.amount, tx.currency)
                                : formatMoney(tx.amount, tx.currency)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* G. Subscriptions & Bills */}
        <section className="mf-card p-6 xl:col-span-5 min-w-0 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                  {t(lang, 'subscriptionsAndBills')}
                </h2>
                <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-0.5 tabular-nums">
                  {t(lang, 'recurringPerMonth', {
                    amount: formatMoney(recurringDetail.total, currency),
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePage('subscriptions')}
                className="text-xs font-semibold text-[#5D765F] dark:text-[#A9C2A9] hover:underline whitespace-nowrap shrink-0"
              >
                {t(lang, 'manage')}
              </button>
            </div>

            {upcomingSubs.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#747E75] dark:text-[#ABB4AA]">
                {t(lang, 'noActiveBills')}
              </p>
            ) : (
              <div className="divide-y divide-[#E7EBE4] dark:divide-[#343D35]">
                {upcomingSubs.map((sub) => {
                  const cat = sub.categoryId ? categoryMap.get(sub.categoryId) : undefined;
                  return (
                    <div key={sub.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: `${cat?.color ?? '#718A75'}1f`,
                            color: cat?.color ?? '#718A75',
                          }}
                        >
                          <CategoryIcon name={cat?.icon ?? 'Receipt'} className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#29322C] dark:text-[#EFF2ED] truncate">
                            {sub.name}
                          </div>
                          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA] truncate">
                            {cat?.name ?? t(lang, 'billFallback')}
                            <span aria-hidden="true"> · </span>
                            <span className="tabular-nums">
                              {t(lang, 'dueDate', {
                                date: formatDateDisplay(sub.nextPaymentDate, state.profile.dateFormat),
                              })}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-[#29322C] dark:text-[#EFF2ED] tabular-nums">
                          {formatMoney(sub.amount, sub.currency ?? currency)}
                        </span>
                        <button
                          type="button"
                          disabled={payingSubId === sub.id}
                          onClick={async () => {
                            setPayingSubId(sub.id);
                            try {
                              await markSubscriptionPaid(sub);
                            } finally {
                              setPayingSubId(null);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#EFF2EC] dark:bg-[#272F29] hover:bg-[#E8EEE6] text-[11px] font-medium text-[#5D765F] dark:text-[#A9C2A9] transition-colors whitespace-nowrap disabled:opacity-50"
                        >
                          {payingSubId === sub.id ? '...' : t(lang, 'pay')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
