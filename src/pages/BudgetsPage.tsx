import React, { useMemo, useState } from 'react';
import { AlertTriangle, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUi,
} from '../context/FinanceContext';
import { CategoryIcon } from '../components/CategoryIcon';
import { CustomMonthPicker } from '../components/FormControls';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ConfirmDialog } from '../components/Modals';
import {
  calculateBudgetStatuses,
  calculateBudgetSummary,
  formatMoney,
  formatMonthLabel,
} from '../utils/finance';
import { t } from '../utils/i18n';
import type { Budget } from '../types/finance';

interface BudgetsPageProps {
  onAddBudget: () => void;
  onEditBudget: (budget: Budget) => void;
}

export const BudgetsPage: React.FC<BudgetsPageProps> = ({ onAddBudget, onEditBudget }) => {
  const { state } = useFinanceData();
  const { selectedMonth } = useFinanceUi();
  const { setSelectedMonth, deleteBudget } = useFinanceActions();

  const [statusFilter, setStatusFilter] = useState<'all' | 'normal' | 'warning' | 'exceeded'>('all');
  const [deletingBudget, setDeletingBudget] = useState<Budget | null>(null);

  const currency = state.profile.currency;
  const lang = state.profile.language;

  const statuses = useMemo(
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

  const summary = useMemo(
    () =>
      calculateBudgetSummary(
        statuses,
        state.transactions,
        selectedMonth,
        currency,
        state.exchangeRates,
      ),
    [statuses, state.transactions, selectedMonth, currency, state.exchangeRates],
  );

  const filtered = useMemo(
    () => statuses.filter((s) => (statusFilter === 'all' ? true : s.status === statusFilter)),
    [statuses, statusFilter],
  );

  const filterLabels: Record<'all' | 'normal' | 'warning' | 'exceeded', string> = {
    all: t(lang, 'filterAll'),
    normal: t(lang, 'filterNormal'),
    warning: t(lang, 'filterWarning'),
    exceeded: t(lang, 'filterExceeded'),
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            {t(lang, 'budgetsHeadline')}
          </h1>
          <p className="text-sm text-[#747E75] dark:text-[#ABB4AA] mt-1">
            {t(lang, 'budgetsSubtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <CustomMonthPicker
            ariaLabel={t(lang, 'selectMonth')}
            value={selectedMonth}
            onChange={setSelectedMonth}
          />
          <button
            type="button"
            onClick={onAddBudget}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] text-xs font-semibold text-white dark:text-[#171B18] whitespace-nowrap transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'createBudget')}</span>
          </button>
        </div>
      </div>

      {/* Overview KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'totalBudget')}</div>
          <div className="text-xl font-semibold tabular-nums mt-1.5">
            {formatMoney(summary.totalBudget, currency)}
          </div>
        </div>
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">
            {t(lang, 'budgetedSpentLabel')}
          </div>
          <div className="text-xl font-semibold text-[#C98275] dark:text-[#D69689] tabular-nums mt-1.5">
            {formatMoney(summary.budgetedSpent, currency)}
          </div>
          {summary.unbudgetedSpent > 0 && (
            <div className="text-[11px] text-[#747E75] dark:text-[#ABB4AA] mt-1 tabular-nums">
              {t(lang, 'unbudgetedExpensesNote', {
                amount: formatMoney(summary.unbudgetedSpent, currency),
              })}
            </div>
          )}
        </div>
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">
            {t(lang, 'remainingBudget')}
          </div>
          <div
            className={`text-xl font-semibold tabular-nums mt-1.5 ${
              summary.totalRemaining >= 0
                ? 'text-[#6D967B] dark:text-[#86B194]'
                : 'text-[#C98275] dark:text-[#D69689]'
            }`}
          >
            {formatMoney(summary.totalRemaining, currency)}
          </div>
        </div>
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'utilization')}</div>
          <div className="text-xl font-semibold tabular-nums mt-1.5">{summary.utilizationPct}%</div>
          <div className="mt-2 h-1.5 rounded-full bg-[#EFF2EC] dark:bg-[#272F29] overflow-hidden">
            <div
              className="h-full w-full rounded-full transition-transform duration-300 origin-left"
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, summary.utilizationPct / 100))})`,
                backgroundColor: summary.utilizationPct > 100 ? '#C98275' : '#718A75',
              }}
            />
          </div>
        </div>
      </div>

      {/* Empty state vs Filter & Cards */}
      {statuses.length === 0 ? (
        <EmptyStateCard
          icon={<Target className="w-5 h-5" />}
          title={t(lang, 'emptyBudgetsTitle')}
          description={t(lang, 'emptyBudgetsSubtitle')}
          primaryAction={{
            label: t(lang, 'createBudget'),
            onClick: onAddBudget,
            icon: <Plus className="w-3.5 h-3.5" />,
          }}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#EFF2EC] dark:bg-[#272F29] w-fit">
            {(['all', 'normal', 'warning', 'exceeded'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  statusFilter === key
                    ? 'bg-[#FFFFFF] dark:bg-[#202722] text-[#29322C] dark:text-[#EFF2ED]'
                    : 'text-[#747E75] dark:text-[#ABB4AA] hover:text-[#29322C] dark:hover:text-[#EFF2ED]'
                }`}
              >
                {filterLabels[key]}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="mf-card p-10 text-center text-sm text-[#747E75] dark:text-[#ABB4AA]">
              {t(lang, 'noBudgetsFilter', { month: formatMonthLabel(selectedMonth, lang) })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map(({ budget, category, spent, remaining, utilizationPct: pct, status }) => {
                const barColor =
                  status === 'exceeded'
                    ? '#C98275'
                    : status === 'warning'
                      ? '#BEA16D'
                      : category.color;
                return (
                  <div key={budget.id} className="mf-card p-5 flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${category.color}20`, color: category.color }}
                        >
                          <CategoryIcon name={category.icon} className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold text-[#29322C] dark:text-[#EFF2ED] truncate">
                            {category.name}
                          </h3>
                          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA] tabular-nums">
                            {t(lang, 'pctUsed', { pct })}
                            {status === 'exceeded' && (
                              <span className="ml-2 inline-flex items-center gap-1 text-[#C98275] dark:text-[#D69689] font-medium">
                                <AlertTriangle className="w-3 h-3" /> {t(lang, 'exceededBadge')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditBudget(budget)}
                          aria-label={`Edit ${category.name} budget`}
                          className="p-1.5 rounded-lg text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingBudget(budget)}
                          aria-label={`Delete ${category.name} budget`}
                          className="p-1.5 rounded-lg text-[#747E75] hover:text-[#C98275] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="h-2.5 rounded-full bg-[#EFF2EC] dark:bg-[#272F29] overflow-hidden mb-3">
                        <div
                          className="h-full w-full rounded-full transition-transform duration-300 origin-left"
                          style={{
                            transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                        <div>
                          <div className="text-[#747E75] dark:text-[#ABB4AA]">
                            {t(lang, 'allocatedLabel')}
                          </div>
                          <div className="font-semibold mt-0.5">
                            {formatMoney(budget.limitAmount, currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#747E75] dark:text-[#ABB4AA]">
                            {t(lang, 'spentLabel')}
                          </div>
                          <div className="font-semibold mt-0.5">{formatMoney(spent, currency)}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[#747E75] dark:text-[#ABB4AA]">
                            {t(lang, 'remainingLabel')}
                          </div>
                          <div
                            className={`font-semibold mt-0.5 ${
                              remaining >= 0
                                ? 'text-[#6D967B] dark:text-[#86B194]'
                                : 'text-[#C98275] dark:text-[#D69689]'
                            }`}
                          >
                            {formatMoney(remaining, currency)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deletingBudget)}
        title={t(lang, 'deleteBudgetTitle')}
        message={t(lang, 'deleteBudgetMsg')}
        confirmLabel={t(lang, 'deleteBtn')}
        danger
        onCancel={() => setDeletingBudget(null)}
        onConfirm={async () => {
          if (deletingBudget) {
            await deleteBudget(deletingBudget.id);
            setDeletingBudget(null);
          }
        }}
      />
    </div>
  );
};
