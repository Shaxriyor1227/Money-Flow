import { and, asc, count, desc, eq, gte, ilike, inArray, lte, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  budgets,
  categories,
  deletedUids,
  exchangeRates,
  savingsContributions,
  savingsGoals,
  subscriptions,
  transactions,
  users,
  wallets,
} from './schema.ts';
import { createDemoFinanceState, DEFAULT_SYSTEM_CATEGORIES } from '../data/demoData.ts';
import {
  advanceSubscriptionDate,
  convertCurrencyAmount,
  getLocalDateString,
} from '../utils/finance.ts';
import type { CurrencyCode } from '../types/finance.ts';

export function isDemoDataEnabled(): boolean {
  return process.env.DEMO_DATA_ENABLED === 'true';
}

const WORKSPACE_CACHE_TTL_MS = 30_000;

export interface UserWorkspaceData {
  profile: typeof users.$inferSelect | undefined;
  wallets: Array<typeof wallets.$inferSelect>;
  categories: Array<typeof categories.$inferSelect>;
  transactions: Array<typeof transactions.$inferSelect>;
  budgets: Array<typeof budgets.$inferSelect>;
  savingsGoals: Array<typeof savingsGoals.$inferSelect>;
  savingsContributions: Array<typeof savingsContributions.$inferSelect>;
  subscriptions: Array<typeof subscriptions.$inferSelect>;
  exchangeRates: Array<typeof exchangeRates.$inferSelect>;
}

const workspaceCache = new Map<number, { data: UserWorkspaceData; expiresAt: number }>();

export function invalidateUserWorkspaceCache(userId: number) {
  workspaceCache.delete(userId);
}

export function clearAllWorkspaceCaches() {
  workspaceCache.clear();
}

export class ValidationError extends Error {
  status = 400;
}

export class NotFoundError extends Error {
  status = 404;
}

export class ConflictError extends Error {
  status = 409;
}

export class AccountDeletedError extends Error {
  status = 410;
}

function rethrowKnownOrSanitize(context: string, error: unknown): never {
  if (
    error instanceof ValidationError ||
    error instanceof NotFoundError ||
    error instanceof ConflictError ||
    error instanceof AccountDeletedError
  ) {
    throw error;
  }
  console.error(`${context}:`, error);
  throw new Error('Database operation failed. Please try again later.', { cause: error });
}

type DbExecutor = Pick<typeof db, 'select' | 'insert' | 'update' | 'delete'>;

async function assertWalletOwned(executor: DbExecutor, userId: number, walletId: number) {
  const rows = await executor
    .select()
    .from(wallets)
    .where(and(eq(wallets.id, walletId), eq(wallets.userId, userId)))
    .limit(1);
  if (rows.length === 0) {
    throw new NotFoundError('Referenced wallet was not found.');
  }
  return rows[0];
}

async function assertCategoryOwned(
  executor: DbExecutor,
  userId: number,
  categoryId: number,
  expectedType?: 'expense' | 'income',
) {
  const rows = await executor
    .select()
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
    .limit(1);
  if (rows.length === 0) {
    throw new NotFoundError('Referenced category was not found.');
  }
  if (expectedType && rows[0].type !== expectedType) {
    throw new ValidationError(`Category must be of type "${expectedType}".`);
  }
  return rows[0];
}

async function assertGoalOwned(executor: DbExecutor, userId: number, goalId: number) {
  const rows = await executor
    .select()
    .from(savingsGoals)
    .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, userId)))
    .limit(1);
  if (rows.length === 0) {
    throw new NotFoundError('Referenced savings goal was not found.');
  }
  return rows[0];
}

async function validateAndNormalizeTransactionData(
  executor: DbExecutor,
  userId: number,
  data: {
    type: 'expense' | 'income' | 'transfer';
    amount: number;
    currency: CurrencyCode;
    categoryId: number | null;
    walletId: number;
    toWalletId: number | null;
    date: string;
    description: string;
    note?: string | null;
  },
) {
  if (!Number.isInteger(data.amount) || data.amount <= 0) {
    throw new ValidationError('Transaction amount must be a positive integer.');
  }
  await assertWalletOwned(executor, userId, data.walletId);

  if (data.type === 'transfer') {
    if (!data.toWalletId || data.toWalletId === data.walletId) {
      throw new ValidationError('Transfer requires distinct source and destination wallets.');
    }
    await assertWalletOwned(executor, userId, data.toWalletId);
    return {
      ...data,
      categoryId: null,
      toWalletId: data.toWalletId,
    };
  }

  if (data.categoryId === null || data.categoryId === undefined) {
    throw new ValidationError('Category is required for income and expense transactions.');
  }
  await assertCategoryOwned(executor, userId, data.categoryId, data.type);
  return {
    ...data,
    categoryId: data.categoryId,
    toWalletId: null,
  };
}

export async function getOrCreateUser(uid: string, email: string, name?: string) {
  try {
    return await db.transaction(async (tx) => {
      const tombstoned = await tx
        .select()
        .from(deletedUids)
        .where(eq(deletedUids.uid, uid))
        .limit(1);
      if (tombstoned.length > 0) {
        throw new AccountDeletedError('This account has been permanently deleted.');
      }

      const existing = await tx.select().from(users).where(eq(users.uid, uid)).limit(1);
      const emailPrefix = email.split('@')[0] || 'MoneyFlow User';
      const trimmedName = name?.trim();

      if (existing.length > 0) {
        const current = existing[0];
        const shouldSyncName =
          trimmedName &&
          (current.name === emailPrefix || current.name === 'MoneyFlow User' || !current.name.trim());
        const updated = await tx
          .update(users)
          .set({
            email,
            ...(shouldSyncName ? { name: trimmedName } : {}),
          })
          .where(eq(users.id, current.id))
          .returning();
        return updated[0];
      }

      const inserted = await tx
        .insert(users)
        .values({
          uid,
          email,
          name: trimmedName || emailPrefix,
          avatarUrl: null,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email },
        })
        .returning();

      const user = inserted[0];
      await seedSystemCategoriesIfEmpty(user.id, tx);
      invalidateUserWorkspaceCache(user.id);
      return user;
    });
  } catch (error) {
    rethrowKnownOrSanitize('User upsert failed', error);
  }
}

export async function seedSystemCategoriesIfEmpty(
  userId: number,
  executor: DbExecutor = db,
) {
  try {
    const existingCats = await executor
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.userId, userId))
      .limit(1);
    if (existingCats.length > 0) return [];

    const insertedCategories = await executor
      .insert(categories)
      .values(
        DEFAULT_SYSTEM_CATEGORIES.map((c) => ({
          userId,
          name: c.name,
          type: c.type,
          icon: c.icon,
          color: c.color,
          isDefault: true,
        })),
      )
      .returning();

    invalidateUserWorkspaceCache(userId);
    return insertedCategories;
  } catch (error) {
    rethrowKnownOrSanitize('Seeding default categories failed', error);
  }
}

export async function seedUserDefaultsIfEmpty(
  userId: number,
  includeDemoRecords = false,
  executor: DbExecutor = db,
) {
  try {
    await seedSystemCategoriesIfEmpty(userId, executor);

    if (!includeDemoRecords || !isDemoDataEnabled()) {
      return;
    }

    const existingWallets = await executor
      .select()
      .from(wallets)
      .where(eq(wallets.userId, userId))
      .limit(1);
    if (existingWallets.length > 0) return;

    const demo = createDemoFinanceState();

    const insertedWallets = await executor
      .insert(wallets)
      .values(
        demo.wallets.map((w) => ({
          userId,
          name: w.name,
          type: w.type,
          currency: w.currency,
          initialBalance: w.initialBalance,
          color: w.color,
          icon: w.icon,
        })),
      )
      .returning();

    const existingCategories = await executor
      .select()
      .from(categories)
      .where(eq(categories.userId, userId))
      .orderBy(categories.id);

    const catByKey = new Map(existingCategories.map((c) => [`${c.type}:${c.name}`, c.id]));
    const catMap = new Map<number, number>();
    demo.categories.forEach((c) => {
      const id = catByKey.get(`${c.type}:${c.name}`);
      if (id) catMap.set(c.id, id);
    });

    const walletMap = new Map<number, number>();
    demo.wallets.forEach((w, idx) => walletMap.set(w.id, insertedWallets[idx].id));

    await executor.insert(transactions).values(
      demo.transactions.map((tx) => ({
        userId,
        type: tx.type,
        amount: tx.amount,
        currency: tx.currency,
        categoryId: tx.categoryId ? (catMap.get(tx.categoryId) ?? null) : null,
        walletId: walletMap.get(tx.walletId) ?? insertedWallets[0].id,
        toWalletId: tx.toWalletId ? (walletMap.get(tx.toWalletId) ?? null) : null,
        date: tx.date,
        description: tx.description,
        note: tx.note ?? null,
      })),
    );

    await executor.insert(budgets).values(
      demo.budgets
        .filter((b) => catMap.has(b.categoryId))
        .map((b) => ({
          userId,
          categoryId: catMap.get(b.categoryId)!,
          limitAmount: b.limitAmount,
          currency: 'UZS',
          month: b.month,
        })),
    );

    const insertedGoals = await executor
      .insert(savingsGoals)
      .values(
        demo.savingsGoals.map((g) => ({
          userId,
          name: g.name,
          targetAmount: g.targetAmount,
          currentAmount: g.currentAmount,
          targetDate: g.targetDate ?? null,
          color: g.color,
          isCompleted: g.isCompleted,
        })),
      )
      .returning();

    const goalMap = new Map<number, number>();
    demo.savingsGoals.forEach((g, idx) => goalMap.set(g.id, insertedGoals[idx].id));

    await executor.insert(savingsContributions).values(
      demo.savingsContributions
        .filter((c) => goalMap.has(c.goalId) && walletMap.has(c.walletId!))
        .map((c) => ({
          userId,
          goalId: goalMap.get(c.goalId)!,
          walletId: walletMap.get(c.walletId!)!,
          amount: c.amount,
          type: c.type,
          note: c.note ?? null,
          date: c.date,
        })),
    );

    await executor.insert(subscriptions).values(
      demo.subscriptions.map((s) => ({
        userId,
        name: s.name,
        amount: s.amount,
        currency: s.currency ?? 'UZS',
        frequency: s.frequency,
        nextPaymentDate: s.nextPaymentDate,
        categoryId: s.categoryId ? (catMap.get(s.categoryId) ?? null) : null,
        walletId: walletMap.get(s.walletId) ?? insertedWallets[0].id,
        isActive: s.isActive,
        lastPaidDate: s.lastPaidDate ?? null,
      })),
    );
    invalidateUserWorkspaceCache(userId);
  } catch (error) {
    rethrowKnownOrSanitize('Seeding defaults failed', error);
  }
}

export async function getUserWorkspace(userId: number): Promise<UserWorkspaceData> {
  try {
    const cached = workspaceCache.get(userId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const [
      userRow,
      userWallets,
      userCategories,
      userTransactions,
      userBudgets,
      userGoals,
      userContributions,
      userSubscriptions,
      userExchangeRates,
    ] = await Promise.all([
      db.select().from(users).where(eq(users.id, userId)).limit(1),
      db.select().from(wallets).where(eq(wallets.userId, userId)).orderBy(wallets.id),
      db.select().from(categories).where(eq(categories.userId, userId)).orderBy(categories.id),
      db
        .select()
        .from(transactions)
        .where(eq(transactions.userId, userId))
        .orderBy(desc(transactions.date), desc(transactions.id)),
      db.select().from(budgets).where(eq(budgets.userId, userId)).orderBy(budgets.id),
      db.select().from(savingsGoals).where(eq(savingsGoals.userId, userId)).orderBy(savingsGoals.id),
      db
        .select()
        .from(savingsContributions)
        .where(eq(savingsContributions.userId, userId))
        .orderBy(desc(savingsContributions.date), desc(savingsContributions.id)),
      db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).orderBy(subscriptions.nextPaymentDate),
      db
        .select()
        .from(exchangeRates)
        .where(eq(exchangeRates.userId, userId))
        .orderBy(desc(exchangeRates.effectiveDate), desc(exchangeRates.id)),
    ]);

    const data: UserWorkspaceData = {
      profile: userRow[0],
      wallets: userWallets,
      categories: userCategories,
      transactions: userTransactions,
      budgets: userBudgets,
      savingsGoals: userGoals,
      savingsContributions: userContributions,
      subscriptions: userSubscriptions,
      exchangeRates: userExchangeRates,
    };

    workspaceCache.set(userId, {
      data,
      expiresAt: Date.now() + WORKSPACE_CACHE_TTL_MS,
    });

    return data;
  } catch (error) {
    rethrowKnownOrSanitize('Workspace load failed', error);
  }
}

export interface TransactionQueryOptions {
  page?: number;
  pageSize?: number;
  type?: 'all' | 'expense' | 'income' | 'transfer';
  categoryId?: number;
  walletId?: number;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  sortBy?: 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';
}

export async function getTransactionsPaginated(
  userId: number,
  options: TransactionQueryOptions = {},
) {
  try {
    const page = Math.max(1, Math.floor(options.page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(options.pageSize ?? 25)));
    const conditions = [eq(transactions.userId, userId)];

    if (options.type && options.type !== 'all') {
      conditions.push(eq(transactions.type, options.type));
    }
    if (options.categoryId) {
      conditions.push(eq(transactions.categoryId, options.categoryId));
    }
    if (options.walletId) {
      const walletMatch = or(
        eq(transactions.walletId, options.walletId),
        eq(transactions.toWalletId, options.walletId),
      );
      if (walletMatch) conditions.push(walletMatch);
    }
    if (options.dateFrom) {
      conditions.push(gte(transactions.date, options.dateFrom));
    }
    if (options.dateTo) {
      conditions.push(lte(transactions.date, options.dateTo));
    }

    const search = options.search?.trim();
    if (search) {
      const pattern = `%${search}%`;
      const matchingCats = await db
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.userId, userId), ilike(categories.name, pattern)));
      const catIds = matchingCats.map((c) => c.id);

      const searchParts = [
        ilike(transactions.description, pattern),
        ilike(transactions.note, pattern),
      ];
      if (catIds.length > 0) {
        searchParts.push(inArray(transactions.categoryId, catIds));
      }
      const searchCond = or(...searchParts);
      if (searchCond) conditions.push(searchCond);
    }

    const whereClause = and(...conditions);

    const orderClauses = (() => {
      switch (options.sortBy) {
        case 'oldest':
          return [asc(transactions.date), asc(transactions.id)];
        case 'amount_desc':
          return [desc(transactions.amount), desc(transactions.id)];
        case 'amount_asc':
          return [asc(transactions.amount), asc(transactions.id)];
        case 'newest':
        default:
          return [desc(transactions.date), desc(transactions.id)];
      }
    })();

    const [countRows, items] = await Promise.all([
      db.select({ total: count() }).from(transactions).where(whereClause),
      db
        .select()
        .from(transactions)
        .where(whereClause)
        .orderBy(...orderClauses)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  } catch (error) {
    rethrowKnownOrSanitize('Paginated transaction query failed', error);
  }
}

export async function updateUserProfile(
  userId: number,
  data: Partial<{
    name: string;
    avatarUrl: string | null;
    currency: string;
    language: string;
    dateFormat: string;
    timezone: string;
    theme: string;
  }>,
) {
  try {
    const rows = await db.update(users).set(data).where(eq(users.id, userId)).returning();
    invalidateUserWorkspaceCache(userId);
    return rows[0];
  } catch (error) {
    rethrowKnownOrSanitize('Profile update failed', error);
  }
}

export async function clearUserFinancialData(userId: number) {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(transactions).where(eq(transactions.userId, userId));
      await tx.delete(budgets).where(eq(budgets.userId, userId));
      await tx.delete(savingsContributions).where(eq(savingsContributions.userId, userId));
      await tx.delete(savingsGoals).where(eq(savingsGoals.userId, userId));
      await tx.delete(subscriptions).where(eq(subscriptions.userId, userId));
      await tx.update(wallets).set({ initialBalance: 0 }).where(eq(wallets.userId, userId));
    });
    invalidateUserWorkspaceCache(userId);
  } catch (error) {
    rethrowKnownOrSanitize('Clear data failed', error);
  }
}

export async function deleteUserAccount(
  uid: string,
  deleteFirebaseUserFn: (uid: string) => Promise<void>,
) {
  try {
    await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);
      await tx.insert(deletedUids).values({ uid }).onConflictDoNothing();
      await tx.delete(users).where(eq(users.uid, uid));

      try {
        await deleteFirebaseUserFn(uid);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code !== 'auth/user-not-found') {
          throw err;
        }
      }

      if (existing[0]) {
        invalidateUserWorkspaceCache(existing[0].id);
      }
    });
  } catch (error) {
    rethrowKnownOrSanitize('Account deletion failed', error);
  }
}

async function resolveTransactionRateSnapshot(
  executor: DbExecutor,
  userId: number,
  amount: number,
  txCurrency: CurrencyCode,
  date: string,
) {
  const userRows = await executor.select().from(users).where(eq(users.id, userId)).limit(1);
  const baseCurrency = (userRows[0]?.currency ?? 'UZS') as CurrencyCode;

  if (txCurrency === baseCurrency) {
    return {
      appliedRate: null as number | null,
      baseCurrency: null as CurrencyCode | null,
      rateEffectiveDate: null as string | null,
    };
  }

  const rates = await executor
    .select()
    .from(exchangeRates)
    .where(eq(exchangeRates.userId, userId));
  const conv = convertCurrencyAmount(
    amount,
    txCurrency,
    baseCurrency,
    date,
    rates as Array<{
      id: number;
      fromCurrency: CurrencyCode;
      toCurrency: CurrencyCode;
      rate: number;
      effectiveDate: string;
    }>,
  );

  if (!conv) {
    return {
      appliedRate: null as number | null,
      baseCurrency: null as CurrencyCode | null,
      rateEffectiveDate: null as string | null,
    };
  }

  return {
    appliedRate: conv.rate,
    baseCurrency,
    rateEffectiveDate: conv.effectiveDate,
  };
}

export async function createTransaction(
  userId: number,
  payload: {
    type: 'expense' | 'income' | 'transfer';
    amount: number;
    currency: CurrencyCode;
    categoryId: number | null;
    walletId: number;
    toWalletId: number | null;
    date: string;
    description: string;
    note?: string | null;
    idempotencyKey?: string | null;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      const normalized = await validateAndNormalizeTransactionData(tx, userId, payload);
      const snapshot = await resolveTransactionRateSnapshot(
        tx,
        userId,
        normalized.amount,
        normalized.currency,
        normalized.date,
      );

      const rows = await tx
        .insert(transactions)
        .values({
          ...normalized,
          userId,
          idempotencyKey: payload.idempotencyKey ?? null,
          appliedRate: snapshot.appliedRate,
          baseCurrency: snapshot.baseCurrency,
          rateEffectiveDate: snapshot.rateEffectiveDate,
        })
        .returning();
      invalidateUserWorkspaceCache(userId);
      return rows[0];
    });
  } catch (error) {
    rethrowKnownOrSanitize('Create transaction failed', error);
  }
}

export async function updateTransaction(
  userId: number,
  id: number,
  payload: Partial<{
    type: 'expense' | 'income' | 'transfer';
    amount: number;
    currency: CurrencyCode;
    categoryId: number | null;
    walletId: number;
    toWalletId: number | null;
    date: string;
    description: string;
    note: string | null;
  }>,
) {
  try {
    return await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(transactions)
        .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
        .limit(1);

      if (existingRows.length === 0) {
        return null;
      }

      const existing = existingRows[0];
      const merged = {
        type: (payload.type ?? existing.type) as 'expense' | 'income' | 'transfer',
        amount: payload.amount ?? existing.amount,
        currency: (payload.currency ?? existing.currency) as CurrencyCode,
        categoryId: payload.categoryId !== undefined ? payload.categoryId : existing.categoryId,
        walletId: payload.walletId ?? existing.walletId,
        toWalletId: payload.toWalletId !== undefined ? payload.toWalletId : existing.toWalletId,
        date: payload.date ?? existing.date,
        description: payload.description ?? existing.description,
        note: payload.note !== undefined ? payload.note : existing.note,
      };

      const normalized = await validateAndNormalizeTransactionData(tx, userId, merged);
      const snapshot = await resolveTransactionRateSnapshot(
        tx,
        userId,
        normalized.amount,
        normalized.currency,
        normalized.date,
      );

      const rows = await tx
        .update(transactions)
        .set({
          ...normalized,
          appliedRate: snapshot.appliedRate,
          baseCurrency: snapshot.baseCurrency,
          rateEffectiveDate: snapshot.rateEffectiveDate,
        })
        .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
        .returning();
      if (rows[0]) invalidateUserWorkspaceCache(userId);
      return rows[0] ?? null;
    });
  } catch (error) {
    rethrowKnownOrSanitize('Update transaction failed', error);
  }
}

export async function deleteTransaction(userId: number, id: number) {
  try {
    const rows = await db
      .delete(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
      .returning();
    if (rows[0]) invalidateUserWorkspaceCache(userId);
    return rows[0] ?? null;
  } catch (error) {
    rethrowKnownOrSanitize('Delete transaction failed', error);
  }
}

export async function createOrUpdateBudget(
  userId: number,
  payload: { categoryId: number; limitAmount: number; month: string; currency?: CurrencyCode },
) {
  try {
    return await db.transaction(async (tx) => {
      await assertCategoryOwned(tx, userId, payload.categoryId, 'expense');
      const userRows = await tx.select().from(users).where(eq(users.id, userId)).limit(1);
      const currency = payload.currency ?? ((userRows[0]?.currency ?? 'UZS') as CurrencyCode);

      const existing = await tx
        .select()
        .from(budgets)
        .where(
          and(
            eq(budgets.userId, userId),
            eq(budgets.categoryId, payload.categoryId),
            eq(budgets.month, payload.month),
          ),
        )
        .limit(1);

      if (existing.length > 0) {
        const updated = await tx
          .update(budgets)
          .set({ limitAmount: payload.limitAmount, currency })
          .where(and(eq(budgets.id, existing[0].id), eq(budgets.userId, userId)))
          .returning();
        invalidateUserWorkspaceCache(userId);
        return updated[0];
      }

      const inserted = await tx
        .insert(budgets)
        .values({ ...payload, currency, userId })
        .returning();
      invalidateUserWorkspaceCache(userId);
      return inserted[0];
    });
  } catch (error) {
    rethrowKnownOrSanitize('Save budget failed', error);
  }
}

export async function deleteBudget(userId: number, id: number) {
  try {
    const rows = await db
      .delete(budgets)
      .where(and(eq(budgets.id, id), eq(budgets.userId, userId)))
      .returning();
    if (rows[0]) invalidateUserWorkspaceCache(userId);
    return rows[0] ?? null;
  } catch (error) {
    rethrowKnownOrSanitize('Delete budget failed', error);
  }
}

export async function createCategory(
  userId: number,
  payload: { name: string; type: string; icon: string; color: string },
) {
  try {
    const rows = await db
      .insert(categories)
      .values({ ...payload, userId, isDefault: false })
      .returning();
    invalidateUserWorkspaceCache(userId);
    return rows[0];
  } catch (error) {
    rethrowKnownOrSanitize('Create category failed', error);
  }
}

export async function updateCategory(
  userId: number,
  id: number,
  payload: Partial<{ name: string; type: string; icon: string; color: string }>,
) {
  try {
    const rows = await db
      .update(categories)
      .set(payload)
      .where(and(eq(categories.id, id), eq(categories.userId, userId)))
      .returning();
    if (rows[0]) invalidateUserWorkspaceCache(userId);
    return rows[0] ?? null;
  } catch (error) {
    rethrowKnownOrSanitize('Update category failed', error);
  }
}

export async function deleteCategory(userId: number, id: number) {
  try {
    const linked = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), eq(transactions.categoryId, id)))
      .limit(1);

    if (linked.length > 0) {
      return { blocked: true as const };
    }

    const rows = await db
      .delete(categories)
      .where(and(eq(categories.id, id), eq(categories.userId, userId)))
      .returning();
    if (rows[0]) invalidateUserWorkspaceCache(userId);
    return { blocked: false as const, deleted: rows[0] ?? null };
  } catch (error) {
    rethrowKnownOrSanitize('Delete category failed', error);
  }
}

export async function createWallet(
  userId: number,
  payload: {
    name: string;
    type: string;
    currency: string;
    initialBalance: number;
    color: string;
    icon: string;
  },
) {
  try {
    const rows = await db
      .insert(wallets)
      .values({ ...payload, userId })
      .returning();
    invalidateUserWorkspaceCache(userId);
    return rows[0];
  } catch (error) {
    rethrowKnownOrSanitize('Create wallet failed', error);
  }
}

export async function updateWallet(
  userId: number,
  id: number,
  payload: Partial<{
    name: string;
    type: string;
    currency: string;
    initialBalance: number;
    color: string;
    icon: string;
  }>,
) {
  try {
    const rows = await db
      .update(wallets)
      .set(payload)
      .where(and(eq(wallets.id, id), eq(wallets.userId, userId)))
      .returning();
    if (rows[0]) invalidateUserWorkspaceCache(userId);
    return rows[0] ?? null;
  } catch (error) {
    rethrowKnownOrSanitize('Update wallet failed', error);
  }
}

export async function deleteWallet(userId: number, id: number) {
  try {
    return await db.transaction(async (tx) => {
      const userWallets = await tx
        .select({ id: wallets.id })
        .from(wallets)
        .where(eq(wallets.userId, userId));

      const exists = userWallets.some((w) => w.id === id);
      if (!exists) return null;

      if (userWallets.length <= 1) {
        throw new ValidationError('Keep at least one wallet active.');
      }

      // Preserve savings contribution history while clearing wallet reference
      await tx
        .update(savingsContributions)
        .set({ walletId: null })
        .where(and(eq(savingsContributions.userId, userId), eq(savingsContributions.walletId, id)));

      const rows = await tx
        .delete(wallets)
        .where(and(eq(wallets.id, id), eq(wallets.userId, userId)))
        .returning();
      if (rows[0]) invalidateUserWorkspaceCache(userId);
      return rows[0] ?? null;
    });
  } catch (error) {
    rethrowKnownOrSanitize('Delete wallet failed', error);
  }
}

export async function createSavingsGoal(
  userId: number,
  payload: {
    name: string;
    targetAmount: number;
    currentAmount: number;
    targetDate?: string | null;
    color: string;
  },
) {
  try {
    const isCompleted = payload.currentAmount >= payload.targetAmount;
    const rows = await db
      .insert(savingsGoals)
      .values({ ...payload, userId, isCompleted })
      .returning();
    invalidateUserWorkspaceCache(userId);
    return rows[0];
  } catch (error) {
    rethrowKnownOrSanitize('Create savings goal failed', error);
  }
}

export async function updateSavingsGoal(
  userId: number,
  id: number,
  payload: Partial<{
    name: string;
    targetAmount: number;
    currentAmount: number;
    targetDate: string | null;
    color: string;
    isCompleted: boolean;
  }>,
) {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(savingsGoals)
        .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
        .limit(1);
      if (existing.length === 0) return null;

      const nextCurrent = payload.currentAmount ?? existing[0].currentAmount;
      const nextTarget = payload.targetAmount ?? existing[0].targetAmount;
      const nextCompleted =
        payload.isCompleted !== undefined ? payload.isCompleted : nextCurrent >= nextTarget;

      const rows = await tx
        .update(savingsGoals)
        .set({ ...payload, isCompleted: nextCompleted })
        .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
        .returning();
      if (rows[0]) invalidateUserWorkspaceCache(userId);
      return rows[0] ?? null;
    });
  } catch (error) {
    rethrowKnownOrSanitize('Update savings goal failed', error);
  }
}

export async function deleteSavingsGoal(userId: number, id: number) {
  try {
    const rows = await db
      .delete(savingsGoals)
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
      .returning();
    if (rows[0]) invalidateUserWorkspaceCache(userId);
    return rows[0] ?? null;
  } catch (error) {
    rethrowKnownOrSanitize('Delete savings goal failed', error);
  }
}

export async function contributeToSavingsGoal(
  userId: number,
  goalId: number,
  payload: {
    walletId: number;
    amount: number;
    type: 'deposit' | 'withdraw';
    note?: string;
    date: string;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      if (!Number.isInteger(payload.amount) || payload.amount <= 0) {
        throw new ValidationError('Contribution amount must be a positive integer.');
      }

      const goalRows = await tx
        .select()
        .from(savingsGoals)
        .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, userId)))
        .for('update');
      if (goalRows.length === 0) return null;

      await assertWalletOwned(tx, userId, payload.walletId);

      const goal = goalRows[0];
      if (payload.type === 'withdraw' && payload.amount > goal.currentAmount) {
        throw new ValidationError('Cannot withdraw more than the savings jar currently holds.');
      }

      const nextAmount =
        payload.type === 'deposit'
          ? goal.currentAmount + payload.amount
          : goal.currentAmount - payload.amount;

      const [updatedGoal] = await tx
        .update(savingsGoals)
        .set({
          currentAmount: nextAmount,
          isCompleted: nextAmount >= goal.targetAmount,
        })
        .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, userId)))
        .returning();

      const [contribution] = await tx
        .insert(savingsContributions)
        .values({
          userId,
          goalId,
          walletId: payload.walletId,
          amount: payload.amount,
          type: payload.type,
          note: payload.note ?? null,
          date: payload.date,
        })
        .returning();

      invalidateUserWorkspaceCache(userId);
      return { goal: updatedGoal, contribution };
    });
  } catch (error) {
    rethrowKnownOrSanitize('Savings contribution failed', error);
  }
}

export async function createSubscription(
  userId: number,
  payload: {
    name: string;
    amount: number;
    currency: CurrencyCode;
    frequency: string;
    nextPaymentDate: string;
    categoryId: number | null;
    walletId: number;
    isActive: boolean;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      await assertWalletOwned(tx, userId, payload.walletId);
      if (payload.categoryId !== null) {
        await assertCategoryOwned(tx, userId, payload.categoryId, 'expense');
      }
      const rows = await tx
        .insert(subscriptions)
        .values({ ...payload, userId })
        .returning();
      invalidateUserWorkspaceCache(userId);
      return rows[0];
    });
  } catch (error) {
    rethrowKnownOrSanitize('Create subscription failed', error);
  }
}

export async function updateSubscription(
  userId: number,
  id: number,
  payload: Partial<{
    name: string;
    amount: number;
    currency: CurrencyCode;
    frequency: string;
    nextPaymentDate: string;
    categoryId: number | null;
    walletId: number;
    isActive: boolean;
    lastPaidDate: string | null;
  }>,
) {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)))
        .limit(1);
      if (existing.length === 0) return null;

      if (payload.walletId !== undefined) {
        await assertWalletOwned(tx, userId, payload.walletId);
      }
      if (payload.categoryId !== undefined && payload.categoryId !== null) {
        await assertCategoryOwned(tx, userId, payload.categoryId, 'expense');
      }

      const rows = await tx
        .update(subscriptions)
        .set(payload)
        .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)))
        .returning();
      if (rows[0]) invalidateUserWorkspaceCache(userId);
      return rows[0] ?? null;
    });
  } catch (error) {
    rethrowKnownOrSanitize('Update subscription failed', error);
  }
}

export async function paySubscription(
  userId: number,
  subId: number,
  idempotencyKey?: string,
) {
  try {
    return await db.transaction(async (tx) => {
      const subRows = await tx
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, userId)))
        .for('update');
      if (subRows.length === 0) return null;

      const sub = subRows[0];

      if (idempotencyKey) {
        const existingTx = await tx
          .select()
          .from(transactions)
          .where(and(eq(transactions.userId, userId), eq(transactions.idempotencyKey, idempotencyKey)))
          .limit(1);
        if (existingTx.length > 0) {
          return { subscription: sub, transaction: existingTx[0], deduplicated: true };
        }
        if (sub.lastIdempotencyKey === idempotencyKey) {
          throw new ConflictError('This subscription payment has already been processed.');
        }
      }

      if (!sub.isActive) {
        throw new ValidationError('Paused subscriptions cannot be marked paid until resumed.');
      }

      await assertWalletOwned(tx, userId, sub.walletId);
      if (sub.categoryId !== null) {
        await assertCategoryOwned(tx, userId, sub.categoryId, 'expense');
      }

      const userRows = await tx.select().from(users).where(eq(users.id, userId)).limit(1);
      const timezone = userRows[0]?.timezone ?? 'Asia/Tashkent';
      const baseCurrency = (userRows[0]?.currency ?? 'UZS') as CurrencyCode;
      const today = getLocalDateString(timezone);
      const nextDate = advanceSubscriptionDate(
        sub.nextPaymentDate,
        sub.frequency as 'weekly' | 'monthly' | 'quarterly' | 'yearly',
      );
      const txCurrency = (sub.currency ?? baseCurrency) as CurrencyCode;

      let appliedRate: number | null = null;
      let rateEffectiveDate: string | null = null;
      let snapshotBase: CurrencyCode | null = null;
      if (txCurrency !== baseCurrency) {
        const rates = await tx.select().from(exchangeRates).where(eq(exchangeRates.userId, userId));
        const conv = convertCurrencyAmount(
          sub.amount,
          txCurrency,
          baseCurrency,
          today,
          rates as Array<{ id: number; fromCurrency: CurrencyCode; toCurrency: CurrencyCode; rate: number; effectiveDate: string }>,
        );
        if (conv) {
          appliedRate = conv.rate;
          rateEffectiveDate = conv.effectiveDate;
          snapshotBase = baseCurrency;
        }
      }

      const [createdTx] = await tx
        .insert(transactions)
        .values({
          userId,
          type: 'expense',
          amount: sub.amount,
          currency: txCurrency,
          categoryId: sub.categoryId,
          walletId: sub.walletId,
          toWalletId: null,
          date: today,
          description: `${sub.name} (Recurring)`,
          note: `Paid ${sub.frequency} bill`,
          idempotencyKey: idempotencyKey ?? null,
          appliedRate,
          baseCurrency: snapshotBase,
          rateEffectiveDate,
        })
        .returning();

      const [updatedSub] = await tx
        .update(subscriptions)
        .set({
          lastPaidDate: today,
          nextPaymentDate: nextDate,
          lastIdempotencyKey: idempotencyKey ?? sql`NULL`,
        })
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, userId)))
        .returning();

      invalidateUserWorkspaceCache(userId);
      return { subscription: updatedSub, transaction: createdTx, deduplicated: false };
    });
  } catch (error) {
    rethrowKnownOrSanitize('Subscription payment failed', error);
  }
}

export async function deleteSubscription(userId: number, id: number) {
  try {
    const rows = await db
      .delete(subscriptions)
      .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)))
      .returning();
    if (rows[0]) invalidateUserWorkspaceCache(userId);
    return rows[0] ?? null;
  } catch (error) {
    rethrowKnownOrSanitize('Delete subscription failed', error);
  }
}

export async function createExchangeRate(
  userId: number,
  payload: {
    fromCurrency: CurrencyCode;
    toCurrency: CurrencyCode;
    rate: number;
    effectiveDate: string;
  },
) {
  try {
    if (payload.fromCurrency === payload.toCurrency) {
      throw new ValidationError('Source and target currencies must be different.');
    }
    if (!Number.isFinite(payload.rate) || payload.rate <= 0) {
      throw new ValidationError('Exchange rate must be greater than zero.');
    }
    const rows = await db
      .insert(exchangeRates)
      .values({ ...payload, userId })
      .returning();
    invalidateUserWorkspaceCache(userId);
    return rows[0];
  } catch (error) {
    rethrowKnownOrSanitize('Create exchange rate failed', error);
  }
}

export async function deleteExchangeRate(userId: number, id: number) {
  try {
    const rows = await db
      .delete(exchangeRates)
      .where(and(eq(exchangeRates.id, id), eq(exchangeRates.userId, userId)))
      .returning();
    if (rows[0]) invalidateUserWorkspaceCache(userId);
    return rows[0] ?? null;
  } catch (error) {
    rethrowKnownOrSanitize('Delete exchange rate failed', error);
  }
}

export async function getAdminOverview() {
  try {
    const [
      allUsers,
      allWallets,
      allTransactions,
      allBudgets,
      allGoals,
      allSubscriptions,
    ] = await Promise.all([
      db.select().from(users).orderBy(desc(users.createdAt), desc(users.id)),
      db.select({ userId: wallets.userId }).from(wallets),
      db.select({ userId: transactions.userId }).from(transactions),
      db.select({ userId: budgets.userId }).from(budgets),
      db.select({ userId: savingsGoals.userId }).from(savingsGoals),
      db.select({ userId: subscriptions.userId }).from(subscriptions),
    ]);

    const countByUser = (rows: Array<{ userId: number }>) => {
      const map = new Map<number, number>();
      for (const r of rows) {
        map.set(r.userId, (map.get(r.userId) ?? 0) + 1);
      }
      return map;
    };

    const walletCounts = countByUser(allWallets);
    const txCounts = countByUser(allTransactions);
    const budgetCounts = countByUser(allBudgets);
    const goalCounts = countByUser(allGoals);
    const subCounts = countByUser(allSubscriptions);

    return {
      stats: {
        totalUsers: allUsers.length,
        totalWallets: allWallets.length,
        totalTransactions: allTransactions.length,
        totalBudgets: allBudgets.length,
        totalGoals: allGoals.length,
        totalSubscriptions: allSubscriptions.length,
      },
      users: allUsers.map((u) => ({
        id: u.id,
        uid: u.uid,
        email: u.email,
        name: u.name,
        avatarUrl: u.avatarUrl,
        currency: u.currency,
        language: u.language,
        createdAt: u.createdAt ? u.createdAt.toISOString() : null,
        walletsCount: walletCounts.get(u.id) ?? 0,
        transactionsCount: txCounts.get(u.id) ?? 0,
        budgetsCount: budgetCounts.get(u.id) ?? 0,
        goalsCount: goalCounts.get(u.id) ?? 0,
        subscriptionsCount: subCounts.get(u.id) ?? 0,
      })),
    };
  } catch (error) {
    rethrowKnownOrSanitize('Admin overview query failed', error);
  }
}

export async function adminDeleteUserById(
  targetUserId: number,
  deleteFirebaseUserFn: (uid: string) => Promise<void> = async () => {},
) {
  try {
    const existing = await db
      .select({ id: users.id, uid: users.uid, email: users.email })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);
    if (!existing[0]) return null;

    await deleteUserAccount(existing[0].uid, deleteFirebaseUserFn);
    return existing[0];
  } catch (error) {
    rethrowKnownOrSanitize('Admin user deletion failed', error);
  }
}
