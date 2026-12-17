import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useFinanceActions, useFinanceData } from '../context/FinanceContext';
import { CategoryIcon } from '../components/CategoryIcon';
import { ConfirmDialog } from '../components/Modals';
import { convertCurrencyAmount, formatCurrencyBuckets, formatMoney } from '../utils/finance';
import { t } from '../utils/i18n';
import type { Category, CategoryType, CurrencyCode } from '../types/finance';

interface CategoriesPageProps {
  onAddCategory: (type: CategoryType) => void;
  onEditCategory: (cat: Category) => void;
}

interface CategoryStats {
  count: number;
  total: number;
  hasUnconverted: boolean;
  unconverted: Partial<Record<CurrencyCode, number>>;
}

const EMPTY_STATS: CategoryStats = {
  count: 0,
  total: 0,
  hasUnconverted: false,
  unconverted: {},
};

export const CategoriesPage: React.FC<CategoriesPageProps> = ({
  onAddCategory,
  onEditCategory,
}) => {
  const { state } = useFinanceData();
  const { deleteCategory } = useFinanceActions();

  const [filterType, setFilterType] = useState<'all' | CategoryType>('all');
  const [deletingCat, setDeletingCat] = useState<Category | null>(null);

  const lang = state.profile.language;
  const currency = state.profile.currency;

  const statsByCategory = useMemo(() => {
    const map = new Map<number, CategoryStats>();

    for (let i = 0; i < state.transactions.length; i++) {
      const tx = state.transactions[i];
      if (!tx.categoryId) continue;

      let entry = map.get(tx.categoryId);
      if (!entry) {
        entry = {
          count: 0,
          total: 0,
          hasUnconverted: false,
          unconverted: {},
        };
        map.set(tx.categoryId, entry);
      }

      entry.count += 1;
      const conv = convertCurrencyAmount(
        tx.amount,
        tx.currency,
        currency,
        tx.date,
        state.exchangeRates,
        tx,
      );
      if (conv) {
        entry.total += conv.amount;
      } else {
        entry.hasUnconverted = true;
        entry.unconverted[tx.currency] = (entry.unconverted[tx.currency] ?? 0) + tx.amount;
      }
    }

    for (const entry of map.values()) {
      entry.total =
        currency === 'UZS' ? Math.round(entry.total) : Math.round(entry.total * 100) / 100;
    }

    return map;
  }, [state.transactions, currency, state.exchangeRates]);

  const expenseCategories = useMemo(
    () => state.categories.filter((c) => c.type === 'expense'),
    [state.categories],
  );
  const incomeCategories = useMemo(
    () => state.categories.filter((c) => c.type === 'income'),
    [state.categories],
  );

  const renderSection = (title: string, items: Category[], sectionType: CategoryType) => (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
          {title}
        </h2>
        <button
          type="button"
          onClick={() => onAddCategory(sectionType)}
          className="text-xs font-semibold text-[#5D765F] dark:text-[#A9C2A9] hover:underline"
        >
          {sectionType === 'expense' ? t(lang, 'addExpenseCatShort') : t(lang, 'addIncomeCatShort')}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {items.map((cat) => {
          const stats = statsByCategory.get(cat.id) ?? EMPTY_STATS;
          return (
            <div key={cat.id} className="mf-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                  >
                    <CategoryIcon name={cat.icon} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#29322C] dark:text-[#EFF2ED] truncate">
                      {cat.name}
                    </div>
                    <div className="text-xs text-[#747E75] dark:text-[#ABB4AA] tabular-nums">
                      {stats.count} {stats.count === 1 ? t(lang, 'txSingular') : t(lang, 'txPlural')}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEditCategory(cat)}
                    aria-label={`${t(lang, 'editCategoryTitle')} ${cat.name}`}
                    className="p-1.5 rounded-lg text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingCat(cat)}
                    aria-label={`${t(lang, 'deleteBtn')} ${cat.name}`}
                    className="p-1.5 rounded-lg text-[#747E75] hover:text-[#C98275] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-[#E7EBE4] dark:border-[#343D35] space-y-1 text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-[#747E75] dark:text-[#ABB4AA]">{t(lang, 'totalVolume')}</span>
                  <span className="font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                    {formatMoney(stats.total, currency)}
                  </span>
                </div>
                {stats.hasUnconverted && (
                  <div className="text-[11px] text-[#BEA16D] dark:text-[#D0B37C]">
                    {formatCurrencyBuckets(stats.unconverted)}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );

  const filterLabels: Record<'all' | CategoryType, string> = {
    all: t(lang, 'filterAll'),
    expense: t(lang, 'typeExpense'),
    income: t(lang, 'typeIncome'),
  };

  const deletingCount = deletingCat ? (statsByCategory.get(deletingCat.id)?.count ?? 0) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            {t(lang, 'categories')}
          </h1>
          <p className="text-sm text-[#747E75] dark:text-[#ABB4AA] mt-1">
            {t(lang, 'categoriesSubtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onAddCategory(filterType === 'income' ? 'income' : 'expense')}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] text-xs font-semibold text-white dark:text-[#171B18] whitespace-nowrap transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'addCategory')}</span>
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EFF2EC] dark:bg-[#272F29] w-fit">
        {(['all', 'expense', 'income'] as const).map((tKey) => (
          <button
            key={tKey}
            type="button"
            onClick={() => setFilterType(tKey)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filterType === tKey
                ? 'bg-[#FFFFFF] dark:bg-[#202722] text-[#29322C] dark:text-[#EFF2ED]'
                : 'text-[#747E75] dark:text-[#ABB4AA]'
            }`}
          >
            {filterLabels[tKey]}
          </button>
        ))}
      </div>

      <div className="space-y-8">
        {(filterType === 'all' || filterType === 'expense') &&
          renderSection(t(lang, 'expenseCategories'), expenseCategories, 'expense')}
        {(filterType === 'all' || filterType === 'income') &&
          renderSection(t(lang, 'incomeCategories'), incomeCategories, 'income')}
      </div>

      <ConfirmDialog
        open={Boolean(deletingCat)}
        title={t(lang, 'deleteCategoryTitle')}
        message={
          deletingCat && deletingCount > 0
            ? t(lang, 'deleteCategoryBlockedMsg', {
                name: deletingCat.name,
                count: deletingCount,
              })
            : t(lang, 'deleteCategoryMsg', { name: deletingCat?.name ?? '' })
        }
        confirmLabel={
          deletingCat && deletingCount > 0 ? t(lang, 'understood') : t(lang, 'deleteBtn')
        }
        cancelLabel={t(lang, 'cancel')}
        danger={Boolean(deletingCat && deletingCount === 0)}
        onCancel={() => setDeletingCat(null)}
        onConfirm={async () => {
          if (deletingCat) {
            if (deletingCount === 0) {
              await deleteCategory(deletingCat.id);
            }
            setDeletingCat(null);
          }
        }}
      />
    </div>
  );
};
