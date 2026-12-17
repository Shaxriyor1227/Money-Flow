import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name').notNull().default('User'),
  avatarUrl: text('avatar_url'),
  currency: text('currency').notNull().default('UZS'),
  language: text('language').notNull().default('en'),
  dateFormat: text('date_format').notNull().default('DD.MM.YYYY'),
  timezone: text('timezone').notNull().default('Asia/Tashkent'),
  theme: text('theme').notNull().default('light'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const deletedUids = pgTable('deleted_uids', {
  uid: text('uid').primaryKey(),
  deletedAt: timestamp('deleted_at').defaultNow().notNull(),
});

export const wallets = pgTable(
  'wallets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    type: text('type').notNull().default('bank_card'),
    currency: text('currency').notNull().default('UZS'),
    initialBalance: bigint('initial_balance', { mode: 'number' }).notNull().default(0),
    color: text('color').notNull().default('#718A75'),
    icon: text('icon').notNull().default('CreditCard'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [index('wallets_user_idx').on(table.userId)],
);

export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    type: text('type').notNull(), // 'expense' | 'income'
    icon: text('icon').notNull().default('Tag'),
    color: text('color').notNull().default('#718A75'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [index('categories_user_type_idx').on(table.userId, table.type)],
);

export const transactions = pgTable(
  'transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(), // 'expense' | 'income' | 'transfer'
    amount: bigint('amount', { mode: 'number' }).notNull(),
    currency: text('currency').notNull().default('UZS'),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    walletId: integer('wallet_id')
      .references(() => wallets.id, { onDelete: 'cascade' })
      .notNull(),
    toWalletId: integer('to_wallet_id').references(() => wallets.id, { onDelete: 'set null' }),
    date: text('date').notNull(), // YYYY-MM-DD
    description: text('description').notNull(),
    note: text('note'),
    idempotencyKey: text('idempotency_key'),
    appliedRate: doublePrecision('applied_rate'),
    baseCurrency: text('base_currency'),
    rateEffectiveDate: text('rate_effective_date'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    uniqueIndex('transactions_user_idempotency_idx').on(table.userId, table.idempotencyKey),
    index('transactions_user_date_id_idx').on(table.userId, table.date, table.id),
    index('transactions_user_wallet_idx').on(table.userId, table.walletId),
    index('transactions_user_to_wallet_idx').on(table.userId, table.toWalletId),
    index('transactions_user_category_idx').on(table.userId, table.categoryId),
    index('transactions_user_type_date_idx').on(table.userId, table.type, table.date),
  ],
);

export const budgets = pgTable(
  'budgets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => categories.id, { onDelete: 'cascade' })
      .notNull(),
    limitAmount: bigint('limit_amount', { mode: 'number' }).notNull(),
    currency: text('currency').notNull().default('UZS'),
    month: text('month').notNull(), // YYYY-MM
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [index('budgets_user_month_idx').on(table.userId, table.month)],
);

export const savingsGoals = pgTable(
  'savings_goals',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    targetAmount: bigint('target_amount', { mode: 'number' }).notNull(),
    currentAmount: bigint('current_amount', { mode: 'number' }).notNull().default(0),
    targetDate: text('target_date'),
    color: text('color').notNull().default('#789D91'),
    isCompleted: boolean('is_completed').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [index('savings_goals_user_idx').on(table.userId)],
);

export const savingsContributions = pgTable(
  'savings_contributions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    goalId: integer('goal_id')
      .references(() => savingsGoals.id, { onDelete: 'cascade' })
      .notNull(),
    walletId: integer('wallet_id').references(() => wallets.id, { onDelete: 'set null' }),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    type: text('type').notNull().default('deposit'), // 'deposit' | 'withdraw'
    note: text('note'),
    date: text('date').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [index('savings_contributions_user_goal_idx').on(table.userId, table.goalId)],
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    currency: text('currency').notNull().default('UZS'),
    frequency: text('frequency').notNull().default('monthly'), // 'weekly' | 'monthly' | 'quarterly' | 'yearly'
    nextPaymentDate: text('next_payment_date').notNull(),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    walletId: integer('wallet_id')
      .references(() => wallets.id, { onDelete: 'cascade' })
      .notNull(),
    isActive: boolean('is_active').notNull().default(true),
    lastPaidDate: text('last_paid_date'),
    lastIdempotencyKey: text('last_idempotency_key'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('subscriptions_user_active_next_idx').on(
      table.userId,
      table.isActive,
      table.nextPaymentDate,
    ),
  ],
);

export const exchangeRates = pgTable(
  'exchange_rates',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    fromCurrency: text('from_currency').notNull(),
    toCurrency: text('to_currency').notNull(),
    rate: doublePrecision('rate').notNull(),
    effectiveDate: text('effective_date').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('exchange_rates_user_pair_date_idx').on(
      table.userId,
      table.fromCurrency,
      table.toCurrency,
      table.effectiveDate,
    ),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  wallets: many(wallets),
  categories: many(categories),
  transactions: many(transactions),
  budgets: many(budgets),
  savingsGoals: many(savingsGoals),
  savingsContributions: many(savingsContributions),
  subscriptions: many(subscriptions),
  exchangeRates: many(exchangeRates),
}));
