import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Wallet as WalletIcon, X } from 'lucide-react';
import { CustomDatePicker, CustomMonthPicker, CustomSelect, FormattedNumberInput } from './FormControls';
import { useFinanceActions, useFinanceData } from '../context/FinanceContext';
import { CATEGORY_COLOR_SWATCHES, CATEGORY_ICON_NAMES, CategoryIcon } from './CategoryIcon';
import {
  calculateWalletBalance,
  formatMoney,
  getLocalDateString,
} from '../utils/finance';
import { t } from '../utils/i18n';
import type {
  BillingFrequency,
  Budget,
  Category,
  CategoryType,
  ContributionType,
  CurrencyCode,
  SavingsGoal,
  Subscription,
  Transaction,
  TransactionType,
  Wallet,
  WalletType,
} from '../types/finance';

const ModalShell: React.FC<{
  title: string;
  subtitle?: string;
  closeLabel: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, subtitle, closeLabel, onClose, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[24px] sm:rounded-[22px] bg-[#FFFFFF] dark:bg-[#202722] border border-[#E7EBE4] dark:border-[#343D35] shadow-xl p-6 relative">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h3 className="font-serif-display text-2xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="p-1.5 rounded-xl text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

const WalletRequiredNotice: React.FC<{
  message: string;
  actionLabel: string;
  onCreateWallet?: () => void;
}> = ({ message, actionLabel, onCreateWallet }) => (
  <div className="rounded-xl border border-[#BEA16D]/40 bg-[#BEA16D]/10 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5">
    <div className="flex items-center gap-2 text-xs text-[#29322C] dark:text-[#EFF2ED]">
      <WalletIcon className="w-4 h-4 text-[#BEA16D] shrink-0" />
      <span>{message}</span>
    </div>
    {onCreateWallet && (
      <button
        type="button"
        onClick={onCreateWallet}
        className="px-3 py-1.5 rounded-lg bg-[#718A75] dark:bg-[#91AA91] text-[11px] font-semibold text-white dark:text-[#171B18] hover:bg-[#5D765F] transition-colors whitespace-nowrap"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const TransactionModal: React.FC<{
  open: boolean;
  initialType?: TransactionType;
  editing?: Transaction | null;
  onOpenWalletModal?: () => void;
  onClose: () => void;
}> = ({ open, initialType = 'expense', editing, onOpenWalletModal, onClose }) => {
  const { state } = useFinanceData();
  const { addTransaction, updateTransaction } = useFinanceActions();
  const lang = state.profile.language;
  const tz = state.profile.timezone;
  const hasWallets = state.wallets.length > 0;

  const [type, setType] = useState<TransactionType>(initialType);
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(state.profile.currency);
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [walletId, setWalletId] = useState<number | ''>(state.wallets[0]?.id ?? '');
  const [toWalletId, setToWalletId] = useState<number | ''>(
    state.wallets[1]?.id ?? state.wallets[0]?.id ?? '',
  );
  const [date, setDate] = useState(() => getLocalDateString(tz));
  const [description, setDescription] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const prevInitKeyRef = useRef<string | null>(null);
  const initKey = open ? `${editing?.id ?? 'new'}:${initialType}` : null;

  useEffect(() => {
    if (!open) {
      prevInitKeyRef.current = null;
      return;
    }
    if (prevInitKeyRef.current === initKey) return;
    prevInitKeyRef.current = initKey;

    setError('');
    setSaving(false);
    if (editing) {
      setType(editing.type);
      setAmount(String(editing.amount));
      setCurrency(editing.currency);
      setCategoryId(editing.categoryId ?? '');
      setWalletId(editing.walletId);
      setToWalletId(
        editing.toWalletId ??
          state.wallets.find((w) => w.id !== editing.walletId)?.id ??
          editing.walletId,
      );
      setDate(editing.date);
      setDescription(editing.description);
      setNote(editing.note ?? '');
    } else {
      setType(initialType);
      setAmount('');
      setCurrency(state.profile.currency);
      const defaultCat = state.categories.find(
        (c) => c.type === (initialType === 'income' ? 'income' : 'expense'),
      );
      setCategoryId(defaultCat?.id ?? '');
      setWalletId(state.wallets[0]?.id ?? '');
      setToWalletId(state.wallets[1]?.id ?? state.wallets[0]?.id ?? '');
      setDate(getLocalDateString(tz));
      setDescription('');
      setNote('');
    }
  }, [
    open,
    initKey,
    editing,
    initialType,
    state.categories,
    state.profile.currency,
    state.wallets,
    tz,
  ]);

  const filteredCategories = useMemo(
    () =>
      state.categories.filter((c) =>
        type === 'income' ? c.type === 'income' : c.type === 'expense',
      ),
    [state.categories, type],
  );

  if (!open) return null;

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType !== 'transfer') {
      const firstCat = state.categories.find((c) => c.type === nextType);
      setCategoryId(firstCat?.id ?? '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!hasWallets || !walletId) {
      setError(t(lang, 'walletRequiredPrompt'));
      return;
    }
    const numAmount = Math.round(Number(amount.replace(/\s+/g, '')));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError(t(lang, 'errPositiveAmount'));
      return;
    }
    if (!description.trim()) {
      setError(t(lang, 'errDescriptionRequired'));
      return;
    }
    if (!date) {
      setError(t(lang, 'errDateRequired'));
      return;
    }
    if (type !== 'transfer' && !categoryId) {
      setError(t(lang, 'errCategoryRequired'));
      return;
    }
    if (type === 'transfer' && (!toWalletId || walletId === toWalletId)) {
      setError(t(lang, 'errSameWallets'));
      return;
    }

    setSaving(true);
    try {
      const payload: Omit<Transaction, 'id'> = {
        type,
        amount: numAmount,
        currency,
        categoryId: type === 'transfer' ? null : Number(categoryId),
        walletId: Number(walletId),
        toWalletId: type === 'transfer' ? Number(toWalletId) : null,
        date,
        description: description.trim(),
        note: note.trim() || undefined,
      };
      if (editing) {
        await updateTransaction(editing.id, payload);
      } else {
        await addTransaction(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(lang, 'errSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={editing ? t(lang, 'editTransactionTitle') : t(lang, 'recordTransactionTitle')}
      subtitle={t(lang, 'transactionModalSubtitle')}
      closeLabel={t(lang, 'closeModal')}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {!hasWallets && (
          <WalletRequiredNotice
            message={t(lang, 'walletRequiredPrompt')}
            actionLabel={t(lang, 'createAWallet')}
            onCreateWallet={
              onOpenWalletModal
                ? () => {
                    onClose();
                    onOpenWalletModal();
                  }
                : undefined
            }
          />
        )}

        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#EFF2EC] dark:bg-[#272F29]">
          {(['expense', 'income', 'transfer'] as TransactionType[]).map((tKey) => (
            <button
              key={tKey}
              type="button"
              onClick={() => handleTypeChange(tKey)}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                type === tKey
                  ? 'bg-[#FFFFFF] dark:bg-[#202722] text-[#29322C] dark:text-[#EFF2ED] shadow-xs'
                  : 'text-[#747E75] dark:text-[#ABB4AA] hover:text-[#29322C] dark:hover:text-[#EFF2ED]'
              }`}
            >
              {tKey === 'expense'
                ? t(lang, 'typeExpense')
                : tKey === 'income'
                  ? t(lang, 'typeIncome')
                  : t(lang, 'typeTransfer')}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label htmlFor="tx-amount" className="block text-xs font-medium mb-1">
              {t(lang, 'amountLabel')}
            </label>
            <FormattedNumberInput
              id="tx-amount"
              value={amount}
              onChange={setAmount}
              placeholder="450,000"
            />
          </div>
          <div>
            <label htmlFor="tx-currency" className="block text-xs font-medium mb-1">
              {t(lang, 'currencyLabel')}
            </label>
            <CustomSelect
              id="tx-currency"
              value={currency}
              onChange={(val) => setCurrency(val as CurrencyCode)}
              options={[
                { value: 'UZS', label: 'UZS' },
                { value: 'USD', label: 'USD' },
                { value: 'EUR', label: 'EUR' },
              ]}
            />
          </div>
        </div>

        <div>
          <label htmlFor="tx-description" className="block text-xs font-medium mb-1">
            {t(lang, 'descriptionLabel')}
          </label>
          <input
            id="tx-description"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              type === 'transfer'
                ? t(lang, 'descriptionPlaceholderTransfer')
                : t(lang, 'descriptionPlaceholderTx')
            }
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm focus:outline-none focus:ring-2 focus:ring-[#718A75]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {type !== 'transfer' && (
            <div>
              <label htmlFor="tx-category" className="block text-xs font-medium mb-1">
                {t(lang, 'categoryLabel')}
              </label>
              <CustomSelect
                id="tx-category"
                value={categoryId}
                onChange={(val) => setCategoryId(val ? Number(val) : '')}
                placeholder={t(lang, 'selectCategory')}
                options={[
                  { value: '', label: t(lang, 'selectCategory') },
                  ...filteredCategories.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>
          )}

          <div>
            <label htmlFor="tx-wallet" className="block text-xs font-medium mb-1">
              {type === 'transfer' ? t(lang, 'fromWallet') : t(lang, 'walletLabel')}
            </label>
            <CustomSelect
              id="tx-wallet"
              value={walletId}
              disabled={!hasWallets}
              onChange={(val) => setWalletId(val ? Number(val) : '')}
              placeholder={t(lang, 'createAWallet')}
              options={
                hasWallets
                  ? state.wallets.map((w) => ({ value: w.id, label: w.name }))
                  : [{ value: '', label: t(lang, 'createAWallet') }]
              }
            />
          </div>

          {type === 'transfer' && (
            <div>
              <label htmlFor="tx-to-wallet" className="block text-xs font-medium mb-1">
                {t(lang, 'toWallet')}
              </label>
              <CustomSelect
                id="tx-to-wallet"
                value={toWalletId}
                disabled={!hasWallets}
                onChange={(val) => setToWalletId(val ? Number(val) : '')}
                placeholder={t(lang, 'createAWallet')}
                options={
                  hasWallets
                    ? state.wallets.map((w) => ({ value: w.id, label: w.name }))
                    : [{ value: '', label: t(lang, 'createAWallet') }]
                }
              />
            </div>
          )}

          <div className={type === 'transfer' ? 'sm:col-span-2' : ''}>
            <label htmlFor="tx-date" className="block text-xs font-medium mb-1">
              {t(lang, 'dateLabel')}
            </label>
            <CustomDatePicker
              id="tx-date"
              value={date}
              onChange={setDate}
            />
          </div>
        </div>

        <div>
          <label htmlFor="tx-note" className="block text-xs font-medium mb-1">
            {t(lang, 'optionalNote')}
          </label>
          <input
            id="tx-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t(lang, 'anyAdditionalDetail')}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm focus:outline-none focus:ring-2 focus:ring-[#718A75]"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#C98275] dark:text-[#D69689] bg-[#C98275]/10 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium text-[#747E75] hover:text-[#29322C] dark:hover:text-[#EFF2ED] disabled:opacity-60"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            disabled={saving || !hasWallets}
            className="px-5 py-2.5 rounded-xl bg-[#718A75] dark:bg-[#91AA91] hover:bg-[#5D765F] text-xs font-semibold text-white dark:text-[#171B18] transition-colors disabled:opacity-60"
          >
            {saving
              ? t(lang, 'saving')
              : editing
                ? t(lang, 'saveChanges')
                : t(lang, 'saveTransaction')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

export const BudgetModal: React.FC<{
  open: boolean;
  month: string;
  editing?: Budget | null;
  onClose: () => void;
}> = ({ open, month, editing, onClose }) => {
  const { state } = useFinanceData();
  const { saveBudget } = useFinanceActions();
  const lang = state.profile.language;

  const expenseCategories = useMemo(
    () => state.categories.filter((c) => c.type === 'expense'),
    [state.categories],
  );

  const [categoryId, setCategoryId] = useState<number>(expenseCategories[0]?.id ?? 1);
  const [limitAmount, setLimitAmount] = useState('');
  const [budgetMonth, setBudgetMonth] = useState(month);
  const [currency, setCurrency] = useState<CurrencyCode>(state.profile.currency);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const prevInitKeyRef = useRef<string | null>(null);
  const initKey = open ? `${editing?.id ?? 'new'}:${month}` : null;

  useEffect(() => {
    if (!open) {
      prevInitKeyRef.current = null;
      return;
    }
    if (prevInitKeyRef.current === initKey) return;
    prevInitKeyRef.current = initKey;

    setError('');
    setSaving(false);
    if (editing) {
      setCategoryId(editing.categoryId);
      setLimitAmount(String(editing.limitAmount));
      setBudgetMonth(editing.month);
      setCurrency(editing.currency ?? state.profile.currency);
    } else {
      setCategoryId(expenseCategories[0]?.id ?? 1);
      setLimitAmount('');
      setBudgetMonth(month);
      setCurrency(state.profile.currency);
    }
  }, [open, initKey, editing, month, expenseCategories, state.profile.currency]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    const num = Math.round(Number(limitAmount));
    if (!Number.isFinite(num) || num <= 0) {
      setError(t(lang, 'errBudgetLimitPositive'));
      return;
    }
    setSaving(true);
    try {
      await saveBudget({
        categoryId: Number(categoryId),
        limitAmount: num,
        month: budgetMonth,
        currency,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(lang, 'errSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={editing ? t(lang, 'editBudgetTitle') : t(lang, 'setBudgetTitle')}
      subtitle={t(lang, 'budgetModalSubtitle')}
      closeLabel={t(lang, 'closeModal')}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label htmlFor="budget-category" className="block text-xs font-medium mb-1">
              {t(lang, 'expenseCategoryLabel')}
            </label>
            <CustomSelect
              id="budget-category"
              value={categoryId}
              onChange={(val) => setCategoryId(Number(val))}
              disabled={Boolean(editing)}
              options={expenseCategories.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>
          <div>
            <label htmlFor="budget-currency" className="block text-xs font-medium mb-1">
              {t(lang, 'currencyLabel')}
            </label>
            <CustomSelect
              id="budget-currency"
              value={currency}
              onChange={(val) => setCurrency(val as CurrencyCode)}
              options={[
                { value: 'UZS', label: 'UZS' },
                { value: 'USD', label: 'USD' },
                { value: 'EUR', label: 'EUR' },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="budget-limit" className="block text-xs font-medium mb-1">
              {t(lang, 'monthlyLimitLabel', { currency })}
            </label>
            <FormattedNumberInput
              id="budget-limit"
              value={limitAmount}
              onChange={setLimitAmount}
              placeholder="1,000,000"
            />
          </div>
          <div>
            <label htmlFor="budget-month" className="block text-xs font-medium mb-1">
              {t(lang, 'monthLabel')}
            </label>
            <CustomMonthPicker
              id="budget-month"
              value={budgetMonth}
              onChange={setBudgetMonth}
              className="w-full !py-2.5 !text-sm !bg-[#F6F7F4] dark:!bg-[#171B18]"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#C98275] dark:text-[#D69689] bg-[#C98275]/10 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium text-[#747E75] disabled:opacity-60"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] text-xs font-semibold text-white dark:text-[#171B18] disabled:opacity-60"
          >
            {saving ? t(lang, 'saving') : t(lang, 'saveBudget')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

export const SavingsGoalModal: React.FC<{
  open: boolean;
  editing?: SavingsGoal | null;
  onClose: () => void;
}> = ({ open, editing, onClose }) => {
  const { state } = useFinanceData();
  const { addSavingsGoal, updateSavingsGoal } = useFinanceActions();
  const lang = state.profile.language;

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [targetDate, setTargetDate] = useState('');
  const [color, setColor] = useState('#718A75');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const prevInitKeyRef = useRef<string | null>(null);
  const initKey = open ? `${editing?.id ?? 'new'}` : null;

  useEffect(() => {
    if (!open) {
      prevInitKeyRef.current = null;
      return;
    }
    if (prevInitKeyRef.current === initKey) return;
    prevInitKeyRef.current = initKey;

    setError('');
    setSaving(false);
    if (editing) {
      setName(editing.name);
      setTargetAmount(String(editing.targetAmount));
      setCurrentAmount(String(editing.currentAmount));
      setTargetDate(editing.targetDate ?? '');
      setColor(editing.color);
    } else {
      setName('');
      setTargetAmount('');
      setCurrentAmount('0');
      setTargetDate('');
      setColor('#718A75');
    }
  }, [open, initKey, editing]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    const target = Math.round(Number(targetAmount));
    const current = Math.round(Number(currentAmount || 0));
    if (!name.trim()) {
      setError(t(lang, 'errGoalNameRequired'));
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      setError(t(lang, 'errTargetPositive'));
      return;
    }
    if (!Number.isFinite(current) || current < 0) {
      setError(t(lang, 'errStartingNegative'));
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateSavingsGoal(editing.id, {
          name: name.trim(),
          targetAmount: target,
          currentAmount: current,
          targetDate: targetDate || undefined,
          color,
          isCompleted: current >= target,
        });
      } else {
        await addSavingsGoal({
          name: name.trim(),
          targetAmount: target,
          currentAmount: current,
          targetDate: targetDate || undefined,
          color,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(lang, 'errSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={editing ? t(lang, 'editGoalTitle') : t(lang, 'createGoalTitle')}
      subtitle={t(lang, 'goalModalSubtitle')}
      closeLabel={t(lang, 'closeModal')}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="goal-name" className="block text-xs font-medium mb-1">
            {t(lang, 'goalNameLabel')}
          </label>
          <input
            id="goal-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t(lang, 'goalPlaceholder')}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="goal-target" className="block text-xs font-medium mb-1">
              {t(lang, 'targetAmountLabel', { currency: state.profile.currency })}
            </label>
            <FormattedNumberInput
              id="goal-target"
              value={targetAmount}
              onChange={setTargetAmount}
              placeholder="15,000,000"
            />
          </div>
          <div>
            <label htmlFor="goal-current" className="block text-xs font-medium mb-1">
              {t(lang, 'startingSavedLabel')}
            </label>
            <FormattedNumberInput
              id="goal-current"
              value={currentAmount}
              onChange={setCurrentAmount}
              placeholder="0"
            />
          </div>
        </div>

        <div>
          <label htmlFor="goal-date" className="block text-xs font-medium mb-1">
            {t(lang, 'targetDateOptional')}
          </label>
          <CustomDatePicker
            id="goal-date"
            value={targetDate}
            onChange={setTargetDate}
            placeholder="mm/dd/yyyy"
            allowClear
          />
        </div>

        <div>
          <span className="block text-xs font-medium mb-1.5">{t(lang, 'jarTint')}</span>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setColor(swatch)}
                aria-label={`Select color ${swatch}`}
                className={`w-7 h-7 rounded-full border-2 transition-transform ${
                  color === swatch ? 'border-[#29322C] dark:border-white scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#C98275] dark:text-[#D69689] bg-[#C98275]/10 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium text-[#747E75] disabled:opacity-60"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] text-xs font-semibold text-white dark:text-[#171B18] disabled:opacity-60"
          >
            {saving
              ? t(lang, 'saving')
              : editing
                ? t(lang, 'saveGoal')
                : t(lang, 'createJar')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

export const ContributionModal: React.FC<{
  goal: SavingsGoal | null;
  initialMode?: ContributionType;
  onOpenWalletModal?: () => void;
  onClose: () => void;
}> = ({ goal, initialMode = 'deposit', onOpenWalletModal, onClose }) => {
  const { state } = useFinanceData();
  const { contributeToGoal } = useFinanceActions();
  const lang = state.profile.language;
  const tz = state.profile.timezone;
  const hasWallets = state.wallets.length > 0;

  const [type, setType] = useState<ContributionType>(initialMode);
  const [walletId, setWalletId] = useState<number | ''>(state.wallets[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(() => getLocalDateString(tz));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const prevInitKeyRef = useRef<string | null>(null);
  const initKey = goal ? `${goal.id}:${initialMode}` : null;

  useEffect(() => {
    if (!goal) {
      prevInitKeyRef.current = null;
      return;
    }
    if (prevInitKeyRef.current === initKey) return;
    prevInitKeyRef.current = initKey;

    setType(initialMode);
    setWalletId(state.wallets[0]?.id ?? '');
    setAmount('');
    setNote('');
    setDate(getLocalDateString(tz));
    setError('');
    setSaving(false);
  }, [goal, initKey, initialMode, state.wallets, tz]);

  if (!goal) return null;

  const selectedWallet = walletId
    ? state.wallets.find((w) => w.id === Number(walletId))
    : undefined;
  const walletBalance = selectedWallet
    ? calculateWalletBalance(
        selectedWallet,
        state.transactions,
        state.savingsContributions,
        state.exchangeRates,
      )
    : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!hasWallets || !walletId) {
      setError(t(lang, 'walletRequiredPrompt'));
      return;
    }
    const num = Math.round(Number(amount));
    if (!Number.isFinite(num) || num <= 0) {
      setError(t(lang, 'errPositiveAmount'));
      return;
    }
    if (type === 'withdraw' && num > goal.currentAmount) {
      setError(t(lang, 'errWithdrawTooMuch'));
      return;
    }
    setSaving(true);
    try {
      await contributeToGoal(goal.id, {
        walletId: Number(walletId),
        amount: num,
        type,
        note: note.trim() || undefined,
        date,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(lang, 'errSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={goal.name}
      subtitle={t(lang, 'contribModalSubtitle')}
      closeLabel={t(lang, 'closeModal')}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {!hasWallets && (
          <WalletRequiredNotice
            message={t(lang, 'walletRequiredPrompt')}
            actionLabel={t(lang, 'createAWallet')}
            onCreateWallet={
              onOpenWalletModal
                ? () => {
                    onClose();
                    onOpenWalletModal();
                  }
                : undefined
            }
          />
        )}

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#EFF2EC] dark:bg-[#272F29]">
          {(['deposit', 'withdraw'] as ContributionType[]).map((modeKey) => (
            <button
              key={modeKey}
              type="button"
              onClick={() => setType(modeKey)}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                type === modeKey
                  ? 'bg-[#FFFFFF] dark:bg-[#202722] text-[#29322C] dark:text-[#EFF2ED]'
                  : 'text-[#747E75]'
              }`}
            >
              {modeKey === 'deposit' ? t(lang, 'addMoneyTab') : t(lang, 'withdrawTab')}
            </button>
          ))}
        </div>

        <div>
          <label htmlFor="contrib-wallet" className="block text-xs font-medium mb-1">
            {type === 'deposit' ? t(lang, 'sourceWallet') : t(lang, 'returnToWallet')}
          </label>
          <CustomSelect
            id="contrib-wallet"
            value={walletId}
            disabled={!hasWallets}
            onChange={(val) => setWalletId(val ? Number(val) : '')}
            placeholder={t(lang, 'createAWallet')}
            options={
              hasWallets
                ? state.wallets.map((w) => ({ value: w.id, label: w.name }))
                : [{ value: '', label: t(lang, 'createAWallet') }]
            }
          />
          {selectedWallet && (
            <p className="text-[11px] text-[#747E75] mt-1 tabular-nums">
              {t(lang, 'availableInWallet', {
                amount: formatMoney(
                  walletBalance,
                  selectedWallet.currency ?? state.profile.currency,
                ),
              })}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="contrib-amount" className="block text-xs font-medium mb-1">
              {t(lang, 'amountLabel')}
            </label>
            <FormattedNumberInput
              id="contrib-amount"
              value={amount}
              onChange={setAmount}
              placeholder="500,000"
            />
          </div>
          <div>
            <label htmlFor="contrib-date" className="block text-xs font-medium mb-1">
              {t(lang, 'dateLabel')}
            </label>
            <CustomDatePicker
              id="contrib-date"
              value={date}
              onChange={setDate}
            />
          </div>
        </div>

        <div>
          <label htmlFor="contrib-note" className="block text-xs font-medium mb-1">
            {t(lang, 'optionalNote')}
          </label>
          <input
            id="contrib-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t(lang, 'monthlyMilestonePlaceholder')}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#C98275] dark:text-[#D69689] bg-[#C98275]/10 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium text-[#747E75] disabled:opacity-60"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            disabled={saving || !hasWallets}
            className="px-5 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] text-xs font-semibold text-white dark:text-[#171B18] disabled:opacity-60"
          >
            {saving
              ? t(lang, 'saving')
              : type === 'deposit'
                ? t(lang, 'addToJarBtn')
                : t(lang, 'withdrawBtn')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

export const WalletModal: React.FC<{
  open: boolean;
  editing?: Wallet | null;
  onClose: () => void;
}> = ({ open, editing, onClose }) => {
  const { state } = useFinanceData();
  const { addWallet, updateWallet } = useFinanceActions();
  const lang = state.profile.language;

  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>('bank_card');
  const [currency, setCurrency] = useState<CurrencyCode>(state.profile.currency);
  const [initialBalance, setInitialBalance] = useState('0');
  const [color, setColor] = useState('#718A75');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const prevInitKeyRef = useRef<string | null>(null);
  const initKey = open ? `${editing?.id ?? 'new'}` : null;

  useEffect(() => {
    if (!open) {
      prevInitKeyRef.current = null;
      return;
    }
    if (prevInitKeyRef.current === initKey) return;
    prevInitKeyRef.current = initKey;

    setError('');
    setSaving(false);
    if (editing) {
      setName(editing.name);
      setType(editing.type);
      setCurrency(editing.currency);
      setInitialBalance(String(editing.initialBalance));
      setColor(editing.color);
    } else {
      setName('');
      setType('bank_card');
      setCurrency(state.profile.currency);
      setInitialBalance('0');
      setColor('#718A75');
    }
  }, [open, initKey, editing, state.profile.currency]);

  if (!open) return null;

  const iconForType = (wt: WalletType) =>
    wt === 'cash'
      ? 'Banknote'
      : wt === 'savings'
        ? 'Landmark'
        : wt === 'bank_card'
          ? 'CreditCard'
          : 'Wallet';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!name.trim()) {
      setError(t(lang, 'errWalletNameRequired'));
      return;
    }
    const bal = Math.round(Number(initialBalance || 0));
    if (!Number.isFinite(bal)) {
      setError(t(lang, 'errValidNumber'));
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        type,
        currency,
        initialBalance: bal,
        color,
        icon: iconForType(type),
      };
      if (editing) {
        await updateWallet(editing.id, payload);
      } else {
        await addWallet(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(lang, 'errSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={editing ? t(lang, 'editWalletTitle') : t(lang, 'createWalletTitle')}
      closeLabel={t(lang, 'closeModal')}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="wallet-name" className="block text-xs font-medium mb-1">
            {t(lang, 'walletNameLabel')}
          </label>
          <input
            id="wallet-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t(lang, 'walletPlaceholder')}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="wallet-type" className="block text-xs font-medium mb-1">
              {t(lang, 'typeLabel')}
            </label>
            <CustomSelect
              id="wallet-type"
              value={type}
              onChange={(val) => setType(val as WalletType)}
              options={[
                { value: 'bank_card', label: t(lang, 'walletTypeBankCard') },
                { value: 'cash', label: t(lang, 'walletTypeCash') },
                { value: 'savings', label: t(lang, 'walletTypeSavings') },
                { value: 'other', label: t(lang, 'walletTypeOther') },
              ]}
            />
          </div>
          <div>
            <label htmlFor="wallet-currency" className="block text-xs font-medium mb-1">
              {t(lang, 'currencyLabel')}
            </label>
            <CustomSelect
              id="wallet-currency"
              value={currency}
              onChange={(val) => setCurrency(val as CurrencyCode)}
              options={[
                { value: 'UZS', label: 'UZS' },
                { value: 'USD', label: 'USD' },
                { value: 'EUR', label: 'EUR' },
              ]}
            />
          </div>
          <div>
            <label htmlFor="wallet-initial" className="block text-xs font-medium mb-1">
              {t(lang, 'initialBalanceLabel')}
            </label>
            <FormattedNumberInput
              id="wallet-initial"
              value={initialBalance}
              onChange={setInitialBalance}
              allowNegative
              placeholder="1,000,000"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium mb-1.5">{t(lang, 'accentColor')}</span>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_COLOR_SWATCHES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setColor(s)}
                aria-label={`Wallet color ${s}`}
                className={`w-7 h-7 rounded-full border-2 ${
                  color === s ? 'border-[#29322C] dark:border-white scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: s }}
              />
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#C98275] dark:text-[#D69689] bg-[#C98275]/10 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium text-[#747E75] disabled:opacity-60"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] text-xs font-semibold text-white dark:text-[#171B18] disabled:opacity-60"
          >
            {saving
              ? t(lang, 'saving')
              : editing
                ? t(lang, 'saveWallet')
                : t(lang, 'createWalletBtn')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

export const CategoryModal: React.FC<{
  open: boolean;
  defaultType?: CategoryType;
  editing?: Category | null;
  onClose: () => void;
}> = ({ open, defaultType = 'expense', editing, onClose }) => {
  const { state } = useFinanceData();
  const { addCategory, updateCategory } = useFinanceActions();
  const lang = state.profile.language;

  const [name, setName] = useState('');
  const [type, setType] = useState<CategoryType>(defaultType);
  const [icon, setIcon] = useState('Tag');
  const [color, setColor] = useState('#718A75');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const prevInitKeyRef = useRef<string | null>(null);
  const initKey = open ? `${editing?.id ?? 'new'}:${defaultType}` : null;

  useEffect(() => {
    if (!open) {
      prevInitKeyRef.current = null;
      return;
    }
    if (prevInitKeyRef.current === initKey) return;
    prevInitKeyRef.current = initKey;

    setError('');
    setSaving(false);
    if (editing) {
      setName(editing.name);
      setType(editing.type);
      setIcon(editing.icon);
      setColor(editing.color);
    } else {
      setName('');
      setType(defaultType);
      setIcon('ShoppingBag');
      setColor('#718A75');
    }
  }, [open, initKey, editing, defaultType]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!name.trim()) {
      setError(t(lang, 'errCategoryNameRequired'));
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateCategory(editing.id, { name: name.trim(), type, icon, color });
      } else {
        await addCategory({ name: name.trim(), type, icon, color });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(lang, 'errSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={editing ? t(lang, 'editCategoryTitle') : t(lang, 'addCategoryTitle')}
      closeLabel={t(lang, 'closeModal')}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#EFF2EC] dark:bg-[#272F29]">
          {(['expense', 'income'] as CategoryType[]).map((tKey) => (
            <button
              key={tKey}
              type="button"
              onClick={() => setType(tKey)}
              className={`py-2 rounded-lg text-xs font-semibold ${
                type === tKey
                  ? 'bg-[#FFFFFF] dark:bg-[#202722] text-[#29322C] dark:text-[#EFF2ED]'
                  : 'text-[#747E75]'
              }`}
            >
              {tKey === 'expense' ? t(lang, 'typeExpense') : t(lang, 'typeIncome')}
            </button>
          ))}
        </div>

        <div>
          <label htmlFor="cat-name" className="block text-xs font-medium mb-1">
            {t(lang, 'categoryNameLabel')}
          </label>
          <input
            id="cat-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t(lang, 'categoryPlaceholder')}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm"
          />
        </div>

        <div>
          <span className="block text-xs font-medium mb-1.5">{t(lang, 'iconLabel')}</span>
          <div className="grid grid-cols-6 gap-2">
            {CATEGORY_ICON_NAMES.map((iconName) => (
              <button
                key={iconName}
                type="button"
                onClick={() => setIcon(iconName)}
                aria-label={`Icon ${iconName}`}
                className={`h-9 rounded-xl border flex items-center justify-center transition-colors ${
                  icon === iconName
                    ? 'border-[#718A75] bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9]'
                    : 'border-[#E7EBE4] dark:border-[#343D35] text-[#747E75]'
                }`}
              >
                <CategoryIcon name={iconName} className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium mb-1.5">{t(lang, 'colorLabel')}</span>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_COLOR_SWATCHES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setColor(s)}
                aria-label={`Color ${s}`}
                className={`w-7 h-7 rounded-full border-2 ${
                  color === s ? 'border-[#29322C] dark:border-white scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: s }}
              />
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#C98275] dark:text-[#D69689] bg-[#C98275]/10 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium text-[#747E75] disabled:opacity-60"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] text-xs font-semibold text-white dark:text-[#171B18] disabled:opacity-60"
          >
            {saving ? t(lang, 'saving') : t(lang, 'saveCategory')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

export const SubscriptionModal: React.FC<{
  open: boolean;
  editing?: Subscription | null;
  onOpenWalletModal?: () => void;
  onClose: () => void;
}> = ({ open, editing, onOpenWalletModal, onClose }) => {
  const { state } = useFinanceData();
  const { addSubscription, updateSubscription } = useFinanceActions();
  const lang = state.profile.language;
  const tz = state.profile.timezone;
  const hasWallets = state.wallets.length > 0;

  const expenseCats = useMemo(
    () => state.categories.filter((c) => c.type === 'expense'),
    [state.categories],
  );

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(state.profile.currency);
  const [frequency, setFrequency] = useState<BillingFrequency>('monthly');
  const [nextPaymentDate, setNextPaymentDate] = useState(() => getLocalDateString(tz));
  const [categoryId, setCategoryId] = useState<number | ''>(expenseCats[0]?.id ?? '');
  const [walletId, setWalletId] = useState<number | ''>(state.wallets[0]?.id ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const prevInitKeyRef = useRef<string | null>(null);
  const initKey = open ? `${editing?.id ?? 'new'}` : null;

  useEffect(() => {
    if (!open) {
      prevInitKeyRef.current = null;
      return;
    }
    if (prevInitKeyRef.current === initKey) return;
    prevInitKeyRef.current = initKey;

    setError('');
    setSaving(false);
    if (editing) {
      setName(editing.name);
      setAmount(String(editing.amount));
      setCurrency(editing.currency ?? state.profile.currency);
      setFrequency(editing.frequency);
      setNextPaymentDate(editing.nextPaymentDate);
      setCategoryId(editing.categoryId ?? '');
      setWalletId(editing.walletId);
    } else {
      setName('');
      setAmount('');
      setCurrency(state.profile.currency);
      setFrequency('monthly');
      setNextPaymentDate(getLocalDateString(tz));
      setCategoryId(expenseCats[0]?.id ?? '');
      setWalletId(state.wallets[0]?.id ?? '');
    }
  }, [open, initKey, editing, expenseCats, state.wallets, state.profile.currency, tz]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!hasWallets || !walletId) {
      setError(t(lang, 'walletRequiredPrompt'));
      return;
    }
    const num = Math.round(Number(amount));
    if (!name.trim()) {
      setError(t(lang, 'errServiceNameRequired'));
      return;
    }
    if (!Number.isFinite(num) || num <= 0) {
      setError(t(lang, 'errPositiveAmount'));
      return;
    }
    setSaving(true);
    try {
      const payload: Omit<Subscription, 'id'> = {
        name: name.trim(),
        amount: num,
        currency,
        frequency,
        nextPaymentDate,
        categoryId: categoryId ? Number(categoryId) : null,
        walletId: Number(walletId),
        isActive: editing ? editing.isActive : true,
        lastPaidDate: editing?.lastPaidDate,
      };
      if (editing) {
        await updateSubscription(editing.id, payload);
      } else {
        await addSubscription(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(lang, 'errSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={editing ? t(lang, 'editSubscriptionTitle') : t(lang, 'addSubscriptionTitle')}
      closeLabel={t(lang, 'closeModal')}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {!hasWallets && (
          <WalletRequiredNotice
            message={t(lang, 'walletRequiredPrompt')}
            actionLabel={t(lang, 'createAWallet')}
            onCreateWallet={
              onOpenWalletModal
                ? () => {
                    onClose();
                    onOpenWalletModal();
                  }
                : undefined
            }
          />
        )}

        <div>
          <label htmlFor="sub-name" className="block text-xs font-medium mb-1">
            {t(lang, 'serviceNameLabel')}
          </label>
          <input
            id="sub-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t(lang, 'servicePlaceholder')}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="sub-amount" className="block text-xs font-medium mb-1">
              {t(lang, 'amountLabel')}
            </label>
            <FormattedNumberInput
              id="sub-amount"
              value={amount}
              onChange={setAmount}
              placeholder="65,000"
            />
          </div>
          <div>
            <label htmlFor="sub-currency" className="block text-xs font-medium mb-1">
              {t(lang, 'currencyLabel')}
            </label>
            <CustomSelect
              id="sub-currency"
              value={currency}
              onChange={(val) => setCurrency(val as CurrencyCode)}
              options={[
                { value: 'UZS', label: 'UZS' },
                { value: 'USD', label: 'USD' },
                { value: 'EUR', label: 'EUR' },
              ]}
            />
          </div>
          <div>
            <label htmlFor="sub-frequency" className="block text-xs font-medium mb-1">
              {t(lang, 'billingFrequency')}
            </label>
            <CustomSelect
              id="sub-frequency"
              value={frequency}
              onChange={(val) => setFrequency(val as BillingFrequency)}
              options={[
                { value: 'weekly', label: t(lang, 'freqWeekly') },
                { value: 'monthly', label: t(lang, 'freqMonthly') },
                { value: 'quarterly', label: t(lang, 'freqQuarterly') },
                { value: 'yearly', label: t(lang, 'freqYearly') },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="sub-date" className="block text-xs font-medium mb-1">
              {t(lang, 'nextPaymentLabel')}
            </label>
            <CustomDatePicker
              id="sub-date"
              value={nextPaymentDate}
              onChange={setNextPaymentDate}
            />
          </div>
          <div>
            <label htmlFor="sub-cat" className="block text-xs font-medium mb-1">
              {t(lang, 'categoryLabel')}
            </label>
            <CustomSelect
              id="sub-cat"
              value={categoryId}
              onChange={(val) => setCategoryId(val ? Number(val) : '')}
              options={expenseCats.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>
          <div>
            <label htmlFor="sub-wallet" className="block text-xs font-medium mb-1">
              {t(lang, 'walletLabel')}
            </label>
            <CustomSelect
              id="sub-wallet"
              value={walletId}
              disabled={!hasWallets}
              onChange={(val) => setWalletId(val ? Number(val) : '')}
              placeholder={t(lang, 'createAWallet')}
              options={
                hasWallets
                  ? state.wallets.map((w) => ({ value: w.id, label: w.name }))
                  : [{ value: '', label: t(lang, 'createAWallet') }]
              }
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#C98275] dark:text-[#D69689] bg-[#C98275]/10 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium text-[#747E75] disabled:opacity-60"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            disabled={saving || !hasWallets}
            className="px-5 py-2 rounded-xl bg-[#718A75] dark:bg-[#91AA91] text-xs font-semibold text-white dark:text-[#171B18] disabled:opacity-60"
          >
            {saving ? t(lang, 'saving') : t(lang, 'saveSubscription')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}> = ({ open, title, message, confirmLabel, cancelLabel, danger = false, onConfirm, onCancel }) => {
  const { state } = useFinanceData();
  const lang = state.profile.language;
  const [confirming, setConfirming] = useState(false);

  if (!open) return null;

  const handleConfirm = async () => {
    if (confirming) return;
    setConfirming(true);
    try {
      await onConfirm();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <ModalShell title={title} closeLabel={t(lang, 'closeModal')} onClose={onCancel}>
      <p className="text-sm text-[#747E75] dark:text-[#ABB4AA] leading-relaxed mb-5">{message}</p>
      <div className="flex justify-end gap-2.5">
        <button
          type="button"
          disabled={confirming}
          onClick={onCancel}
          className="px-4 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] text-xs font-medium text-[#747E75] disabled:opacity-60"
        >
          {cancelLabel ?? t(lang, 'cancel')}
        </button>
        <button
          type="button"
          disabled={confirming}
          onClick={handleConfirm}
          className={`px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-60 ${
            danger ? 'bg-[#C98275] hover:bg-[#b57164]' : 'bg-[#718A75] hover:bg-[#5D765F]'
          }`}
        >
          {confirming ? t(lang, 'pleaseWait') : (confirmLabel ?? t(lang, 'confirmBtn'))}
        </button>
      </div>
    </ModalShell>
  );
};
