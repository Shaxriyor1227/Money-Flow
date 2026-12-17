import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Pencil, Plus, Trash2, Wallet as WalletIcon } from 'lucide-react';
import { useFinanceActions, useFinanceData } from '../context/FinanceContext';
import { CategoryIcon } from '../components/CategoryIcon';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ConfirmDialog } from '../components/Modals';
import {
  calculateTotalBalanceDetailed,
  calculateWalletBalanceDetailed,
  formatCurrencyBuckets,
  formatDateDisplay,
  formatMoney,
  getLocalDateString,
} from '../utils/finance';
import { t } from '../utils/i18n';
import type { Category, Wallet } from '../types/finance';

interface WalletsPageProps {
  onAddWallet: () => void;
  onEditWallet: (wallet: Wallet) => void;
  onTransfer: () => void;
}

const WALLET_TYPE_KEYS: Record<Wallet['type'], string> = {
  bank_card: 'walletTypeBankCard',
  cash: 'walletTypeCash',
  savings: 'walletTypeSavings',
  other: 'walletTypeOther',
};

export const WalletsPage: React.FC<WalletsPageProps> = ({
  onAddWallet,
  onEditWallet,
  onTransfer,
}) => {
  const { state } = useFinanceData();
  const { deleteWallet } = useFinanceActions();
  const [selectedWalletId, setSelectedWalletId] = useState<number>(state.wallets[0]?.id ?? 0);
  const [deletingWallet, setDeletingWallet] = useState<Wallet | null>(null);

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

  const totalDetail = useMemo(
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

  const walletMetrics = useMemo(() => {
    const counts = new Map<number, number>();
    for (let i = 0; i < state.transactions.length; i++) {
      const tx = state.transactions[i];
      counts.set(tx.walletId, (counts.get(tx.walletId) ?? 0) + 1);
      if (tx.toWalletId) {
        counts.set(tx.toWalletId, (counts.get(tx.toWalletId) ?? 0) + 1);
      }
    }
    return state.wallets.map((wallet) => ({
      wallet,
      detail: calculateWalletBalanceDetailed(
        wallet,
        state.transactions,
        state.savingsContributions,
        state.exchangeRates,
      ),
      recentCount: counts.get(wallet.id) ?? 0,
    }));
  }, [state.wallets, state.transactions, state.savingsContributions, state.exchangeRates]);

  const activeWallet = state.wallets.find((w) => w.id === selectedWalletId) ?? state.wallets[0];

  const walletTransactions = useMemo(
    () =>
      activeWallet
        ? state.transactions
            .filter((tx) => tx.walletId === activeWallet.id || tx.toWalletId === activeWallet.id)
            .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
            .slice(0, 12)
        : [],
    [activeWallet, state.transactions],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            {t(lang, 'wallets')}
          </h1>
          <p className="text-sm text-[#747E75] dark:text-[#ABB4AA] mt-1 tabular-nums">
            {t(lang, 'walletsSubtitle', { amount: formatMoney(totalDetail.total, currency) })}
          </p>
          {totalDetail.hasUnconverted && (
            <p className="text-xs text-[#BEA16D] dark:text-[#D0B37C] mt-1">
              {t(lang, 'unconvertedForeignNote', {
                amounts: formatCurrencyBuckets(totalDetail.unconvertedByCurrency),
              })}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={state.wallets.length < 2}
            onClick={onTransfer}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] text-xs font-semibold whitespace-nowrap disabled:opacity-45"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#718A75]" />
            <span>{t(lang, 'transfer')}</span>
          </button>
          <button
            type="button"
            onClick={onAddWallet}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] text-xs font-semibold text-white dark:text-[#171B18] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'newWallet')}</span>
          </button>
        </div>
      </div>

      {/* Wallet cards or Calm Empty State */}
      {state.wallets.length === 0 ? (
        <EmptyStateCard
          icon={<WalletIcon className="w-5 h-5" />}
          title={t(lang, 'emptyWalletsTitle')}
          description={t(lang, 'emptyWalletsSubtitle')}
          primaryAction={{
            label: t(lang, 'addWalletBtn'),
            onClick: onAddWallet,
            icon: <Plus className="w-3.5 h-3.5" />,
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {walletMetrics.map(({ wallet, detail, recentCount }) => {
            const isSelected = activeWallet?.id === wallet.id;

            return (
              <div
                key={wallet.id}
                className={`mf-card p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isSelected ? 'ring-2 ring-[#718A75] dark:ring-[#91AA91]' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedWalletId(wallet.id)}
                    className="flex items-center gap-3 text-left min-w-0 flex-1"
                  >
                    <span
                      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${wallet.color}20`, color: wallet.color }}
                    >
                      <CategoryIcon name={wallet.icon} className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-base font-semibold text-[#29322C] dark:text-[#EFF2ED] truncate">
                        {wallet.name}
                      </div>
                      <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">
                        {t(lang, WALLET_TYPE_KEYS[wallet.type])} · {wallet.currency}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditWallet(wallet)}
                      aria-label={`${t(lang, 'editWalletTitle')} ${wallet.name}`}
                      className="p-1.5 rounded-lg text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {state.wallets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setDeletingWallet(wallet)}
                        aria-label={`${t(lang, 'deleteBtn')} ${wallet.name}`}
                        className="p-1.5 rounded-lg text-[#747E75] hover:text-[#C98275]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED] tabular-nums">
                    {formatMoney(detail.balance, wallet.currency)}
                  </div>
                  {detail.hasUnconverted && (
                    <div className="text-[11px] text-[#BEA16D] dark:text-[#D0B37C] mt-0.5 tabular-nums">
                      {t(lang, 'unconvertedForeignNote', {
                        amounts: formatCurrencyBuckets(detail.unconvertedByCurrency),
                      })}
                    </div>
                  )}
                  <div className="mt-1 flex items-center justify-between text-xs text-[#747E75] dark:text-[#ABB4AA] tabular-nums">
                    <span>
                      {t(lang, 'initialBalanceShort', {
                        amount: formatMoney(wallet.initialBalance, wallet.currency),
                      })}
                    </span>
                    <span>{t(lang, 'entriesCount', { count: recentCount })}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedWalletId(wallet.id)}
                  className="w-full py-2 rounded-xl bg-[#EFF2EC]/80 dark:bg-[#272F29] hover:bg-[#E8EEE6] text-xs font-medium text-[#5D765F] dark:text-[#A9C2A9] transition-colors"
                >
                  {isSelected ? t(lang, 'viewingActivityBelow') : t(lang, 'viewWalletActivity')}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected Wallet Activity */}
      {activeWallet && (
        <section className="mf-card p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                {t(lang, 'walletActivityTitle', { name: activeWallet.name })}
              </h2>
              <p className="text-xs text-[#747E75] dark:text-[#ABB4AA]">
                {t(lang, 'walletActivitySubtitle')}
              </p>
            </div>
          </div>

          {walletTransactions.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#747E75] dark:text-[#ABB4AA]">
              {t(lang, 'noWalletActivity')}
            </p>
          ) : (
            <div className="divide-y divide-[#E7EBE4] dark:divide-[#343D35]">
              {walletTransactions.map((tx) => {
                const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                const isIncomingTransfer = tx.type === 'transfer' && tx.toWalletId === activeWallet.id;
                const signed =
                  tx.type === 'income' || isIncomingTransfer ? tx.amount : -tx.amount;
                return (
                  <div key={tx.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium text-[#29322C] dark:text-[#EFF2ED] truncate">
                        {tx.description}
                      </div>
                      <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">
                        {tx.type === 'transfer'
                          ? isIncomingTransfer
                            ? t(lang, 'incomingTransfer')
                            : t(lang, 'outgoingTransfer')
                          : cat?.name ?? t(lang, 'otherFallback')}{' '}
                        · {formatDateDisplay(tx.date, state.profile.dateFormat)}
                      </div>
                    </div>
                    <div
                      className={`font-semibold tabular-nums shrink-0 ${
                        signed >= 0
                          ? 'text-[#6D967B] dark:text-[#86B194]'
                          : 'text-[#C98275] dark:text-[#D69689]'
                      }`}
                    >
                      {formatMoney(signed, tx.currency, true)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deletingWallet)}
        title={t(lang, 'deleteWalletTitle')}
        message={t(lang, 'deleteWalletMsg', { name: deletingWallet?.name ?? '' })}
        confirmLabel={t(lang, 'deleteBtn')}
        cancelLabel={t(lang, 'cancel')}
        danger
        onCancel={() => setDeletingWallet(null)}
        onConfirm={async () => {
          if (deletingWallet) {
            await deleteWallet(deletingWallet.id);
            setDeletingWallet(null);
          }
        }}
      />
    </div>
  );
};
