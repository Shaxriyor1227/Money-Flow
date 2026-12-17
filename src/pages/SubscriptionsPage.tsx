import React, { useMemo, useState } from 'react';
import { CalendarClock, Check, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useFinanceActions, useFinanceData } from '../context/FinanceContext';
import { CategoryIcon } from '../components/CategoryIcon';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ConfirmDialog } from '../components/Modals';
import {
  calculateMonthlyRecurringDetailed,
  formatCurrencyBuckets,
  formatDateDisplay,
  formatMoney,
  getLocalDateString,
} from '../utils/finance';
import { t } from '../utils/i18n';
import type { Category, Subscription, Wallet } from '../types/finance';

interface SubscriptionsPageProps {
  onAddSubscription: () => void;
  onEditSubscription: (sub: Subscription) => void;
}

const FREQUENCY_KEYS: Record<Subscription['frequency'], string> = {
  weekly: 'freqWeekly',
  monthly: 'freqMonthly',
  quarterly: 'freqQuarterly',
  yearly: 'freqYearly',
};

export const SubscriptionsPage: React.FC<SubscriptionsPageProps> = ({
  onAddSubscription,
  onEditSubscription,
}) => {
  const { state } = useFinanceData();
  const { updateSubscription, deleteSubscription, markSubscriptionPaid } = useFinanceActions();

  const [deletingSub, setDeletingSub] = useState<Subscription | null>(null);
  const [payingId, setPayingId] = useState<number | null>(null);

  const lang = state.profile.language;
  const currency = state.profile.currency;
  const todayStr = getLocalDateString(state.profile.timezone);

  const categoryMap = useMemo(() => {
    const map = new Map<number, Category>();
    for (let i = 0; i < state.categories.length; i++) {
      map.set(state.categories[i].id, state.categories[i]);
    }
    return map;
  }, [state.categories]);

  const walletMap = useMemo(() => {
    const map = new Map<number, Wallet>();
    for (let i = 0; i < state.wallets.length; i++) {
      map.set(state.wallets[i].id, state.wallets[i]);
    }
    return map;
  }, [state.wallets]);

  const activeSubs = useMemo(
    () => state.subscriptions.filter((s) => s.isActive),
    [state.subscriptions],
  );

  const recurring = useMemo(
    () =>
      calculateMonthlyRecurringDetailed(
        state.subscriptions,
        currency,
        state.exchangeRates,
        todayStr,
      ),
    [state.subscriptions, currency, state.exchangeRates, todayStr],
  );

  const upcoming = useMemo(
    () => [...activeSubs].sort((a, b) => a.nextPaymentDate.localeCompare(b.nextPaymentDate)),
    [activeSubs],
  );

  const paymentHistory = useMemo(
    () =>
      state.subscriptions
        .filter((s) => Boolean(s.lastPaidDate))
        .sort((a, b) => (b.lastPaidDate ?? '').localeCompare(a.lastPaidDate ?? '')),
    [state.subscriptions],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            {t(lang, 'subscriptionsAndBills')}
          </h1>
          <p className="text-sm text-[#747E75] dark:text-[#ABB4AA] mt-1">
            {t(lang, 'subscriptionsSubtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={onAddSubscription}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] text-xs font-semibold text-white dark:text-[#171B18] whitespace-nowrap transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'addSubscription')}</span>
        </button>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'monthlyRecurringTotal')}</div>
          <div className="text-xl font-semibold tabular-nums mt-1.5">
            {formatMoney(recurring.total, currency)}
          </div>
          {recurring.hasUnconverted && (
            <div className="text-[11px] text-[#BEA16D] dark:text-[#D0B37C] mt-1">
              {t(lang, 'unconvertedForeignNote', {
                amounts: formatCurrencyBuckets(recurring.unconvertedByCurrency),
              })}
            </div>
          )}
        </div>
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'activeSubscriptions')}</div>
          <div className="text-xl font-semibold text-[#5D765F] dark:text-[#A9C2A9] tabular-nums mt-1.5">
            {activeSubs.length}
          </div>
        </div>
        <div className="mf-card p-5">
          <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'nextUpcomingBill')}</div>
          <div className="text-xl font-semibold tabular-nums mt-1.5">
            {upcoming[0]
              ? `${upcoming[0].name} (${formatMoney(upcoming[0].amount, upcoming[0].currency ?? currency)})`
              : t(lang, 'noneLabel')}
          </div>
        </div>
      </div>

      {/* Subscriptions Grid or Calm Empty State */}
      {state.subscriptions.length === 0 ? (
        <EmptyStateCard
          icon={<CalendarClock className="w-5 h-5" />}
          title={t(lang, 'emptySubsTitle')}
          description={t(lang, 'emptySubsSubtitle')}
          primaryAction={{
            label: t(lang, 'addSubscription'),
            onClick: onAddSubscription,
            icon: <Plus className="w-3.5 h-3.5" />,
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.subscriptions.map((sub) => {
              const cat = sub.categoryId ? categoryMap.get(sub.categoryId) : undefined;
              const wallet = walletMap.get(sub.walletId);
              const subCurr = sub.currency ?? currency;
              return (
                <div
                  key={sub.id}
                  className={`mf-card p-5 flex flex-col justify-between gap-4 ${
                    !sub.isActive ? 'opacity-65' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${cat?.color ?? '#718A75'}20`,
                          color: cat?.color ?? '#718A75',
                        }}
                      >
                        <CategoryIcon name={cat?.icon ?? 'Receipt'} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-[#29322C] dark:text-[#EFF2ED] truncate">
                          {sub.name}
                        </h3>
                        <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">
                          {t(lang, FREQUENCY_KEYS[sub.frequency])} · {cat?.name ?? t(lang, 'billFallback')} ·{' '}
                          {wallet?.name ?? t(lang, 'walletFallback')}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-semibold tabular-nums">
                        {formatMoney(sub.amount, subCurr)}
                      </div>
                      <div className="text-[11px] text-[#747E75] dark:text-[#ABB4AA] tabular-nums">
                        {sub.isActive
                          ? t(lang, 'nextPaymentShort', {
                              date: formatDateDisplay(sub.nextPaymentDate, state.profile.dateFormat),
                            })
                          : t(lang, 'pausedBadge')}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E7EBE4] dark:border-[#343D35]">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!sub.isActive || payingId === sub.id}
                        onClick={async () => {
                          if (payingId === sub.id) return;
                          setPayingId(sub.id);
                          try {
                            await markSubscriptionPaid(sub);
                          } catch {
                            // Error toast emitted by FinanceContext
                          } finally {
                            setPayingId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#E8EEE6] dark:bg-[#273329] text-xs font-semibold text-[#5D765F] dark:text-[#A9C2A9] disabled:opacity-40 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{payingId === sub.id ? t(lang, 'recording') : t(lang, 'markPaid')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => updateSubscription(sub.id, { isActive: !sub.isActive })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium text-[#747E75] dark:text-[#ABB4AA] hover:text-[#29322C] dark:hover:text-[#EFF2ED] transition-colors"
                      >
                        {sub.isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{sub.isActive ? t(lang, 'pause') : t(lang, 'resume')}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEditSubscription(sub)}
                        aria-label={`${t(lang, 'editSubscriptionTitle')} ${sub.name}`}
                        className="p-1.5 rounded-lg text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingSub(sub)}
                        aria-label={`${t(lang, 'deleteBtn')} ${sub.name}`}
                        className="p-1.5 rounded-lg text-[#747E75] hover:text-[#C98275] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Upcoming & Payment History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="mf-card p-6">
              <h2 className="font-serif-display text-2xl font-semibold mb-4">
                {t(lang, 'upcomingPayments')}
              </h2>
              {upcoming.length === 0 ? (
                <p className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'noUpcomingActiveSubs')}</p>
              ) : (
                <ul className="divide-y divide-[#E7EBE4] dark:divide-[#343D35]">
                  {upcoming.map((s) => (
                    <li key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="font-medium">{s.name}</span>
                      <span className="text-[#747E75] dark:text-[#ABB4AA] tabular-nums">
                        {formatDateDisplay(s.nextPaymentDate, state.profile.dateFormat)} ·{' '}
                        <strong className="text-[#29322C] dark:text-[#EFF2ED]">
                          {formatMoney(s.amount, s.currency ?? currency)}
                        </strong>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="mf-card p-6">
              <h2 className="font-serif-display text-2xl font-semibold mb-4">
                {t(lang, 'paymentHistory')}
              </h2>
              {paymentHistory.length === 0 ? (
                <p className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'noRecurringPaymentsYet')}</p>
              ) : (
                <ul className="divide-y divide-[#E7EBE4] dark:divide-[#343D35]">
                  {paymentHistory.map((s) => (
                    <li key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="font-medium">{s.name}</span>
                      <span className="text-[#747E75] dark:text-[#ABB4AA] tabular-nums">
                        {t(lang, 'lastPaidDate', {
                          date: formatDateDisplay(s.lastPaidDate ?? '', state.profile.dateFormat),
                        })}{' '}
                        ·{' '}
                        <strong className="text-[#6D967B] dark:text-[#86B194]">
                          {formatMoney(s.amount, s.currency ?? currency)}
                        </strong>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deletingSub)}
        title={t(lang, 'deleteSubTitle')}
        message={t(lang, 'deleteSubMsg', { name: deletingSub?.name ?? '' })}
        confirmLabel={t(lang, 'deleteBtn')}
        cancelLabel={t(lang, 'cancel')}
        danger
        onCancel={() => setDeletingSub(null)}
        onConfirm={async () => {
          if (deletingSub) {
            await deleteSubscription(deletingSub.id);
            setDeletingSub(null);
          }
        }}
      />
    </div>
  );
};
