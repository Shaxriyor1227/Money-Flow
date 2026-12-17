export type TransactionType = 'expense' | 'income' | 'transfer';
export type WalletType = 'cash' | 'bank_card' | 'savings' | 'other';
export type CategoryType = 'expense' | 'income';
export type ContributionType = 'deposit' | 'withdraw';
export type BillingFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';
export type ThemePreference = 'light' | 'dark' | 'system';
export type LanguageCode = 'en' | 'uz' | 'ru';
export type CurrencyCode = 'UZS' | 'USD' | 'EUR';
export type DateFormatOption = 'DD.MM.YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY';

export type AppPage =
  | 'dashboard'
  | 'transactions'
  | 'analytics'
  | 'budgets'
  | 'savings'
  | 'categories'
  | 'wallets'
  | 'subscriptions'
  | 'settings'
  | 'admin';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  avatarUrl: string;
  currency: CurrencyCode;
  language: LanguageCode;
  dateFormat: DateFormatOption;
  timezone: string;
  theme: ThemePreference;
}

export interface Wallet {
  id: number;
  name: string;
  type: WalletType;
  currency: CurrencyCode;
  initialBalance: number;
  color: string;
  icon: string;
}

export interface Category {
  id: number;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  isDefault?: boolean;
}

export interface Transaction {
  id: number;
  type: TransactionType;
  amount: number;
  currency: CurrencyCode;
  categoryId: number | null;
  walletId: number;
  toWalletId: number | null;
  date: string; // YYYY-MM-DD
  description: string;
  note?: string | null;
  idempotencyKey?: string | null;
  appliedRate?: number | null;
  baseCurrency?: CurrencyCode | null;
  rateEffectiveDate?: string | null;
}

export interface Budget {
  id: number;
  categoryId: number;
  limitAmount: number;
  month: string; // YYYY-MM
  currency?: CurrencyCode;
}

export interface SavingsGoal {
  id: number;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string | null;
  color: string;
  isCompleted: boolean;
}

export interface SavingsContribution {
  id: number;
  goalId: number;
  walletId: number | null;
  amount: number;
  type: ContributionType;
  note?: string | null;
  date: string;
}

export interface Subscription {
  id: number;
  name: string;
  amount: number;
  currency?: CurrencyCode;
  frequency: BillingFrequency;
  nextPaymentDate: string;
  categoryId: number | null;
  walletId: number;
  isActive: boolean;
  lastPaidDate?: string | null;
}

export interface ExchangeRate {
  id: number;
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  rate: number;
  effectiveDate: string; // YYYY-MM-DD
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  date: string;
  read: boolean;
  severity: 'info' | 'warning' | 'success';
}

export interface FinanceState {
  profile: UserProfile;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  savingsGoals: SavingsGoal[];
  savingsContributions: SavingsContribution[];
  subscriptions: Subscription[];
  exchangeRates: ExchangeRate[];
  notifications: NotificationItem[];
}
