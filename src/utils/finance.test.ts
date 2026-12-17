import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceSubscriptionDate,
  calculateBudgetStatuses,
  calculateBudgetSummary,
  calculateCashFlowSummary,
  calculateCategoryBreakdown,
  calculateMonthSummary,
  calculateMonthlyRecurringDetailed,
  calculateMonthlyRecurringTotal,
  calculateMonthlySeries,
  calculateTotalBalance,
  calculateTotalBalanceDetailed,
  calculateWalletBalance,
  calculateWalletBalanceDetailed,
  convertCurrencyAmount,
  deriveFinancialInsights,
  escapeCsvTextField,
  formatMoney,
  formatMonthLabel,
  generateTransactionsCsv,
  getLocalDateString,
  getLocalMonthKey,
  isDateInAnalyticsRange,
} from './finance';
import { TRANSLATIONS, t } from './i18n';
import {
  createCleanEmptyFinanceState,
  createDemoFinanceState,
  DEFAULT_SYSTEM_CATEGORIES,
  getCurrentMonthKey,
} from '../data/demoData';
import type {
  Budget,
  Category,
  ExchangeRate,
  SavingsContribution,
  Subscription,
  Transaction,
  Wallet,
} from '../types/finance';

test('formatMoney formats UZS with spaces and never uses USD symbol', () => {
  assert.equal(formatMoney(8200000, 'UZS'), '8 200 000 UZS');
  assert.equal(formatMoney(8200000, 'UZS', true), '+8 200 000 UZS');
  assert.equal(formatMoney(-450000, 'UZS'), '-450 000 UZS');
  assert.equal(formatMoney(1200, 'USD'), '$1 200');
  assert.equal(formatMoney(99.5, 'EUR'), '€99.50');
});

test('wallet balance and total balance account for income, expenses, transfers, and savings contributions', () => {
  const wallets: Wallet[] = [
    { id: 1, name: 'Main Card', type: 'bank_card', currency: 'UZS', initialBalance: 10000000, color: '#718B70', icon: 'CreditCard' },
    { id: 2, name: 'Cash', type: 'cash', currency: 'UZS', initialBalance: 2000000, color: '#85A5A0', icon: 'Banknote' },
  ];
  const transactions: Transaction[] = [
    { id: 1, type: 'income', amount: 8000000, currency: 'UZS', categoryId: 1, walletId: 1, toWalletId: null, date: '2026-12-01', description: 'Salary' },
    { id: 2, type: 'expense', amount: 1500000, currency: 'UZS', categoryId: 2, walletId: 1, toWalletId: null, date: '2026-12-02', description: 'Rent' },
    { id: 3, type: 'transfer', amount: 500000, currency: 'UZS', categoryId: null, walletId: 1, toWalletId: 2, date: '2026-12-03', description: 'ATM withdrawal' },
  ];
  const contributions: SavingsContribution[] = [
    { id: 1, goalId: 1, walletId: 1, amount: 1000000, type: 'deposit', date: '2026-12-04' },
    { id: 2, goalId: 1, walletId: 2, amount: 200000, type: 'withdraw', date: '2026-12-05' },
  ];

  // Main Card: 10M + 8M - 1.5M - 0.5M - 1M = 15M
  assert.equal(calculateWalletBalance(wallets[0], transactions, contributions), 15000000);
  // Cash: 2M + 0.5M + 0.2M = 2.7M
  assert.equal(calculateWalletBalance(wallets[1], transactions, contributions), 2700000);
  // Total across wallets: 17.7M
  assert.equal(calculateTotalBalance(wallets, transactions, contributions), 17700000);
});

test('multi-currency conversion uses explicit historical/inverse/snapshot rates and never mixes currencies 1:1', () => {
  const rates: ExchangeRate[] = [
    { id: 1, fromCurrency: 'USD', toCurrency: 'UZS', rate: 12800, effectiveDate: '2026-12-01' },
    { id: 2, fromCurrency: 'USD', toCurrency: 'UZS', rate: 12900, effectiveDate: '2026-12-10' },
  ];

  // Direct historical match chooses 12800 on 2026-12-05 and 12900 on 2026-12-12
  const dec5 = convertCurrencyAmount(100, 'USD', 'UZS', '2026-12-05', rates);
  assert.equal(dec5?.amount, 1280000);
  const dec12 = convertCurrencyAmount(100, 'USD', 'UZS', '2026-12-12', rates);
  assert.equal(dec12?.amount, 1290000);

  // Inverse match converts UZS -> USD
  const inv = convertCurrencyAmount(1290000, 'UZS', 'USD', '2026-12-12', rates);
  assert.equal(inv?.amount, 100);

  // Transaction snapshot wins over lookup when baseCurrency matches
  const snap = convertCurrencyAmount(50, 'USD', 'UZS', '2026-12-12', [], {
    appliedRate: 12750,
    baseCurrency: 'UZS',
    rateEffectiveDate: '2026-12-12',
  });
  assert.equal(snap?.amount, 637500);

  // Missing FX rate pair returns null instead of 1:1 fallback
  assert.equal(convertCurrencyAmount(100, 'EUR', 'UZS', '2026-12-12', rates), null);

  // Mixed USD + EUR + UZS wallet & cashflow totals never add 1:1
  const mixedWallets: Wallet[] = [
    { id: 1, name: 'UZS Card', type: 'bank_card', currency: 'UZS', initialBalance: 1000000, color: '#718B70', icon: 'CreditCard' },
    { id: 2, name: 'USD Card', type: 'bank_card', currency: 'USD', initialBalance: 100, color: '#85A5A0', icon: 'CreditCard' },
    { id: 3, name: 'EUR Cash', type: 'cash', currency: 'EUR', initialBalance: 50, color: '#D6AD65', icon: 'Banknote' },
  ];
  const detailedBal = calculateTotalBalanceDetailed(mixedWallets, [], [], 'UZS', rates, '2026-12-15');
  assert.equal(detailedBal.total, 1000000 + 100 * 12900);
  assert.equal(detailedBal.hasUnconverted, true);
  assert.equal(detailedBal.unconvertedByCurrency.EUR, 50);

  // Same wallet with foreign tx without rate tracks unconverted bucket rather than 1:1 math
  const walletDetail = calculateWalletBalanceDetailed(
    mixedWallets[0],
    [{ id: 9, type: 'expense', amount: 25, currency: 'EUR', categoryId: 1, walletId: 1, toWalletId: null, date: '2026-12-12', description: 'Flight' }],
    [],
    rates,
  );
  assert.equal(walletDetail.balance, 1000000);
  assert.equal(walletDetail.hasUnconverted, true);
  assert.equal(walletDetail.unconvertedByCurrency.EUR, -25);
});

test('transfers do not inflate income or expenses and savings rate handles zero income', () => {
  const transactions: Transaction[] = [
    { id: 1, type: 'income', amount: 8200000, currency: 'UZS', categoryId: 1, walletId: 1, toWalletId: null, date: '2026-12-01', description: 'Salary' },
    { id: 2, type: 'expense', amount: 5400000, currency: 'UZS', categoryId: 2, walletId: 1, toWalletId: null, date: '2026-12-02', description: 'Living' },
    { id: 3, type: 'transfer', amount: 3000000, currency: 'UZS', categoryId: null, walletId: 1, toWalletId: 2, date: '2026-12-03', description: 'Transfer' },
    { id: 4, type: 'expense', amount: 20, currency: 'EUR', categoryId: 2, walletId: 1, toWalletId: null, date: '2026-12-04', description: 'Foreign expense' },
  ];
  const summary = calculateCashFlowSummary(transactions, 'UZS', []);
  assert.equal(summary.totalIncome, 8200000);
  assert.equal(summary.totalExpenses, 5400000);
  assert.equal(summary.netSavings, 2800000);
  assert.equal(summary.savingsRate, 34.1);
  assert.equal(summary.hasUnconverted, true);
  assert.equal(summary.unconvertedExpenses.EUR, 20);

  const emptySummary = calculateCashFlowSummary([]);
  assert.equal(emptySummary.savingsRate, 0);
});

test('budget utilization and shared summary track budgeted vs unbudgeted expenses identically', () => {
  const categories: Category[] = [
    { id: 1, name: 'Groceries', type: 'expense', icon: 'ShoppingBag', color: '#718B70' },
    { id: 2, name: 'Dining', type: 'expense', icon: 'Utensils', color: '#D48A77' },
    { id: 3, name: 'Transport', type: 'expense', icon: 'Car', color: '#85A5A0' },
    { id: 4, name: 'Unbudgeted Misc', type: 'expense', icon: 'Tag', color: '#D6AD65' },
  ];
  const budgets: Budget[] = [
    { id: 1, categoryId: 1, limitAmount: 1000000, month: '2026-12' },
    { id: 2, categoryId: 2, limitAmount: 500000, month: '2026-12' },
    { id: 3, categoryId: 3, limitAmount: 400000, month: '2026-12' },
  ];
  const transactions: Transaction[] = [
    { id: 1, type: 'expense', amount: 450000, currency: 'UZS', categoryId: 1, walletId: 1, toWalletId: null, date: '2026-12-05', description: 'Market' },
    { id: 2, type: 'expense', amount: 425000, currency: 'UZS', categoryId: 2, walletId: 1, toWalletId: null, date: '2026-12-06', description: 'Cafe' },
    { id: 3, type: 'expense', amount: 480000, currency: 'UZS', categoryId: 3, walletId: 1, toWalletId: null, date: '2026-12-07', description: 'Taxi' },
    { id: 4, type: 'expense', amount: 250000, currency: 'UZS', categoryId: 4, walletId: 1, toWalletId: null, date: '2026-12-08', description: 'Gift' },
  ];

  const statuses = calculateBudgetStatuses(budgets, categories, transactions, '2026-12');
  const groceries = statuses.find((s) => s.category.name === 'Groceries')!;
  const dining = statuses.find((s) => s.category.name === 'Dining')!;
  const transport = statuses.find((s) => s.category.name === 'Transport')!;

  assert.equal(groceries.status, 'normal');
  assert.equal(groceries.remaining, 550000);
  assert.equal(dining.status, 'warning');
  assert.equal(dining.utilizationPct, 85);
  assert.equal(transport.status, 'exceeded');
  assert.equal(transport.remaining, -80000);

  const summary = calculateBudgetSummary(statuses, transactions, '2026-12');
  assert.equal(summary.totalBudget, 1900000);
  assert.equal(summary.budgetedSpent, 1355000);
  assert.equal(summary.unbudgetedSpent, 250000);
  assert.equal(summary.totalExpenses, 1605000);
  assert.equal(summary.totalRemaining, 545000);
  assert.equal(summary.utilizationPct, 71.3);
});

test('timezone-aware date helpers handle UTC vs Asia/Tashkent midnight boundaries and analytics ranges', () => {
  // 21:30 UTC on Dec 16 is 02:30 AM Dec 17 in Asia/Tashkent (+05:00)
  const instant = new Date('2026-12-16T21:30:00Z');
  assert.equal(getLocalDateString('UTC', instant), '2026-12-16');
  assert.equal(getLocalDateString('Asia/Tashkent', instant), '2026-12-17');
  assert.equal(getLocalMonthKey('Asia/Tashkent', new Date('2026-11-30T20:00:00Z')), '2026-12');

  // 3m range excludes future dates and enforces both lower (90d) and upper (todayStr) bounds
  assert.equal(isDateInAnalyticsRange('2026-12-10', '3m', { timezone: 'UTC', now: instant }), true);
  assert.equal(isDateInAnalyticsRange('2026-12-20', '3m', { timezone: 'UTC', now: instant }), false);
  assert.equal(isDateInAnalyticsRange('2026-08-01', '3m', { timezone: 'UTC', now: instant }), false);
  // Custom range permits explicit upper/lower bounds
  assert.equal(
    isDateInAnalyticsRange('2026-12-20', 'custom', {
      timezone: 'UTC',
      now: instant,
      customFrom: '2026-12-01',
      customTo: '2026-12-31',
    }),
    true,
  );
});

test('subscriptions calculate monthly equivalent across currencies and advance billing dates', () => {
  const rates: ExchangeRate[] = [
    { id: 1, fromCurrency: 'USD', toCurrency: 'UZS', rate: 12800, effectiveDate: '2026-12-01' },
  ];
  const subs: Subscription[] = [
    { id: 1, name: 'Netflix', amount: 150000, currency: 'UZS', frequency: 'monthly', nextPaymentDate: '2026-12-20', categoryId: 1, walletId: 1, isActive: true },
    { id: 2, name: 'Domain', amount: 1200000, currency: 'UZS', frequency: 'yearly', nextPaymentDate: '2026-12-25', categoryId: 1, walletId: 1, isActive: true },
    { id: 3, name: 'Paused', amount: 90000, currency: 'UZS', frequency: 'monthly', nextPaymentDate: '2026-12-28', categoryId: 1, walletId: 1, isActive: false },
    { id: 4, name: 'Cloud', amount: 10, currency: 'USD', frequency: 'monthly', nextPaymentDate: '2026-12-28', categoryId: 1, walletId: 1, isActive: true },
  ];
  assert.equal(calculateMonthlyRecurringTotal(subs.slice(0, 3)), 250000);
  const detailed = calculateMonthlyRecurringDetailed(subs, 'UZS', rates, '2026-12-16');
  assert.equal(detailed.total, 250000 + 128000);
  assert.equal(advanceSubscriptionDate('2026-12-20', 'monthly'), '2027-01-20');
  assert.equal(advanceSubscriptionDate('2026-12-20', 'weekly'), '2026-12-27');
});

test('CSV export neutralizes formula injection including leading whitespace/control chars while preserving numbers', () => {
  assert.equal(escapeCsvTextField('=SUM(A1:A5)'), `"'=SUM(A1:A5)"`);
  assert.equal(escapeCsvTextField('  =cmd()'), `"'  =cmd()"`);
  assert.equal(escapeCsvTextField('\t+12345'), `"'\t+12345"`);
  assert.equal(escapeCsvTextField('\r-99'), `"'\r-99"`);
  assert.equal(escapeCsvTextField(' @malicious'), `"' @malicious"`);

  const csv = generateTransactionsCsv(
    [
      {
        id: 1,
        type: 'expense',
        amount: 45000,
        currency: 'UZS',
        categoryId: 1,
        walletId: 1,
        toWalletId: null,
        date: '2026-12-16',
        description: '  =HYPERLINK("http://evil.com","click")',
        note: '+note',
      },
    ],
    [{ id: 1, name: 'Dining', type: 'expense', icon: 'Utensils', color: '#D48A77' }],
    [{ id: 1, name: 'Main Card', type: 'bank_card', currency: 'UZS', initialBalance: 0, color: '#718B70', icon: 'CreditCard' }],
  );

  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes(`"'  =HYPERLINK(""http://evil.com"",""click"")"`));
  assert.ok(lines[1].includes(`"'+note"`));
  assert.ok(lines[1].includes(',45000,'));
});

test('localization covers all keys across en, uz, and ru plus localized month formatting', () => {
  const enKeys = Object.keys(TRANSLATIONS.en);
  for (const key of enKeys) {
    assert.ok(TRANSLATIONS.uz[key], `Missing uz translation for "${key}"`);
    assert.ok(TRANSLATIONS.ru[key], `Missing ru translation for "${key}"`);
  }
  assert.equal(t('uz', 'acrossWallets', { count: 3 }), '3 ta faol hamyonda');
  assert.equal(t('ru', 'acrossWallets', { count: 3 }), 'На 3 активных кошельках');
  assert.equal(formatMonthLabel('2026-12', 'uz'), 'Dekabr 2026');
  assert.notEqual(formatMonthLabel('2026-12', 'en'), formatMonthLabel('2026-12', 'ru'));
});

test('financial insights derive real patterns from transactions', () => {
  const categories: Category[] = [
    { id: 1, name: 'Rent', type: 'expense', icon: 'Home', color: '#718B70' },
    { id: 2, name: 'Salary', type: 'income', icon: 'Briefcase', color: '#6E9E82' },
  ];
  const transactions: Transaction[] = [
    { id: 1, type: 'income', amount: 8200000, currency: 'UZS', categoryId: 2, walletId: 1, toWalletId: null, date: '2026-12-01', description: 'Salary' },
    { id: 2, type: 'expense', amount: 2400000, currency: 'UZS', categoryId: 1, walletId: 1, toWalletId: null, date: '2026-12-02', description: 'Apartment Rent' },
  ];
  const insights = deriveFinancialInsights(transactions, categories, '2026-12', 'UZS');
  assert.ok(insights.some((i) => i.id === 'largest-category' && i.detail.includes('Rent')));
  assert.ok(insights.some((i) => i.id === 'savings-rate' && i.detail.includes('70.7%')));
});

test('demo data produces exact target balance, income, expenses, and savings totals', () => {
  const fixedNow = new Date(2026, 11, 16);
  const demo = createDemoFinanceState(fixedNow);
  const monthKey = getCurrentMonthKey(fixedNow, 'Asia/Tashkent');
  const totalBalance = calculateTotalBalance(demo.wallets, demo.transactions, demo.savingsContributions);
  const monthSummary = calculateMonthSummary(demo.transactions, monthKey);

  assert.equal(demo.profile.name, "Ro'zmamatov Shaxriyor");
  assert.equal(totalBalance, 24500000);
  assert.equal(monthSummary.totalIncome, 8200000);
  assert.equal(monthSummary.totalExpenses, 5400000);
  assert.equal(monthSummary.netSavings, 2800000);
});

test('createCleanEmptyFinanceState produces zero financial records with default system categories only', () => {
  const clean = createCleanEmptyFinanceState();
  assert.equal(clean.wallets.length, 0);
  assert.equal(clean.transactions.length, 0);
  assert.equal(clean.budgets.length, 0);
  assert.equal(clean.savingsGoals.length, 0);
  assert.equal(clean.savingsContributions.length, 0);
  assert.equal(clean.subscriptions.length, 0);
  assert.equal(clean.exchangeRates.length, 0);
  assert.equal(clean.categories.length, DEFAULT_SYSTEM_CATEGORIES.length);
  assert.equal(clean.profile.name, "Ro'zmamatov Shaxriyor");

  const monthKey = getCurrentMonthKey(new Date(2026, 11, 16), 'Asia/Tashkent');
  const balance = calculateTotalBalanceDetailed(
    clean.wallets,
    clean.transactions,
    clean.savingsContributions,
    clean.profile.currency,
    clean.exchangeRates,
    '2026-12-16',
  );
  const summary = calculateMonthSummary(clean.transactions, monthKey, clean.profile.currency);
  const recurring = calculateMonthlyRecurringDetailed(clean.subscriptions, clean.profile.currency);

  assert.equal(balance.total, 0);
  assert.equal(summary.totalIncome, 0);
  assert.equal(summary.totalExpenses, 0);
  assert.equal(summary.netSavings, 0);
  assert.equal(recurring.total, 0);
});

test('financial calculation benchmark scales smoothly for 100, 1000, and 10000 transactions', () => {
  const categories: Category[] = DEFAULT_SYSTEM_CATEGORIES.map((c, idx) => ({
    id: idx + 1,
    name: c.name,
    type: c.type,
    icon: c.icon,
    color: c.color,
    isDefault: true,
  }));
  const expenseCats = categories.filter((c) => c.type === 'expense');
  const incomeCats = categories.filter((c) => c.type === 'income');

  const wallets: Wallet[] = [
    { id: 1, name: 'Main Card', type: 'bank_card', currency: 'UZS', initialBalance: 5000000, color: '#718A75', icon: 'CreditCard' },
    { id: 2, name: 'Cash', type: 'cash', currency: 'UZS', initialBalance: 1500000, color: '#789D91', icon: 'Banknote' },
  ];

  const budgets: Budget[] = expenseCats.slice(0, 6).map((c, idx) => ({
    id: idx + 1,
    categoryId: c.id,
    limitAmount: 2000000,
    month: '2026-12',
  }));

  const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];

  const buildSyntheticTransactions = (count: number): Transaction[] => {
    const txs: Transaction[] = new Array(count);
    for (let i = 0; i < count; i++) {
      const m = months[i % months.length];
      const day = String((i % 28) + 1).padStart(2, '0');
      const isIncome = i % 3 === 0;
      const cat = isIncome
        ? incomeCats[i % incomeCats.length]
        : expenseCats[i % expenseCats.length];
      txs[i] = {
        id: i + 1,
        type: isIncome ? 'income' : 'expense',
        amount: ((i % 20) + 1) * (isIncome ? 35000 : 12000),
        currency: 'UZS',
        categoryId: cat.id,
        walletId: (i % 2) + 1,
        toWalletId: null,
        date: `${m}-${day}`,
        description: `Synthetic entry ${i + 1}`,
      };
    }
    return txs;
  };

  for (const size of [100, 1000, 10000]) {
    const txs = buildSyntheticTransactions(size);
    const t0 = performance.now();
    const bal = calculateTotalBalanceDetailed(wallets, txs, [], 'UZS', [], '2026-12-16');
    const summary = calculateMonthSummary(txs, '2026-12', 'UZS', []);
    const statuses = calculateBudgetStatuses(budgets, categories, txs, '2026-12', 'UZS', []);
    const breakdown = calculateCategoryBreakdown(txs, categories, 'expense', 'UZS', []);
    const series = calculateMonthlySeries(txs, months, 'en', 'UZS', []);
    const csv = generateTransactionsCsv(txs, categories, wallets);
    const elapsedMs = performance.now() - t0;

    console.info(
      `[BENCHMARK] n=${size} elapsed=${elapsedMs.toFixed(2)}ms bal=${bal.total} net=${summary.netSavings} budgets=${statuses.length} cats=${breakdown.length} series=${series.length} csvBytes=${csv.length}`,
    );

    assert.ok(Number.isFinite(bal.total) && bal.total > 0);
    assert.ok(breakdown.length > 0);
    assert.equal(series.length, 6);
    assert.ok(elapsedMs < 500, `Expected <=500ms at n=${size}, got ${elapsedMs.toFixed(2)}ms`);
  }
});
