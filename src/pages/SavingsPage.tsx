import React, { useMemo, useState } from 'react';
import { CheckCircle2, Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { useFinanceActions, useFinanceData } from '../context/FinanceContext';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { SavingsJarIllustration } from '../components/SavingsJarIllustration';
import { ConfirmDialog } from '../components/Modals';
import { calculateSavingsSummary, formatDateDisplay, formatMoney } from '../utils/finance';
import { t } from '../utils/i18n';
import type { ContributionType, SavingsContribution, SavingsGoal, Wallet } from '../types/finance';

interface SavingsPageProps {
  onAddGoal: () => void;
  onEditGoal: (goal: SavingsGoal) => void;
  onContribute: (goal: SavingsGoal, mode: ContributionType) => void;
}

export const SavingsPage: React.FC<SavingsPageProps> = ({
  onAddGoal,
  onEditGoal,
  onContribute,
}) => {
  const { state } = useFinanceData();
  const { updateSavingsGoal, deleteSavingsGoal } = useFinanceActions();
  const [deletingGoal, setDeletingGoal] = useState<SavingsGoal | null>(null);
  const [completingGoalId, setCompletingGoalId] = useState<number | null>(null);

  const lang = state.profile.language;
  const currency = state.profile.currency;

  const summary = useMemo(
    () => calculateSavingsSummary(state.savingsGoals),
    [state.savingsGoals],
  );

  const walletMap = useMemo(() => {
    const map = new Map<number, Wallet>();
    for (let i = 0; i < state.wallets.length; i++) {
      map.set(state.wallets[i].id, state.wallets[i]);
    }
    return map;
  }, [state.wallets]);

  const contributionsByGoal = useMemo(() => {
    const map = new Map<number, SavingsContribution[]>();
    for (let i = 0; i < state.savingsContributions.length; i++) {
      const c = state.savingsContributions[i];
      const existing = map.get(c.goalId);
      if (existing) {
        if (existing.length < 4) existing.push(c);
      } else {
        map.set(c.goalId, [c]);
      }
    }
    return map;
  }, [state.savingsContributions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            {t(lang, 'savingsHeadline')}
          </h1>
          <p className="text-sm text-[#747E75] dark:text-[#ABB4AA] mt-1">
            {t(lang, 'savingsSubtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={onAddGoal}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] text-xs font-semibold text-white dark:text-[#171B18] whitespace-nowrap transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'createGoal')}</span>
        </button>
      </div>

      {/* Overview cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'totalSaved')}</div>
          <div className="text-xl font-semibold text-[#5D765F] dark:text-[#A9C2A9] tabular-nums mt-1.5">
            {formatMoney(summary.totalSaved, currency)}
          </div>
        </div>
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'activeGoals')}</div>
          <div className="text-xl font-semibold tabular-nums mt-1.5">{summary.activeCount}</div>
        </div>
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'completedGoals')}</div>
          <div className="text-xl font-semibold text-[#6D967B] dark:text-[#86B194] tabular-nums mt-1.5">
            {summary.completedCount}
          </div>
        </div>
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'overallProgress')}</div>
          <div className="text-xl font-semibold tabular-nums mt-1.5">{summary.overallProgressPct}%</div>
          <div className="mt-2 h-1.5 rounded-full bg-[#EFF2EC] dark:bg-[#272F29] overflow-hidden">
            <div
              className="h-full w-full rounded-full bg-[#789D91] dark:bg-[#93B6A8] transition-transform duration-300 origin-left"
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, summary.overallProgressPct / 100))})`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Goal cards or Calm Empty State */}
      {state.savingsGoals.length === 0 ? (
        <EmptyStateCard
          icon={<PiggyBank className="w-5 h-5" />}
          title={t(lang, 'emptySavingsTitle')}
          description={t(lang, 'emptySavingsSubtitle')}
          primaryAction={{
            label: t(lang, 'createSavingsGoalBtn'),
            onClick: onAddGoal,
            icon: <Plus className="w-3.5 h-3.5" />,
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {state.savingsGoals.map((goal) => {
            const pct =
              goal.targetAmount > 0
                ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
                : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const completed = goal.isCompleted || goal.currentAmount >= goal.targetAmount;
            const history = contributionsByGoal.get(goal.id) ?? [];

            return (
              <div key={goal.id} className="mf-card p-6 flex flex-col justify-between gap-5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                  <SavingsJarIllustration
                    percentage={pct}
                    color={goal.color}
                    isCompleted={completed}
                    label={goal.name}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                          {goal.name}
                        </h3>
                        {goal.targetDate && (
                          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-0.5 tabular-nums">
                            {t(lang, 'targetDateLabel', {
                              date: formatDateDisplay(goal.targetDate, state.profile.dateFormat),
                            })}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditGoal(goal)}
                          aria-label={`${t(lang, 'editGoalTitle')} ${goal.name}`}
                          className="p-1.5 rounded-lg text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingGoal(goal)}
                          aria-label={`${t(lang, 'deleteBtn')} ${goal.name}`}
                          className="p-1.5 rounded-lg text-[#747E75] hover:text-[#C98275] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs tabular-nums">
                      <div>
                        <div className="text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'savedLabel')}</div>
                        <div className="font-semibold text-[#5D765F] dark:text-[#A9C2A9] mt-0.5">
                          {formatMoney(goal.currentAmount, currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'targetLabel')}</div>
                        <div className="font-semibold mt-0.5">{formatMoney(goal.targetAmount, currency)}</div>
                      </div>
                      <div>
                        <div className="text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'remainingLabel')}</div>
                        <div className="font-semibold mt-0.5">{formatMoney(remaining, currency)}</div>
                      </div>
                    </div>

                    <div className="mt-3 h-2 rounded-full bg-[#EFF2EC] dark:bg-[#272F29] overflow-hidden">
                      <div
                        className="h-full w-full rounded-full transition-transform duration-300 origin-left"
                        style={{
                          transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})`,
                          backgroundColor: goal.color,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Contribution history */}
                <div className="border-t border-[#E7EBE4] dark:border-[#343D35] pt-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#747E75] dark:text-[#ABB4AA] mb-2">
                    {t(lang, 'recentContributions')}
                  </div>
                  {history.length === 0 ? (
                    <p className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'noContributionsYet')}</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {history.map((c) => {
                        const w = c.walletId !== null ? walletMap.get(c.walletId) : null;
                        const walletLabel =
                          c.walletId === null
                            ? t(lang, 'deletedWallet')
                            : w?.name ?? t(lang, 'walletFallback');
                        return (
                          <li key={c.id} className="flex items-center justify-between text-xs">
                            <span className="text-[#747E75] dark:text-[#ABB4AA] truncate">
                              {formatDateDisplay(c.date, state.profile.dateFormat)} · {walletLabel}
                              {c.note ? ` · ${c.note}` : ''}
                            </span>
                            <span
                              className={`font-semibold tabular-nums ${
                                c.type === 'deposit'
                                  ? 'text-[#6D967B] dark:text-[#86B194]'
                                  : 'text-[#C98275] dark:text-[#D69689]'
                              }`}
                            >
                              {c.type === 'deposit'
                                ? formatMoney(c.amount, currency, true)
                                : formatMoney(-c.amount, currency)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onContribute(goal, 'deposit')}
                    className="flex-1 py-2 px-3 rounded-xl bg-[#718A75] dark:bg-[#91AA91] text-xs font-semibold text-white dark:text-[#171B18] hover:bg-[#5D765F] transition-colors whitespace-nowrap"
                  >
                    {t(lang, 'addContribution')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onContribute(goal, 'withdraw')}
                    className="py-2 px-3 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium text-[#29322C] dark:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors whitespace-nowrap"
                  >
                    {t(lang, 'withdraw')}
                  </button>
                  {!completed ? (
                    <button
                      type="button"
                      disabled={completingGoalId === goal.id}
                      onClick={async () => {
                        if (completingGoalId === goal.id) return;
                        setCompletingGoalId(goal.id);
                        try {
                          await updateSavingsGoal(goal.id, { isCompleted: true });
                        } catch {
                          // Error toast emitted by FinanceContext
                        } finally {
                          setCompletingGoalId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 py-2 px-3 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium text-[#6D967B] dark:text-[#86B194] hover:bg-[#E8EEE6]/60 dark:hover:bg-[#273329] transition-colors whitespace-nowrap disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{completingGoalId === goal.id ? t(lang, 'saving') : t(lang, 'complete')}</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 py-2 px-3 text-xs font-medium text-[#6D967B] dark:text-[#86B194]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{t(lang, 'completed')}</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingGoal)}
        title={t(lang, 'deleteGoalTitle')}
        message={t(lang, 'deleteGoalMsg', { name: deletingGoal?.name ?? '' })}
        confirmLabel={t(lang, 'deleteBtn')}
        cancelLabel={t(lang, 'cancel')}
        danger
        onCancel={() => setDeletingGoal(null)}
        onConfirm={async () => {
          if (deletingGoal) {
            await deleteSavingsGoal(deletingGoal.id);
            setDeletingGoal(null);
          }
        }}
      />
    </div>
  );
};
