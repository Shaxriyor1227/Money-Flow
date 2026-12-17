import type {
  Budget,
  Category,
  CurrencyCode,
  DateFormatOption,
  ExchangeRate,
  LanguageCode,
  SavingsContribution,
  SavingsGoal,
  Subscription,
  Transaction,
  Wallet,
} from '../types/finance';

export const DEFAULT_TIMEZONE = 'Asia/Tashkent';

const INTL_LOCALE_MAP: Record<LanguageCode, string> = {
  en: 'en-US',
  uz: 'uz-UZ',
  ru: 'ru-RU',
};

export function getIntlLocale(lang: LanguageCode = 'en'): string {
  return INTL_LOCALE_MAP[lang] ?? 'en-US';
}

/**
 * Formats monetary amounts cleanly without assuming USD symbols for UZS.
 * Preserves up to 2 decimals for converted USD/EUR amounts while keeping integer UZS space-grouped.
 */
export function formatMoney(
  amount: number,
  currency: CurrencyCode = 'UZS',
  showSign = false,
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const rounded =
    currency === 'UZS' ? Math.round(safe) : Math.round(safe * 100) / 100;
  const abs = Math.abs(rounded);
  const [intPart, decPart] = (
    currency === 'UZS' ? String(abs) : abs.toFixed(2).replace(/\.00$/, '')
  ).split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const formattedNumber = decPart ? `${formattedInt}.${decPart}` : formattedInt;
  const prefix = rounded < 0 ? '-' : showSign && rounded > 0 ? '+' : '';

  if (currency === 'USD') {
    return `${prefix}$${formattedNumber}`;
  }
  if (currency === 'EUR') {
    return `${prefix}€${formattedNumber}`;
  }
  return `${prefix}${formattedNumber} UZS`;
}

export function formatShortMoney(
  amount: number,
  currency: CurrencyCode = 'UZS',
  lang: LanguageCode = 'en',
): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const millionSuffix = lang === 'ru' ? 'М' : 'M';
  const thousandSuffix = lang === 'ru' ? 'к' : 'k';
  if (currency === 'UZS') {
    if (abs >= 1_000_000) {
      const m = (abs / 1_000_000).toFixed(1).replace(/\.0$/, '');
      return `${sign}${m}${millionSuffix}`;
    }
    if (abs >= 1_000) {
      return `${sign}${Math.round(abs / 1_000)}${thousandSuffix}`;
    }
    return `${sign}${Math.round(abs)}`;
  }
  return formatMoney(amount, currency);
}

/**
 * Returns the calendar date (YYYY-MM-DD) in the user's configured IANA timezone.
 */
export function getLocalDateString(
  timezone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): string {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || DEFAULT_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: DEFAULT_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  }

  const parts = formatter.formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getLocalMonthKey(
  timezone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): string {
  return getLocalDateString(timezone, now).slice(0, 7);
}

/**
 * Pure calendar date shift without local-browser timezone drift.
 */
export function shiftCalendarDays(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatDateDisplay(
  dateStr: string,
  format: DateFormatOption = 'DD.MM.YYYY',
): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-');
  if (format === 'YYYY-MM-DD') return dateStr;
  if (format === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  return `${d}.${m}.${y}`;
}

const UZ_MONTHS_LONG = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'May',
  'Iyun',
  'Iyul',
  'Avgust',
  'Sentabr',
  'Oktabr',
  'Noyabr',
  'Dekabr',
];

const UZ_MONTHS_SHORT = [
  'Yan',
  'Fev',
  'Mar',
  'Apr',
  'May',
  'Iyun',
  'Iyul',
  'Avg',
  'Sen',
  'Okt',
  'Noy',
  'Dek',
];

export function formatMonthLabel(monthKey: string, lang: LanguageCode = 'en'): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  if (lang === 'uz') {
    return `${UZ_MONTHS_LONG[m - 1]} ${y}`;
  }
  const dt = new Date(Date.UTC(y, m - 1, 15));
  const label = new Intl.DateTimeFormat(getIntlLocale(lang), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatShortMonthLabel(monthKey: string, lang: LanguageCode = 'en'): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  if (lang === 'uz') {
    return UZ_MONTHS_SHORT[m - 1];
  }
  const dt = new Date(Date.UTC(y, m - 1, 15));
  const label = new Intl.DateTimeFormat(getIntlLocale(lang), {
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getPreviousMonthKey(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (month === 1) {
    return `${year - 1}-12`;
  }
  return `${year}-${String(month - 1).padStart(2, '0')}`;
}

export type AnalyticsRangePreset =
  | '7d'
  | '30d'
  | 'this_month'
  | 'last_month'
  | '3m'
  | 'year'
  | 'custom';

export function isDateInAnalyticsRange(
  dateStr: string,
  range: AnalyticsRangePreset,
  options: {
    timezone?: string;
    now?: Date;
    customFrom?: string;
    customTo?: string;
  } = {},
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const timezone = options.timezone ?? DEFAULT_TIMEZONE;
  const todayStr = getLocalDateString(timezone, options.now);
  const currentMonthKey = todayStr.slice(0, 7);

  if (range === 'custom') {
    if (options.customFrom && dateStr < options.customFrom) return false;
    if (options.customTo && dateStr > options.customTo) return false;
    return true;
  }

  // All preset ranges exclude future-dated transactions relative to user's local today
  if (dateStr > todayStr) return false;

  if (range === '7d') {
    return dateStr >= shiftCalendarDays(todayStr, -7);
  }
  if (range === '30d') {
    return dateStr >= shiftCalendarDays(todayStr, -30);
  }
  if (range === '3m') {
    return dateStr >= shiftCalendarDays(todayStr, -90);
  }
  if (range === 'this_month') {
    return dateStr.startsWith(currentMonthKey);
  }
  if (range === 'last_month') {
    return dateStr.startsWith(getPreviousMonthKey(currentMonthKey));
  }
  if (range === 'year') {
    return dateStr.startsWith(todayStr.slice(0, 4));
  }
  return true;
}

export interface ExchangeConversionResult {
  amount: number;
  rate: number;
  effectiveDate: string;
}

/**
 * Resolves a currency conversion strictly from user-configured historical exchange rates
 * (or snapshot stored on the transaction). Never invents rates or falls back to 1:1.
 */
export function convertCurrencyAmount(
  amount: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  effectiveOnDate: string,
  exchangeRates: ExchangeRate[] = [],
  snapshot?: { appliedRate?: number | null; baseCurrency?: CurrencyCode | null; rateEffectiveDate?: string | null },
): ExchangeConversionResult | null {
  if (fromCurrency === toCurrency) {
    return { amount, rate: 1, effectiveDate: effectiveOnDate };
  }

  if (
    snapshot?.appliedRate &&
    snapshot.appliedRate > 0 &&
    snapshot.baseCurrency === toCurrency
  ) {
    const raw = amount * snapshot.appliedRate;
    return {
      amount: toCurrency === 'UZS' ? Math.round(raw) : Math.round(raw * 100) / 100,
      rate: snapshot.appliedRate,
      effectiveDate: snapshot.rateEffectiveDate ?? effectiveOnDate,
    };
  }

  if (exchangeRates.length === 0) {
    return null;
  }

  const directMatches = exchangeRates
    .filter(
      (r) =>
        r.fromCurrency === fromCurrency &&
        r.toCurrency === toCurrency &&
        r.rate > 0 &&
        r.effectiveDate <= effectiveOnDate,
    )
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate) || b.id - a.id);

  if (directMatches.length > 0) {
    const match = directMatches[0];
    const raw = amount * match.rate;
    return {
      amount: toCurrency === 'UZS' ? Math.round(raw) : Math.round(raw * 100) / 100,
      rate: match.rate,
      effectiveDate: match.effectiveDate,
    };
  }

  const inverseMatches = exchangeRates
    .filter(
      (r) =>
        r.fromCurrency === toCurrency &&
        r.toCurrency === fromCurrency &&
        r.rate > 0 &&
        r.effectiveDate <= effectiveOnDate,
    )
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate) || b.id - a.id);

  if (inverseMatches.length > 0) {
    const match = inverseMatches[0];
    const rate = 1 / match.rate;
    const raw = amount * rate;
    return {
      amount: toCurrency === 'UZS' ? Math.round(raw) : Math.round(raw * 100) / 100,
      rate,
      effectiveDate: match.effectiveDate,
    };
  }

  return null;
}

function addCurrencyBucket(
  buckets: Partial<Record<CurrencyCode, number>>,
  currency: CurrencyCode,
  delta: number,
) {
  const next = (buckets[currency] ?? 0) + delta;
  if (Math.abs(next) < 1e-9) {
    delete buckets[currency];
  } else {
    buckets[currency] = currency === 'UZS' ? Math.round(next) : Math.round(next * 100) / 100;
  }
}

export function formatCurrencyBuckets(
  buckets: Partial<Record<CurrencyCode, number>>,
): string {
  const entries = (Object.entries(buckets) as Array<[CurrencyCode, number]>).filter(
    ([, val]) => Math.abs(val) > 0,
  );
  return entries.map(([curr, val]) => formatMoney(val, curr, val > 0)).join(', ');
}

export interface WalletBalanceDetailed {
  balance: number;
  currency: CurrencyCode;
  unconvertedByCurrency: Partial<Record<CurrencyCode, number>>;
  hasUnconverted: boolean;
}

export function calculateWalletBalanceDetailed(
  wallet: Wallet,
  transactions: Transaction[],
  contributions: SavingsContribution[] = [],
  exchangeRates: ExchangeRate[] = [],
): WalletBalanceDetailed {
  let balance = wallet.initialBalance;
  const unconvertedByCurrency: Partial<Record<CurrencyCode, number>> = {};

  const applyDelta = (
    rawAmount: number,
    sign: 1 | -1,
    curr: CurrencyCode,
    date: string,
    snapshot?: { appliedRate?: number | null; baseCurrency?: CurrencyCode | null; rateEffectiveDate?: string | null },
  ) => {
    const conv = convertCurrencyAmount(
      rawAmount,
      curr,
      wallet.currency,
      date,
      exchangeRates,
      snapshot,
    );
    if (conv) {
      balance += sign * conv.amount;
    } else {
      addCurrencyBucket(unconvertedByCurrency, curr, sign * rawAmount);
    }
  };

  for (const tx of transactions) {
    if (tx.type === 'income' && tx.walletId === wallet.id) {
      applyDelta(tx.amount, 1, tx.currency, tx.date, tx);
    } else if (tx.type === 'expense' && tx.walletId === wallet.id) {
      applyDelta(tx.amount, -1, tx.currency, tx.date, tx);
    } else if (tx.type === 'transfer') {
      if (tx.walletId === wallet.id) {
        applyDelta(tx.amount, -1, tx.currency, tx.date, tx);
      }
      if (tx.toWalletId === wallet.id) {
        applyDelta(tx.amount, 1, tx.currency, tx.date, tx);
      }
    }
  }

  for (const c of contributions) {
    if (c.walletId === wallet.id) {
      // Contributions use the wallet's currency (or match directly)
      if (c.type === 'deposit') {
        balance -= c.amount;
      } else if (c.type === 'withdraw') {
        balance += c.amount;
      }
    }
  }

  return {
    balance: wallet.currency === 'UZS' ? Math.round(balance) : Math.round(balance * 100) / 100,
    currency: wallet.currency,
    unconvertedByCurrency,
    hasUnconverted: Object.keys(unconvertedByCurrency).length > 0,
  };
}

/**
 * Wallet Balance = Initial Balance + Income - Expenses + Incoming Transfers - Outgoing Transfers - Net Savings Deposits.
 */
export function calculateWalletBalance(
  wallet: Wallet,
  transactions: Transaction[],
  contributions: SavingsContribution[] = [],
  exchangeRates: ExchangeRate[] = [],
): number {
  return calculateWalletBalanceDetailed(wallet, transactions, contributions, exchangeRates).balance;
}

export interface TotalBalanceDetailed {
  total: number;
  currency: CurrencyCode;
  totalsByCurrency: Partial<Record<CurrencyCode, number>>;
  unconvertedByCurrency: Partial<Record<CurrencyCode, number>>;
  hasUnconverted: boolean;
}

export function calculateTotalBalanceDetailed(
  wallets: Wallet[],
  transactions: Transaction[],
  contributions: SavingsContribution[] = [],
  baseCurrency: CurrencyCode = 'UZS',
  exchangeRates: ExchangeRate[] = [],
  asOfDate: string = '9999-12-31',
): TotalBalanceDetailed {
  let total = 0;
  const totalsByCurrency: Partial<Record<CurrencyCode, number>> = {};
  const unconvertedByCurrency: Partial<Record<CurrencyCode, number>> = {};

  for (const wallet of wallets) {
    const detail = calculateWalletBalanceDetailed(wallet, transactions, contributions, exchangeRates);
    addCurrencyBucket(totalsByCurrency, wallet.currency, detail.balance);

    for (const [curr, val] of Object.entries(detail.unconvertedByCurrency) as Array<[CurrencyCode, number]>) {
      const conv = convertCurrencyAmount(val, curr, baseCurrency, asOfDate, exchangeRates);
      if (conv) {
        total += conv.amount;
      } else {
        addCurrencyBucket(unconvertedByCurrency, curr, val);
      }
    }

    const walletConv = convertCurrencyAmount(
      detail.balance,
      wallet.currency,
      baseCurrency,
      asOfDate,
      exchangeRates,
    );
    if (walletConv) {
      total += walletConv.amount;
    } else {
      addCurrencyBucket(unconvertedByCurrency, wallet.currency, detail.balance);
    }
  }

  return {
    total: baseCurrency === 'UZS' ? Math.round(total) : Math.round(total * 100) / 100,
    currency: baseCurrency,
    totalsByCurrency,
    unconvertedByCurrency,
    hasUnconverted: Object.keys(unconvertedByCurrency).length > 0,
  };
}

export function calculateTotalBalance(
  wallets: Wallet[],
  transactions: Transaction[],
  contributions: SavingsContribution[] = [],
  baseCurrency: CurrencyCode = 'UZS',
  exchangeRates: ExchangeRate[] = [],
  asOfDate: string = '9999-12-31',
): number {
  return calculateTotalBalanceDetailed(
    wallets,
    transactions,
    contributions,
    baseCurrency,
    exchangeRates,
    asOfDate,
  ).total;
}

export interface CashFlowSummary {
  totalIncome: number;
  totalExpenses: number;
  netSavings: number;
  savingsRate: number;
  currency: CurrencyCode;
  hasUnconverted: boolean;
  unconvertedIncome: Partial<Record<CurrencyCode, number>>;
  unconvertedExpenses: Partial<Record<CurrencyCode, number>>;
  unconvertedByCurrency: Partial<Record<CurrencyCode, number>>;
}

/**
 * Computes Income, Expenses, Net Savings, and Savings Rate in baseCurrency.
 * Transfers are strictly excluded. Foreign-currency entries without an exchange rate
 * are NEVER added 1:1; they are reported separately in unconverted buckets.
 */
export function calculateCashFlowSummary(
  transactions: Transaction[],
  baseCurrency: CurrencyCode = 'UZS',
  exchangeRates: ExchangeRate[] = [],
): CashFlowSummary {
  let totalIncome = 0;
  let totalExpenses = 0;
  const unconvertedIncome: Partial<Record<CurrencyCode, number>> = {};
  const unconvertedExpenses: Partial<Record<CurrencyCode, number>> = {};
  const unconvertedByCurrency: Partial<Record<CurrencyCode, number>> = {};

  for (const tx of transactions) {
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    const conv = convertCurrencyAmount(
      tx.amount,
      tx.currency,
      baseCurrency,
      tx.date,
      exchangeRates,
      tx,
    );
    if (tx.type === 'income') {
      if (conv) {
        totalIncome += conv.amount;
      } else {
        addCurrencyBucket(unconvertedIncome, tx.currency, tx.amount);
        addCurrencyBucket(unconvertedByCurrency, tx.currency, tx.amount);
      }
    } else {
      if (conv) {
        totalExpenses += conv.amount;
      } else {
        addCurrencyBucket(unconvertedExpenses, tx.currency, tx.amount);
        addCurrencyBucket(unconvertedByCurrency, tx.currency, -tx.amount);
      }
    }
  }

  const netSavings = totalIncome - totalExpenses;
  const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 1000) / 10 : 0;

  return {
    totalIncome: baseCurrency === 'UZS' ? Math.round(totalIncome) : Math.round(totalIncome * 100) / 100,
    totalExpenses: baseCurrency === 'UZS' ? Math.round(totalExpenses) : Math.round(totalExpenses * 100) / 100,
    netSavings: baseCurrency === 'UZS' ? Math.round(netSavings) : Math.round(netSavings * 100) / 100,
    savingsRate,
    currency: baseCurrency,
    hasUnconverted: Object.keys(unconvertedByCurrency).length > 0 || Object.keys(unconvertedIncome).length > 0 || Object.keys(unconvertedExpenses).length > 0,
    unconvertedIncome,
    unconvertedExpenses,
    unconvertedByCurrency,
  };
}

export function calculateMonthSummary(
  transactions: Transaction[],
  monthKey: string,
  baseCurrency: CurrencyCode = 'UZS',
  exchangeRates: ExchangeRate[] = [],
) {
  const prevMonthKey = getPreviousMonthKey(monthKey);
  let totalIncome = 0;
  let totalExpenses = 0;
  let prevIncome = 0;
  let prevExpenses = 0;
  let transactionCount = 0;
  const unconvertedIncome: Partial<Record<CurrencyCode, number>> = {};
  const unconvertedExpenses: Partial<Record<CurrencyCode, number>> = {};
  const unconvertedByCurrency: Partial<Record<CurrencyCode, number>> = {};

  for (const tx of transactions) {
    const txMonth = getMonthKey(tx.date);
    if (txMonth === monthKey) {
      transactionCount += 1;
      if (tx.type !== 'income' && tx.type !== 'expense') continue;
      const conv = convertCurrencyAmount(
        tx.amount,
        tx.currency,
        baseCurrency,
        tx.date,
        exchangeRates,
        tx,
      );
      if (tx.type === 'income') {
        if (conv) {
          totalIncome += conv.amount;
        } else {
          addCurrencyBucket(unconvertedIncome, tx.currency, tx.amount);
          addCurrencyBucket(unconvertedByCurrency, tx.currency, tx.amount);
        }
      } else if (conv) {
        totalExpenses += conv.amount;
      } else {
        addCurrencyBucket(unconvertedExpenses, tx.currency, tx.amount);
        addCurrencyBucket(unconvertedByCurrency, tx.currency, -tx.amount);
      }
    } else if (txMonth === prevMonthKey) {
      if (tx.type !== 'income' && tx.type !== 'expense') continue;
      const conv = convertCurrencyAmount(
        tx.amount,
        tx.currency,
        baseCurrency,
        tx.date,
        exchangeRates,
        tx,
      );
      if (conv) {
        if (tx.type === 'income') prevIncome += conv.amount;
        else prevExpenses += conv.amount;
      }
    }
  }

  const netSavings = totalIncome - totalExpenses;
  const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 1000) / 10 : 0;
  const roundedIncome =
    baseCurrency === 'UZS' ? Math.round(totalIncome) : Math.round(totalIncome * 100) / 100;
  const roundedExpenses =
    baseCurrency === 'UZS' ? Math.round(totalExpenses) : Math.round(totalExpenses * 100) / 100;
  const roundedNet =
    baseCurrency === 'UZS' ? Math.round(netSavings) : Math.round(netSavings * 100) / 100;
  const roundedPrevIncome =
    baseCurrency === 'UZS' ? Math.round(prevIncome) : Math.round(prevIncome * 100) / 100;
  const roundedPrevExpenses =
    baseCurrency === 'UZS' ? Math.round(prevExpenses) : Math.round(prevExpenses * 100) / 100;

  const incomeDeltaPct =
    roundedPrevIncome > 0
      ? Math.round(((roundedIncome - roundedPrevIncome) / roundedPrevIncome) * 1000) / 10
      : 0;
  const expenseDeltaPct =
    roundedPrevExpenses > 0
      ? Math.round(((roundedExpenses - roundedPrevExpenses) / roundedPrevExpenses) * 1000) / 10
      : 0;

  return {
    totalIncome: roundedIncome,
    totalExpenses: roundedExpenses,
    netSavings: roundedNet,
    savingsRate,
    currency: baseCurrency,
    hasUnconverted:
      Object.keys(unconvertedByCurrency).length > 0 ||
      Object.keys(unconvertedIncome).length > 0 ||
      Object.keys(unconvertedExpenses).length > 0,
    unconvertedIncome,
    unconvertedExpenses,
    unconvertedByCurrency,
    incomeDeltaPct,
    expenseDeltaPct,
    transactionCount,
  };
}

export interface BudgetStatusItem {
  budget: Budget;
  category: Category;
  spent: number;
  remaining: number;
  utilizationPct: number;
  status: 'normal' | 'warning' | 'exceeded';
  hasUnconverted: boolean;
  unconvertedByCurrency: Partial<Record<CurrencyCode, number>>;
}

export function calculateBudgetStatuses(
  budgets: Budget[],
  categories: Category[],
  transactions: Transaction[],
  monthKey: string,
  baseCurrency: CurrencyCode = 'UZS',
  exchangeRates: ExchangeRate[] = [],
): BudgetStatusItem[] {
  const categoryById = new Map<number, Category>();
  for (const cat of categories) categoryById.set(cat.id, cat);

  const expensesByCategory = new Map<number, Transaction[]>();
  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.categoryId === null || getMonthKey(tx.date) !== monthKey) {
      continue;
    }
    const list = expensesByCategory.get(tx.categoryId);
    if (list) list.push(tx);
    else expensesByCategory.set(tx.categoryId, [tx]);
  }

  const results: BudgetStatusItem[] = [];
  for (const budget of budgets) {
    if (budget.month !== monthKey) continue;
    const category = categoryById.get(budget.categoryId);
    if (!category) continue;

    const targetCurrency = budget.currency ?? baseCurrency;
    let spent = 0;
    const unconvertedByCurrency: Partial<Record<CurrencyCode, number>> = {};

    const matchingExpenses = expensesByCategory.get(budget.categoryId);
    if (matchingExpenses) {
      for (const tx of matchingExpenses) {
        const conv = convertCurrencyAmount(
          tx.amount,
          tx.currency,
          targetCurrency,
          tx.date,
          exchangeRates,
          tx,
        );
        if (conv) {
          spent += conv.amount;
        } else {
          addCurrencyBucket(unconvertedByCurrency, tx.currency, tx.amount);
        }
      }
    }

    const limitConv = convertCurrencyAmount(
      budget.limitAmount,
      targetCurrency,
      baseCurrency,
      `${monthKey}-01`,
      exchangeRates,
    );
    const spentConv = convertCurrencyAmount(
      spent,
      targetCurrency,
      baseCurrency,
      `${monthKey}-01`,
      exchangeRates,
    );

    const finalLimit = limitConv ? limitConv.amount : budget.limitAmount;
    const finalSpent = spentConv ? spentConv.amount : spent;
    const remaining = finalLimit - finalSpent;
    const utilizationPct =
      finalLimit > 0 ? Math.round((finalSpent / finalLimit) * 1000) / 10 : 0;

    let status: 'normal' | 'warning' | 'exceeded' = 'normal';
    if (utilizationPct > 100) {
      status = 'exceeded';
    } else if (utilizationPct >= 80) {
      status = 'warning';
    }

    results.push({
      budget: { ...budget, limitAmount: finalLimit },
      category,
      spent: finalSpent,
      remaining,
      utilizationPct,
      status,
      hasUnconverted: Object.keys(unconvertedByCurrency).length > 0,
      unconvertedByCurrency,
    });
  }

  return results.sort((a, b) => b.utilizationPct - a.utilizationPct);
}

export interface BudgetSummary {
  totalBudget: number;
  budgetedSpent: number;
  unbudgetedSpent: number;
  totalExpenses: number;
  totalRemaining: number;
  utilizationPct: number;
  hasUnconverted: boolean;
}

/**
 * Shared budget utilization summary used across both DashboardPage and BudgetsPage
 * so budgeted vs unbudgeted spending and overall utilization always agree.
 */
export function calculateBudgetSummary(
  statuses: BudgetStatusItem[],
  transactions: Transaction[],
  monthKey: string,
  baseCurrency: CurrencyCode = 'UZS',
  exchangeRates: ExchangeRate[] = [],
): BudgetSummary {
  const budgetedCategoryIds = new Set(statuses.map((s) => s.category.id));
  const totalBudget = statuses.reduce((sum, s) => sum + s.budget.limitAmount, 0);
  const budgetedSpent = statuses.reduce((sum, s) => sum + s.spent, 0);

  let unbudgetedSpent = 0;
  let hasUnbudgetedUnconverted = false;

  for (const tx of transactions) {
    if (tx.type !== 'expense' || getMonthKey(tx.date) !== monthKey) continue;
    if (tx.categoryId !== null && budgetedCategoryIds.has(tx.categoryId)) continue;
    const conv = convertCurrencyAmount(
      tx.amount,
      tx.currency,
      baseCurrency,
      tx.date,
      exchangeRates,
      tx,
    );
    if (conv) {
      unbudgetedSpent += conv.amount;
    } else {
      hasUnbudgetedUnconverted = true;
    }
  }

  const totalExpenses = budgetedSpent + unbudgetedSpent;
  const totalRemaining = totalBudget - budgetedSpent;
  const utilizationPct =
    totalBudget > 0 ? Math.round((budgetedSpent / totalBudget) * 1000) / 10 : 0;

  return {
    totalBudget,
    budgetedSpent,
    unbudgetedSpent,
    totalExpenses,
    totalRemaining,
    utilizationPct,
    hasUnconverted:
      hasUnbudgetedUnconverted || statuses.some((s) => s.hasUnconverted),
  };
}

export interface CategoryBreakdownItem {
  categoryId: number | null;
  name: string;
  color: string;
  amount: number;
  percentage: number;
  count: number;
}

export function calculateCategoryBreakdown(
  transactions: Transaction[],
  categories: Category[],
  type: 'expense' | 'income',
  baseCurrency: CurrencyCode = 'UZS',
  exchangeRates: ExchangeRate[] = [],
): CategoryBreakdownItem[] {
  const categoryById = new Map<number, Category>();
  for (const cat of categories) categoryById.set(cat.id, cat);

  const map = new Map<number | null, { amount: number; count: number }>();
  let total = 0;

  for (const tx of transactions) {
    if (tx.type !== type) continue;
    const conv = convertCurrencyAmount(
      tx.amount,
      tx.currency,
      baseCurrency,
      tx.date,
      exchangeRates,
      tx,
    );
    if (!conv) continue; // Do not mix unconverted foreign currency into percentage pie
    total += conv.amount;
    const key = tx.categoryId ?? null;
    const prev = map.get(key);
    if (prev) {
      prev.amount += conv.amount;
      prev.count += 1;
    } else {
      map.set(key, { amount: conv.amount, count: 1 });
    }
  }

  const items: CategoryBreakdownItem[] = [];
  for (const [categoryId, stats] of map.entries()) {
    const cat = categoryId !== null ? categoryById.get(categoryId) : undefined;
    items.push({
      categoryId,
      name: cat?.name ?? 'Uncategorized',
      color: cat?.color ?? '#929A91',
      amount: baseCurrency === 'UZS' ? Math.round(stats.amount) : Math.round(stats.amount * 100) / 100,
      percentage: total > 0 ? Math.round((stats.amount / total) * 1000) / 10 : 0,
      count: stats.count,
    });
  }

  return items.sort((a, b) => b.amount - a.amount);
}

export function calculateMonthlySeries(
  transactions: Transaction[],
  months: string[],
  lang: LanguageCode = 'en',
  baseCurrency: CurrencyCode = 'UZS',
  exchangeRates: ExchangeRate[] = [],
) {
  const txsByMonth = new Map<string, Transaction[]>();
  for (const m of months) txsByMonth.set(m, []);
  for (const tx of transactions) {
    const bucket = txsByMonth.get(getMonthKey(tx.date));
    if (bucket) bucket.push(tx);
  }

  return months.map((month) => {
    const monthTxs = txsByMonth.get(month) ?? [];
    const { totalIncome, totalExpenses, netSavings } = calculateCashFlowSummary(
      monthTxs,
      baseCurrency,
      exchangeRates,
    );
    return {
      month,
      label: formatShortMonthLabel(month, lang),
      income: totalIncome,
      expenses: totalExpenses,
      net: netSavings,
    };
  });
}

export function calculateSavingsSummary(goals: SavingsGoal[]) {
  const totalSaved = goals.reduce((sum, g) => sum + g.currentAmount, 0);
  const totalTarget = goals.reduce((sum, g) => sum + g.targetAmount, 0);
  const overallProgressPct =
    totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 1000) / 10) : 0;
  const completedCount = goals.filter((g) => g.isCompleted || g.currentAmount >= g.targetAmount).length;
  const activeCount = goals.length - completedCount;

  return {
    totalSaved,
    totalTarget,
    overallProgressPct,
    completedCount,
    activeCount,
  };
}

export interface MonthlyRecurringDetailed {
  total: number;
  currency: CurrencyCode;
  hasUnconverted: boolean;
  unconvertedByCurrency: Partial<Record<CurrencyCode, number>>;
}

export function calculateMonthlyRecurringDetailed(
  subscriptions: Subscription[],
  baseCurrency: CurrencyCode = 'UZS',
  exchangeRates: ExchangeRate[] = [],
  asOfDate: string = '9999-12-31',
): MonthlyRecurringDetailed {
  let total = 0;
  const unconvertedByCurrency: Partial<Record<CurrencyCode, number>> = {};

  for (const sub of subscriptions) {
    if (!sub.isActive) continue;
    let monthlyEquivalent = sub.amount;
    if (sub.frequency === 'weekly') monthlyEquivalent = Math.round((sub.amount * 52) / 12);
    else if (sub.frequency === 'quarterly') monthlyEquivalent = Math.round(sub.amount / 3);
    else if (sub.frequency === 'yearly') monthlyEquivalent = Math.round(sub.amount / 12);

    const subCurr = sub.currency ?? baseCurrency;
    const conv = convertCurrencyAmount(
      monthlyEquivalent,
      subCurr,
      baseCurrency,
      asOfDate,
      exchangeRates,
    );
    if (conv) {
      total += conv.amount;
    } else {
      addCurrencyBucket(unconvertedByCurrency, subCurr, monthlyEquivalent);
    }
  }

  return {
    total: baseCurrency === 'UZS' ? Math.round(total) : Math.round(total * 100) / 100,
    currency: baseCurrency,
    hasUnconverted: Object.keys(unconvertedByCurrency).length > 0,
    unconvertedByCurrency,
  };
}

export function calculateMonthlyRecurringTotal(
  subscriptions: Subscription[],
  baseCurrency: CurrencyCode = 'UZS',
  exchangeRates: ExchangeRate[] = [],
  asOfDate: string = '9999-12-31',
): number {
  return calculateMonthlyRecurringDetailed(subscriptions, baseCurrency, exchangeRates, asOfDate).total;
}

export function advanceSubscriptionDate(dateStr: string, frequency: Subscription['frequency']): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (frequency === 'weekly') dt.setUTCDate(dt.getUTCDate() + 7);
  else if (frequency === 'monthly') dt.setUTCMonth(dt.getUTCMonth() + 1);
  else if (frequency === 'quarterly') dt.setUTCMonth(dt.getUTCMonth() + 3);
  else if (frequency === 'yearly') dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export interface FinancialInsight {
  id: string;
  titleKey: string;
  params: Record<string, string | number>;
  title: string;
  detail: string;
  tone: 'positive' | 'neutral' | 'warning';
}

export function deriveFinancialInsights(
  transactions: Transaction[],
  categories: Category[],
  currentMonthKey: string,
  currency: CurrencyCode = 'UZS',
  exchangeRates: ExchangeRate[] = [],
): FinancialInsight[] {
  const currentTxs = transactions.filter((tx) => getMonthKey(tx.date) === currentMonthKey);
  const prevMonthKey = getPreviousMonthKey(currentMonthKey);
  const prevTxs = transactions.filter((tx) => getMonthKey(tx.date) === prevMonthKey);

  const expenses = currentTxs.filter((tx) => tx.type === 'expense');
  const summary = calculateCashFlowSummary(currentTxs, currency, exchangeRates);
  const prevSummary = calculateCashFlowSummary(prevTxs, currency, exchangeRates);
  const breakdown = calculateCategoryBreakdown(currentTxs, categories, 'expense', currency, exchangeRates);
  const prevBreakdown = calculateCategoryBreakdown(prevTxs, categories, 'expense', currency, exchangeRates);

  const insights: FinancialInsight[] = [];

  if (breakdown.length > 0) {
    const top = breakdown[0];
    insights.push({
      id: 'largest-category',
      titleKey: 'insightLargestCategory',
      params: {
        category: top.name,
        pct: top.percentage,
        amount: formatMoney(top.amount, currency),
      },
      title: 'Largest spending category',
      detail: `${top.name} accounts for ${top.percentage}% of spending (${formatMoney(top.amount, currency)}).`,
      tone: 'neutral',
    });
  }

  if (expenses.length > 0) {
    const normalized = expenses
      .map((tx) => {
        const conv = convertCurrencyAmount(tx.amount, tx.currency, currency, tx.date, exchangeRates, tx);
        return {
          tx,
          comparableAmount: conv ? conv.amount : -1,
        };
      })
      .filter((x) => x.comparableAmount >= 0)
      .sort((a, b) => b.comparableAmount - a.comparableAmount);

    if (normalized.length > 0) {
      const biggest = normalized[0].tx;
      insights.push({
        id: 'biggest-expense',
        titleKey: 'insightBiggestExpense',
        params: {
          description: biggest.description,
          amount: formatMoney(biggest.amount, biggest.currency),
          date: biggest.date,
        },
        title: 'Biggest single expense',
        detail: `${biggest.description} at ${formatMoney(biggest.amount, biggest.currency)} on ${biggest.date}.`,
        tone: 'neutral',
      });
    }
  }

  if (prevSummary.totalExpenses > 0) {
    const diff = summary.totalExpenses - prevSummary.totalExpenses;
    const pct = Math.round((Math.abs(diff) / prevSummary.totalExpenses) * 100);
    insights.push({
      id: 'month-change',
      titleKey: diff <= 0 ? 'insightSpendingDown' : 'insightSpendingUp',
      params: {
        pct,
        amount: formatMoney(Math.abs(diff), currency),
        prevMonth: prevMonthKey,
      },
      title: 'Spending vs last month',
      detail:
        diff <= 0
          ? `Spending is down ${pct}% (${formatMoney(Math.abs(diff), currency)} saved) compared to ${prevMonthKey}.`
          : `Spending increased ${pct}% (${formatMoney(diff, currency)} more) compared to ${prevMonthKey}.`,
      tone: diff <= 0 ? 'positive' : 'warning',
    });
  }

  if (summary.totalIncome > 0) {
    insights.push({
      id: 'savings-rate',
      titleKey: 'insightSavingsRate',
      params: {
        rate: summary.savingsRate,
        amount: formatMoney(summary.netSavings, currency),
      },
      title: 'Monthly savings rate',
      detail: `You retained ${summary.savingsRate}% of your income (${formatMoney(summary.netSavings, currency)} net).`,
      tone: summary.savingsRate >= 20 ? 'positive' : 'warning',
    });
  }

  const mostFrequent = [...breakdown].sort((a, b) => b.count - a.count)[0];
  if (mostFrequent && mostFrequent.count > 1) {
    insights.push({
      id: 'most-frequent',
      titleKey: 'insightMostFrequent',
      params: {
        category: mostFrequent.name,
        count: mostFrequent.count,
      },
      title: 'Most frequent category',
      detail: `${mostFrequent.name} had ${mostFrequent.count} recorded expenses in this period.`,
      tone: 'neutral',
    });
  }

  const increasedCat = breakdown.find((curr) => {
    const prev = prevBreakdown.find((p) => p.categoryId === curr.categoryId);
    return prev && curr.amount > prev.amount * 1.15;
  });
  if (increasedCat) {
    const prev = prevBreakdown.find((p) => p.categoryId === increasedCat.categoryId)!;
    const delta = increasedCat.amount - prev.amount;
    insights.push({
      id: 'category-increase',
      titleKey: 'insightCategoryUptick',
      params: {
        category: increasedCat.name,
        amount: formatMoney(delta, currency),
      },
      title: 'Category uptick',
      detail: `${increasedCat.name} rose by ${formatMoney(delta, currency)} compared with last month.`,
      tone: 'warning',
    });
  }

  return insights;
}

/**
 * Escapes CSV text fields safely and neutralizes spreadsheet formula injection
 * (leading =, +, -, @, tab, CR, including after leading whitespace or control characters).
 */
export function escapeCsvTextField(rawValue: string): string {
  const value = String(rawValue ?? '');
  const strippedLeading = value.replace(/^[\u0000-\u0020\u00A0]+/, '');
  const startsWithFormulaTrigger = /^[=+\-@\t\r]/.test(strippedLeading) || /^[\t\r]/.test(value);
  const safe = startsWithFormulaTrigger ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function generateTransactionsCsv(
  transactions: Transaction[],
  categories: Category[],
  wallets: Wallet[],
): string {
  const header = ['Date', 'Description', 'Type', 'Category', 'Wallet', 'To Wallet', 'Amount', 'Currency', 'Note'];
  const categoryNameById = new Map<number, string>();
  for (const c of categories) categoryNameById.set(c.id, c.name);
  const walletNameById = new Map<number, string>();
  for (const w of wallets) walletNameById.set(w.id, w.name);

  const rows = transactions.map((tx) => {
    const cat = tx.categoryId !== null ? (categoryNameById.get(tx.categoryId) ?? '') : '';
    const wallet = walletNameById.get(tx.walletId) ?? '';
    const toWallet = tx.toWalletId ? (walletNameById.get(tx.toWalletId) ?? '') : '';
    const safeAmount = Number.isFinite(tx.amount) ? String(tx.amount) : '0';
    return [
      escapeCsvTextField(tx.date),
      escapeCsvTextField(tx.description),
      escapeCsvTextField(tx.type),
      escapeCsvTextField(cat),
      escapeCsvTextField(wallet),
      escapeCsvTextField(toWallet),
      safeAmount,
      escapeCsvTextField(tx.currency),
      escapeCsvTextField(tx.note ?? ''),
    ].join(',');
  });

  return [header.join(','), ...rows].join('\n');
}
