import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, FileSpreadsheet, FileText, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUi,
} from '../context/FinanceContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { CategoryIcon } from '../components/CategoryIcon';
import { CustomDatePicker, CustomSelect } from '../components/FormControls';
import { exportTransactionsToExcel, exportTransactionsToPdf } from '../utils/exportReports';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ConfirmDialog } from '../components/Modals';
import {
  calculateCashFlowSummary,
  convertCurrencyAmount,
  formatCurrencyBuckets,
  formatDateDisplay,
  formatMoney,
} from '../utils/finance';
import { t } from '../utils/i18n';
import type {
  Category,
  DateFormatOption,
  LanguageCode,
  Transaction,
  TransactionType,
  Wallet,
} from '../types/finance';

interface TransactionsPageProps {
  onAddTransaction: (type?: TransactionType) => void;
  onEditTransaction: (tx: Transaction) => void;
}

const PAGE_SIZE = 10;

const TransactionRow = memo<{
  tx: Transaction;
  category?: Category;
  wallet?: Wallet;
  toWallet?: Wallet;
  dateFormat: DateFormatOption;
  lang: LanguageCode;
  typeLabelText: string;
  onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
}>(({ tx, category, wallet, toWallet, dateFormat, lang, typeLabelText, onEdit, onDelete }) => {
  const amountClass =
    tx.type === 'income'
      ? 'text-[#6D967B] dark:text-[#86B194]'
      : tx.type === 'expense'
        ? 'text-[#C98275] dark:text-[#D69689]'
        : 'text-[#747E75] dark:text-[#ABB4AA]';

  return (
    <tr className="hover:bg-[#F6F7F4]/80 dark:hover:bg-[#272F29]/45 transition-colors">
      <td className="py-3 px-5">
        <div className="font-medium text-[#29322C] dark:text-[#EFF2ED]">{tx.description}</div>
        {tx.note && <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{tx.note}</div>}
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-2 text-xs text-[#29322C] dark:text-[#EFF2ED]">
          <span
            className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
            style={{
              backgroundColor: `${category?.color ?? '#789D91'}1f`,
              color: category?.color ?? '#789D91',
            }}
          >
            <CategoryIcon name={category?.icon ?? 'ArrowLeftRight'} className="w-3.5 h-3.5" />
          </span>
          <span>
            {tx.type === 'transfer'
              ? t(lang, 'transfer')
              : category?.name ?? t(lang, 'otherFallback')}
          </span>
        </div>
      </td>
      <td className="py-3 px-4 text-xs text-[#747E75] dark:text-[#ABB4AA] tabular-nums whitespace-nowrap">
        {formatDateDisplay(tx.date, dateFormat)}
      </td>
      <td className="py-3 px-4 text-xs text-[#29322C] dark:text-[#EFF2ED] whitespace-nowrap">
        {wallet?.name ?? t(lang, 'deletedWallet')}
        {tx.toWalletId ? ` → ${toWallet?.name ?? t(lang, 'deletedWallet')}` : ''}
      </td>
      <td className="py-3 px-4 text-xs text-[#747E75] dark:text-[#ABB4AA]">{typeLabelText}</td>
      <td className={`py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap ${amountClass}`}>
        {tx.type === 'income'
          ? formatMoney(tx.amount, tx.currency, true)
          : tx.type === 'expense'
            ? formatMoney(-tx.amount, tx.currency)
            : formatMoney(tx.amount, tx.currency)}
      </td>
      <td className="py-3 px-5 text-right">
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(tx)}
            aria-label={`${t(lang, 'editTransactionTitle')} ${tx.description}`}
            className="p-1.5 rounded-lg text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29]"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(tx)}
            aria-label={`${t(lang, 'deleteBtn')} ${tx.description}`}
            className="p-1.5 rounded-lg text-[#747E75] hover:text-[#C98275] hover:bg-[#C98275]/10"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
});
TransactionRow.displayName = 'TransactionRow';

const TransactionMobileCard = memo<{
  tx: Transaction;
  category?: Category;
  wallet?: Wallet;
  dateFormat: DateFormatOption;
  lang: LanguageCode;
  onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
}>(({ tx, category, wallet, dateFormat, lang, onEdit, onDelete }) => (
  <div className="mf-card p-4 flex items-center justify-between gap-3">
    <div className="flex items-center gap-3 min-w-0">
      <span
        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
        style={{
          backgroundColor: `${category?.color ?? '#789D91'}1f`,
          color: category?.color ?? '#789D91',
        }}
      >
        <CategoryIcon name={category?.icon ?? 'ArrowLeftRight'} className="w-4 h-4" />
      </span>
      <div className="min-w-0">
        <div className="text-sm font-medium text-[#29322C] dark:text-[#EFF2ED] truncate">
          {tx.description}
        </div>
        <div className="text-xs text-[#747E75] dark:text-[#ABB4AA] truncate">
          {tx.type === 'transfer'
            ? t(lang, 'transfer')
            : category?.name ?? t(lang, 'otherFallback')}{' '}
          · {wallet?.name ?? t(lang, 'deletedWallet')} · {formatDateDisplay(tx.date, dateFormat)}
        </div>
      </div>
    </div>
    <div className="text-right shrink-0">
      <div
        className={`text-sm font-semibold tabular-nums ${
          tx.type === 'income'
            ? 'text-[#6D967B] dark:text-[#86B194]'
            : tx.type === 'expense'
              ? 'text-[#C98275] dark:text-[#D69689]'
              : 'text-[#747E75] dark:text-[#ABB4AA]'
        }`}
      >
        {tx.type === 'income'
          ? formatMoney(tx.amount, tx.currency, true)
          : tx.type === 'expense'
            ? formatMoney(-tx.amount, tx.currency)
            : formatMoney(tx.amount, tx.currency)}
      </div>
      <div className="flex justify-end gap-1 mt-1">
        <button
          type="button"
          onClick={() => onEdit(tx)}
          aria-label={`${t(lang, 'editTransactionTitle')} ${tx.description}`}
          className="p-1 text-[#747E75]"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(tx)}
          aria-label={`${t(lang, 'deleteBtn')} ${tx.description}`}
          className="p-1 text-[#C98275]"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  </div>
));
TransactionMobileCard.displayName = 'TransactionMobileCard';

export const TransactionsPage: React.FC<TransactionsPageProps> = ({
  onAddTransaction,
  onEditTransaction,
}) => {
  const { state, isDemoMode, transactionsVersion } = useFinanceData();
  const { globalSearch } = useFinanceUi();
  const { setGlobalSearch, deleteTransaction, fetchTransactionsPage } = useFinanceActions();

  const [searchDraft, setSearchDraft] = useState(globalSearch);
  const debouncedSearch = useDebouncedValue(searchDraft, 220);

  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [walletFilter, setWalletFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'amount_desc' | 'amount_asc'>('newest');
  const [page, setPage] = useState(1);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);

  const [serverPageData, setServerPageData] = useState<{
    items: Transaction[];
    total: number;
    totalPages: number;
  } | null>(null);
  const [isPageFetching, setIsPageFetching] = useState(false);

  // Sync external globalSearch (e.g. from TopBar) into local input
  useEffect(() => {
    setSearchDraft(globalSearch);
  }, [globalSearch]);

  // Sync debounced input back to UI context
  useEffect(() => {
    if (debouncedSearch !== globalSearch) {
      setGlobalSearch(debouncedSearch);
      setPage(1);
    }
  }, [debouncedSearch, globalSearch, setGlobalSearch]);

  const lang = state.profile.language;
  const currency = state.profile.currency;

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

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = state.transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && String(tx.categoryId) !== categoryFilter) return false;
      if (
        walletFilter !== 'all' &&
        String(tx.walletId) !== walletFilter &&
        String(tx.toWalletId) !== walletFilter
      ) {
        return false;
      }
      if (dateFrom && tx.date < dateFrom) return false;
      if (dateTo && tx.date > dateTo) return false;
      if (q) {
        const catName = tx.categoryId ? categoryMap.get(tx.categoryId)?.name.toLowerCase() ?? '' : '';
        const match =
          tx.description.toLowerCase().includes(q) ||
          (tx.note ?? '').toLowerCase().includes(q) ||
          catName.includes(q);
        if (!match) return false;
      }
      return true;
    });

    if (sortBy === 'newest') {
      return [...list].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    }
    if (sortBy === 'oldest') {
      return [...list].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    }
    const comparableAmount = (tx: Transaction) => {
      const conv = convertCurrencyAmount(
        tx.amount,
        tx.currency,
        currency,
        tx.date,
        state.exchangeRates,
        tx,
      );
      return conv ? conv.amount : tx.amount;
    };
    const scoreMap = new Map<number, number>();
    for (let i = 0; i < list.length; i++) {
      scoreMap.set(list[i].id, comparableAmount(list[i]));
    }
    return [...list].sort((a, b) => {
      const sa = scoreMap.get(a.id) ?? a.amount;
      const sb = scoreMap.get(b.id) ?? b.amount;
      return sortBy === 'amount_desc' ? sb - sa : sa - sb;
    });
  }, [
    state.transactions,
    categoryMap,
    state.exchangeRates,
    currency,
    typeFilter,
    categoryFilter,
    walletFilter,
    dateFrom,
    dateTo,
    debouncedSearch,
    sortBy,
  ]);

  // Fetch paginated slice from PostgreSQL when authenticated
  useEffect(() => {
    if (isDemoMode) {
      setServerPageData(null);
      return;
    }
    let cancelled = false;
    setIsPageFetching(true);
    fetchTransactionsPage({
      page,
      pageSize: PAGE_SIZE,
      type: typeFilter,
      categoryId: categoryFilter,
      walletId: walletFilter,
      dateFrom,
      dateTo,
      search: debouncedSearch,
      sortBy,
    })
      .then((res) => {
        if (!cancelled) {
          setServerPageData({
            items: res.items,
            total: res.total,
            totalPages: res.totalPages,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setServerPageData(null);
        }
      })
      .finally(() => {
        if (!cancelled) setIsPageFetching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    isDemoMode,
    page,
    typeFilter,
    categoryFilter,
    walletFilter,
    dateFrom,
    dateTo,
    debouncedSearch,
    sortBy,
    transactionsVersion,
    fetchTransactionsPage,
  ]);

  const summary = useMemo(
    () => calculateCashFlowSummary(filtered, currency, state.exchangeRates),
    [filtered, currency, state.exchangeRates],
  );

  const usingServerPagination = !isDemoMode && serverPageData !== null;
  const totalCount = usingServerPagination ? serverPageData.total : filtered.length;
  const totalPages = usingServerPagination
    ? Math.max(1, serverPageData.totalPages)
    : Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = usingServerPagination
    ? serverPageData.items
    : filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const typeLabel = useCallback(
    (type: TransactionType) => {
      if (type === 'income') return t(lang, 'typeIncome');
      if (type === 'expense') return t(lang, 'typeExpense');
      return t(lang, 'typeTransfer');
    },
    [lang],
  );

  const hasActiveFilters = Boolean(
    typeFilter !== 'all' ||
      categoryFilter !== 'all' ||
      walletFilter !== 'all' ||
      dateFrom ||
      dateTo ||
      searchDraft.trim(),
  );

  const isTrulyEmpty = state.transactions.length === 0 && !hasActiveFilters;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            {t(lang, 'transactions')}
          </h1>
          <p className="text-sm text-[#747E75] dark:text-[#ABB4AA] mt-1">
            {t(lang, 'transactionsSubtitle')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportTransactionsToExcel(filtered, state.categories, state.wallets);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#6D967B] dark:text-[#86B194]" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportTransactionsToPdf({
                transactions: filtered,
                categories: state.categories,
                wallets: state.wallets,
                currency,
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <FileText className="w-4 h-4 text-[#C98275] dark:text-[#D69689]" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => onAddTransaction('expense')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] text-xs font-semibold text-white dark:text-[#171B18] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'addTransaction')}</span>
          </button>
        </div>
      </div>

      {/* Top Summary */}
      <div className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="mf-card p-5">
            <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'totalIncome')}</div>
            <div className="text-xl font-semibold text-[#6D967B] dark:text-[#86B194] tabular-nums mt-1.5">
              {formatMoney(summary.totalIncome, currency)}
            </div>
          </div>
          <div className="mf-card p-5">
            <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'totalExpenses')}</div>
            <div className="text-xl font-semibold text-[#C98275] dark:text-[#D69689] tabular-nums mt-1.5">
              {formatMoney(summary.totalExpenses, currency)}
            </div>
          </div>
          <div className="mf-card p-5">
            <div className="text-xs text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'netCashFlow')}</div>
            <div className="text-xl font-semibold text-[#29322C] dark:text-[#EFF2ED] tabular-nums mt-1.5">
              {formatMoney(summary.netSavings, currency, true)}
            </div>
          </div>
        </div>
        {summary.hasUnconverted && (
          <p className="text-xs text-[#BEA16D] dark:text-[#D0B37C] px-1">
            {t(lang, 'unconvertedForeignNote', {
              amounts: formatCurrencyBuckets(summary.unconvertedByCurrency),
            })}
          </p>
        )}
      </div>

      {/* Filters */}
      <div className="mf-card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#747E75] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchDraft}
              onChange={(e) => {
                setSearchDraft(e.target.value);
                setPage(1);
              }}
              placeholder={t(lang, 'searchPlaceholder')}
              aria-label={t(lang, 'searchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-xs"
            />
          </div>

          <CustomSelect
            value={typeFilter}
            onChange={(val) => {
              setTypeFilter(val as 'all' | TransactionType);
              setPage(1);
            }}
            className="!py-2 !px-3 !text-xs"
            options={[
              { value: 'all', label: t(lang, 'allTypes') },
              { value: 'expense', label: t(lang, 'expensesType') },
              { value: 'income', label: t(lang, 'incomeType') },
              { value: 'transfer', label: t(lang, 'transfersType') },
            ]}
          />

          <CustomSelect
            value={categoryFilter}
            onChange={(val) => {
              setCategoryFilter(val);
              setPage(1);
            }}
            className="!py-2 !px-3 !text-xs"
            options={[
              { value: 'all', label: t(lang, 'allCategories') },
              ...state.categories.map((c) => ({ value: String(c.id), label: c.name })),
            ]}
          />

          <CustomSelect
            value={walletFilter}
            onChange={(val) => {
              setWalletFilter(val);
              setPage(1);
            }}
            className="!py-2 !px-3 !text-xs"
            options={[
              { value: 'all', label: t(lang, 'allWallets') },
              ...state.wallets.map((w) => ({ value: String(w.id), label: w.name })),
            ]}
          />

          <CustomSelect
            value={sortBy}
            onChange={(val) => {
              setSortBy(val as typeof sortBy);
              setPage(1);
            }}
            className="!py-2 !px-3 !text-xs"
            options={[
              { value: 'newest', label: t(lang, 'newestFirst') },
              { value: 'oldest', label: t(lang, 'oldestFirst') },
              { value: 'amount_desc', label: t(lang, 'highestAmount') },
              { value: 'amount_asc', label: t(lang, 'lowestAmount') },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#747E75]">
          <div className="flex items-center gap-2">
            <label htmlFor="tx-from">{t(lang, 'fromDate')}</label>
            <CustomDatePicker
              id="tx-from"
              value={dateFrom}
              allowClear
              placeholder="mm/dd/yyyy"
              onChange={(val) => {
                setDateFrom(val);
                setPage(1);
              }}
              className="!py-1.5 !px-2.5 !text-xs !rounded-lg min-w-[140px]"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="tx-to">{t(lang, 'toDate')}</label>
            <CustomDatePicker
              id="tx-to"
              value={dateTo}
              allowClear
              placeholder="mm/dd/yyyy"
              onChange={(val) => {
                setDateTo(val);
                setPage(1);
              }}
              className="!py-1.5 !px-2.5 !text-xs !rounded-lg min-w-[140px]"
            />
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setTypeFilter('all');
                setCategoryFilter('all');
                setWalletFilter('all');
                setDateFrom('');
                setDateTo('');
                setSearchDraft('');
                setGlobalSearch('');
                setPage(1);
              }}
              className="text-[#5D765F] dark:text-[#A9C2A9] font-medium hover:underline"
            >
              {t(lang, 'resetFilters')}
            </button>
          )}
        </div>
      </div>

      {/* Truly Empty Workspace State */}
      {isTrulyEmpty ? (
        <EmptyStateCard
          icon={<ArrowLeftRight className="w-5 h-5" />}
          title={t(lang, 'emptyTxTitle')}
          description={t(lang, 'emptyTxSubtitle')}
          primaryAction={{
            label: t(lang, 'addFirstTransaction'),
            onClick: () => onAddTransaction('expense'),
            icon: <Plus className="w-3.5 h-3.5" />,
          }}
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="mf-card overflow-hidden hidden md:block">
            {pageItems.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#747E75] dark:text-[#ABB4AA]">
                {t(lang, 'noMatchingTx')}
              </div>
            ) : (
              <div className={`overflow-x-auto ${isPageFetching ? 'opacity-70 transition-opacity' : ''}`}>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E7EBE4] dark:border-[#343D35] text-[11px] font-semibold uppercase tracking-wider text-[#747E75] dark:text-[#ABB4AA]">
                      <th className="py-3.5 px-5">{t(lang, 'colTransaction')}</th>
                      <th className="py-3.5 px-4">{t(lang, 'colCategory')}</th>
                      <th className="py-3.5 px-4">{t(lang, 'colDate')}</th>
                      <th className="py-3.5 px-4">{t(lang, 'colWallet')}</th>
                      <th className="py-3.5 px-4">{t(lang, 'colType')}</th>
                      <th className="py-3.5 px-4 text-right">{t(lang, 'colAmount')}</th>
                      <th className="py-3.5 px-5 text-right">{t(lang, 'colActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7EBE4] dark:divide-[#343D35] text-sm">
                    {pageItems.map((tx) => (
                      <TransactionRow
                        key={tx.id}
                        tx={tx}
                        category={tx.categoryId ? categoryMap.get(tx.categoryId) : undefined}
                        wallet={walletMap.get(tx.walletId)}
                        toWallet={tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined}
                        dateFormat={state.profile.dateFormat}
                        lang={lang}
                        typeLabelText={typeLabel(tx.type)}
                        onEdit={onEditTransaction}
                        onDelete={setDeletingTx}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Mobile Transaction Cards */}
          <div className={`space-y-3 md:hidden ${isPageFetching ? 'opacity-70 transition-opacity' : ''}`}>
            {pageItems.length === 0 ? (
              <div className="mf-card p-8 text-center text-sm text-[#747E75] dark:text-[#ABB4AA]">
                {t(lang, 'noMatchingTx')}
              </div>
            ) : (
              pageItems.map((tx) => (
                <TransactionMobileCard
                  key={tx.id}
                  tx={tx}
                  category={tx.categoryId ? categoryMap.get(tx.categoryId) : undefined}
                  wallet={walletMap.get(tx.walletId)}
                  dateFormat={state.profile.dateFormat}
                  lang={lang}
                  onEdit={onEditTransaction}
                  onDelete={setDeletingTx}
                />
              ))
            )}
          </div>
        </>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[#747E75] dark:text-[#ABB4AA]">
          <span className="tabular-nums">
            {t(lang, 'showingRange', {
              from: (currentPage - 1) * PAGE_SIZE + 1,
              to: Math.min(currentPage * PAGE_SIZE, totalCount),
              total: totalCount,
            })}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] disabled:opacity-40"
            >
              {t(lang, 'previous')}
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] disabled:opacity-40"
            >
              {t(lang, 'next')}
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingTx)}
        title={t(lang, 'deleteTransactionTitle')}
        message={t(lang, 'deleteTransactionMsg', { name: deletingTx?.description ?? '' })}
        confirmLabel={t(lang, 'deleteBtn')}
        cancelLabel={t(lang, 'cancel')}
        danger
        onCancel={() => setDeletingTx(null)}
        onConfirm={async () => {
          if (deletingTx) {
            await deleteTransaction(deletingTx.id);
            setDeletingTx(null);
          }
        }}
      />
    </div>
  );
};
