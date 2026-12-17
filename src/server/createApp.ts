import express, { type RequestHandler } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import * as defaultRepo from '../db/repository.ts';
import {
  AccountDeletedError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../db/repository.ts';

export const txSchema = z.object({
  type: z.enum(['expense', 'income', 'transfer']),
  amount: z.number().int().positive(),
  currency: z.enum(['UZS', 'USD', 'EUR']).default('UZS'),
  categoryId: z.number().int().positive().nullable(),
  walletId: z.number().int().positive(),
  toWalletId: z.number().int().positive().nullable().default(null),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().trim().min(1).max(160),
  note: z.string().max(400).optional().nullable(),
  idempotencyKey: z.string().trim().min(1).max(120).optional().nullable(),
});

export const txPatchSchema = txSchema.partial();

export const txQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  type: z.enum(['all', 'expense', 'income', 'transfer']).default('all'),
  categoryId: z.coerce.number().int().positive().optional(),
  walletId: z.coerce.number().int().positive().optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  search: z.string().max(120).optional(),
  sortBy: z.enum(['newest', 'oldest', 'amount_desc', 'amount_asc']).default('newest'),
});

export const budgetSchema = z.object({
  categoryId: z.number().int().positive(),
  limitAmount: z.number().int().positive(),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  currency: z.enum(['UZS', 'USD', 'EUR']).optional(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(['expense', 'income']),
  icon: z.string().trim().min(1).max(40),
  color: z.string().trim().min(4).max(20),
});

export const walletSchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(['cash', 'bank_card', 'savings', 'other']),
  currency: z.enum(['UZS', 'USD', 'EUR']).default('UZS'),
  initialBalance: z.number().int(),
  color: z.string().trim().min(4).max(20),
  icon: z.string().trim().min(1).max(40),
});

export const goalSchema = z.object({
  name: z.string().trim().min(1).max(80),
  targetAmount: z.number().int().positive(),
  currentAmount: z.number().int().min(0).default(0),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  color: z.string().trim().min(4).max(20),
  isCompleted: z.boolean().optional(),
});

export const contributionSchema = z.object({
  walletId: z.number().int().positive(),
  amount: z.number().int().positive(),
  type: z.enum(['deposit', 'withdraw']),
  note: z.string().max(240).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const subscriptionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  amount: z.number().int().positive(),
  currency: z.enum(['UZS', 'USD', 'EUR']).default('UZS'),
  frequency: z.enum(['weekly', 'monthly', 'quarterly', 'yearly']),
  nextPaymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  categoryId: z.number().int().positive().nullable(),
  walletId: z.number().int().positive(),
  isActive: z.boolean().default(true),
  lastPaidDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
});

export const exchangeRateSchema = z.object({
  fromCurrency: z.enum(['UZS', 'USD', 'EUR']),
  toCurrency: z.enum(['UZS', 'USD', 'EUR']),
  rate: z.number().positive(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const profileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  avatarUrl: z.string().max(150_000).nullable().optional(),
  currency: z.enum(['UZS', 'USD', 'EUR']).optional(),
  language: z.enum(['en', 'uz', 'ru']).optional(),
  dateFormat: z.enum(['DD.MM.YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY']).optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
});

export function parsePositiveIntId(raw: string | undefined): number | null {
  if (!raw || !/^[1-9]\d*$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  return n;
}

export function validateTransferShape(data: {
  type?: 'expense' | 'income' | 'transfer';
  walletId?: number;
  toWalletId?: number | null;
}): string | null {
  if (data.type === 'transfer') {
    if (!data.toWalletId) {
      return 'Transfer requires a destination wallet.';
    }
    if (data.walletId && data.toWalletId === data.walletId) {
      return 'Transfer requires distinct source and destination wallets.';
    }
  }
  return null;
}

export interface ApiAppDependencies {
  authMiddleware?: RequestHandler;
  deleteFirebaseUser?: (uid: string) => Promise<void>;
  repo?: typeof defaultRepo;
}

function handleRouteError(res: express.Response, error: unknown, fallbackMsg: string) {
  if (error instanceof ValidationError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof NotFoundError) {
    res.status(404).json({ error: error.message });
    return;
  }
  if (error instanceof ConflictError) {
    res.status(409).json({ error: error.message });
    return;
  }
  if (error instanceof AccountDeletedError) {
    res.status(410).json({ error: error.message, accountDeleted: true });
    return;
  }
  console.error(`${fallbackMsg}:`, error);
  res.status(500).json({ error: fallbackMsg });
}

export function createApiApp(deps: ApiAppDependencies = {}) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const auth = deps.authMiddleware ?? requireAuth;
  const repo = deps.repo ?? defaultRepo;
  const deleteFirebaseUser =
    deps.deleteFirebaseUser ?? ((uid: string) => adminAuth.deleteUser(uid));

  async function resolveUser(req: AuthRequest, preferredName?: string) {
    const uid = req.user!.uid;
    const email = req.user!.email ?? `${uid}@moneyflow.local`;
    const tokenName = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    const name = preferredName?.trim() || tokenName;
    return repo.getOrCreateUser(uid, email, name);
  }

  function requireValidIdParam(req: express.Request, res: express.Response): number | null {
    const id = parsePositiveIntId(req.params.id);
    if (id === null) {
      res.status(400).json({ error: 'Invalid numeric ID parameter.' });
      return null;
    }
    return id;
  }

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const isAdminEmail = (email?: string | null) => {
    const adminEmail = (process.env['ADMIN_EMAIL'] || 'kiyotasakiayanakoji@gmail.com')
      .trim()
      .toLowerCase();
    return Boolean(email && email.trim().toLowerCase() === adminEmail);
  };

  app.get('/api/bootstrap', auth, async (req: AuthRequest, res) => {
    try {
      const headerName = req.headers['x-profile-name'];
      const preferredName = typeof headerName === 'string' ? headerName.slice(0, 80) : undefined;
      const user = await resolveUser(req, preferredName);
      const workspace = await repo.getUserWorkspace(user.id);
      res.json({
        ...workspace,
        isAdmin: isAdminEmail(req.user?.email ?? user.email),
      });
    } catch (error) {
      handleRouteError(res, error, 'Unable to load workspace');
    }
  });

  app.post('/api/bootstrap', auth, async (req: AuthRequest, res) => {
    try {
      const preferredName =
        typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : undefined;
      const user = await resolveUser(req, preferredName);
      const workspace = await repo.getUserWorkspace(user.id);
      res.json({
        ...workspace,
        isAdmin: isAdminEmail(req.user?.email ?? user.email),
      });
    } catch (error) {
      handleRouteError(res, error, 'Unable to load workspace');
    }
  });

  app.patch('/api/profile', auth, async (req: AuthRequest, res) => {
    try {
      const parsed = profileSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid profile settings' });
        return;
      }
      const user = await resolveUser(req);
      const updated = await repo.updateUserProfile(user.id, parsed.data);
      res.json({ profile: updated });
    } catch (error) {
      handleRouteError(res, error, 'Unable to update profile');
    }
  });

  app.post('/api/clear-data', auth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      await repo.clearUserFinancialData(user.id);
      const workspace = await repo.getUserWorkspace(user.id);
      res.json(workspace);
    } catch (error) {
      handleRouteError(res, error, 'Unable to clear financial data');
    }
  });

  app.post('/api/seed-demo', auth, async (req: AuthRequest, res) => {
    try {
      if (!defaultRepo.isDemoDataEnabled()) {
        res.status(403).json({ error: 'Demo seeding is disabled in production mode.' });
        return;
      }
      const user = await resolveUser(req);
      await repo.clearUserFinancialData(user.id);
      await repo.seedUserDefaultsIfEmpty(user.id, true);
      const workspace = await repo.getUserWorkspace(user.id);
      res.json(workspace);
    } catch (error) {
      handleRouteError(res, error, 'Unable to restore demo data');
    }
  });

  app.delete('/api/account', auth, async (req: AuthRequest, res) => {
    try {
      await repo.deleteUserAccount(req.user!.uid, deleteFirebaseUser);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Unable to complete account deletion');
    }
  });

  app.get('/api/transactions', auth, async (req: AuthRequest, res) => {
    try {
      const parsed = txQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid transaction query parameters' });
        return;
      }
      const user = await resolveUser(req);
      const result = await repo.getTransactionsPaginated(user.id, parsed.data);
      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'Unable to query transactions');
    }
  });

  app.post('/api/transactions', auth, async (req: AuthRequest, res) => {
    try {
      const parsed = txSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid transaction payload' });
        return;
      }
      const transferErr = validateTransferShape(parsed.data);
      if (transferErr) {
        res.status(400).json({ error: transferErr });
        return;
      }
      const user = await resolveUser(req);
      const tx = await repo.createTransaction(user.id, parsed.data);
      res.status(201).json({ transaction: tx });
    } catch (error) {
      handleRouteError(res, error, 'Unable to save transaction');
    }
  });

  app.patch('/api/transactions/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const parsed = txPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid transaction update' });
        return;
      }
      const transferErr = validateTransferShape(parsed.data);
      if (transferErr) {
        res.status(400).json({ error: transferErr });
        return;
      }
      const user = await resolveUser(req);
      const updated = await repo.updateTransaction(user.id, id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Transaction not found' });
        return;
      }
      res.json({ transaction: updated });
    } catch (error) {
      handleRouteError(res, error, 'Unable to update transaction');
    }
  });

  app.delete('/api/transactions/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const user = await resolveUser(req);
      const deleted = await repo.deleteTransaction(user.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Transaction not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Unable to delete transaction');
    }
  });

  app.post('/api/budgets', auth, async (req: AuthRequest, res) => {
    try {
      const parsed = budgetSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid budget payload' });
        return;
      }
      const user = await resolveUser(req);
      const budget = await repo.createOrUpdateBudget(user.id, parsed.data);
      res.status(201).json({ budget });
    } catch (error) {
      handleRouteError(res, error, 'Unable to save budget');
    }
  });

  app.delete('/api/budgets/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const user = await resolveUser(req);
      const deleted = await repo.deleteBudget(user.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Budget not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Unable to delete budget');
    }
  });

  app.post('/api/categories', auth, async (req: AuthRequest, res) => {
    try {
      const parsed = categorySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid category payload' });
        return;
      }
      const user = await resolveUser(req);
      const category = await repo.createCategory(user.id, parsed.data);
      res.status(201).json({ category });
    } catch (error) {
      handleRouteError(res, error, 'Unable to create category');
    }
  });

  app.patch('/api/categories/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const parsed = categorySchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid category update' });
        return;
      }
      const user = await resolveUser(req);
      const updated = await repo.updateCategory(user.id, id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Category not found' });
        return;
      }
      res.json({ category: updated });
    } catch (error) {
      handleRouteError(res, error, 'Unable to update category');
    }
  });

  app.delete('/api/categories/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const user = await resolveUser(req);
      const result = await repo.deleteCategory(user.id, id);
      if (result.blocked) {
        res.status(409).json({ error: 'Category has existing transactions and cannot be deleted' });
        return;
      }
      if (!result.deleted) {
        res.status(404).json({ error: 'Category not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Unable to delete category');
    }
  });

  app.post('/api/wallets', auth, async (req: AuthRequest, res) => {
    try {
      const parsed = walletSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid wallet payload' });
        return;
      }
      const user = await resolveUser(req);
      const wallet = await repo.createWallet(user.id, parsed.data);
      res.status(201).json({ wallet });
    } catch (error) {
      handleRouteError(res, error, 'Unable to create wallet');
    }
  });

  app.patch('/api/wallets/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const parsed = walletSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid wallet update' });
        return;
      }
      const user = await resolveUser(req);
      const updated = await repo.updateWallet(user.id, id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Wallet not found' });
        return;
      }
      res.json({ wallet: updated });
    } catch (error) {
      handleRouteError(res, error, 'Unable to update wallet');
    }
  });

  app.delete('/api/wallets/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const user = await resolveUser(req);
      const deleted = await repo.deleteWallet(user.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Wallet not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Unable to delete wallet');
    }
  });

  app.post('/api/savings-goals', auth, async (req: AuthRequest, res) => {
    try {
      const parsed = goalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid savings goal payload' });
        return;
      }
      const user = await resolveUser(req);
      const goal = await repo.createSavingsGoal(user.id, parsed.data);
      res.status(201).json({ goal });
    } catch (error) {
      handleRouteError(res, error, 'Unable to create savings goal');
    }
  });

  app.patch('/api/savings-goals/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const parsed = goalSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid savings goal update' });
        return;
      }
      const user = await resolveUser(req);
      const updated = await repo.updateSavingsGoal(user.id, id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Savings goal not found' });
        return;
      }
      res.json({ goal: updated });
    } catch (error) {
      handleRouteError(res, error, 'Unable to update savings goal');
    }
  });

  app.delete('/api/savings-goals/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const user = await resolveUser(req);
      const deleted = await repo.deleteSavingsGoal(user.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Savings goal not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Unable to delete savings goal');
    }
  });

  app.post('/api/savings-goals/:id/contribute', auth, async (req: AuthRequest, res) => {
    try {
      const goalId = requireValidIdParam(req, res);
      if (goalId === null) return;

      const parsed = contributionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid contribution payload' });
        return;
      }
      const user = await resolveUser(req);
      const result = await repo.contributeToSavingsGoal(user.id, goalId, parsed.data);
      if (!result) {
        res.status(404).json({ error: 'Savings goal not found' });
        return;
      }
      res.status(201).json(result);
    } catch (error) {
      handleRouteError(res, error, 'Unable to process contribution');
    }
  });

  app.post('/api/subscriptions', auth, async (req: AuthRequest, res) => {
    try {
      const parsed = subscriptionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid subscription payload' });
        return;
      }
      const user = await resolveUser(req);
      const subscription = await repo.createSubscription(user.id, parsed.data);
      res.status(201).json({ subscription });
    } catch (error) {
      handleRouteError(res, error, 'Unable to create subscription');
    }
  });

  app.patch('/api/subscriptions/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const parsed = subscriptionSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid subscription update' });
        return;
      }
      const user = await resolveUser(req);
      const updated = await repo.updateSubscription(user.id, id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Subscription not found' });
        return;
      }
      res.json({ subscription: updated });
    } catch (error) {
      handleRouteError(res, error, 'Unable to update subscription');
    }
  });

  app.post('/api/subscriptions/:id/pay', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const idempotencyKey =
        typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()
          ? req.body.idempotencyKey.trim().slice(0, 120)
          : typeof req.headers['idempotency-key'] === 'string'
            ? req.headers['idempotency-key'].trim().slice(0, 120)
            : undefined;

      const user = await resolveUser(req);
      const result = await repo.paySubscription(user.id, id, idempotencyKey);
      if (!result) {
        res.status(404).json({ error: 'Subscription not found' });
        return;
      }
      res.status(result.deduplicated ? 200 : 201).json(result);
    } catch (error) {
      handleRouteError(res, error, 'Unable to record subscription payment');
    }
  });

  app.delete('/api/subscriptions/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const user = await resolveUser(req);
      const deleted = await repo.deleteSubscription(user.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Subscription not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Unable to delete subscription');
    }
  });

  app.get('/api/exchange-rates/live', async (_req, res) => {
    try {
      const response = await fetch('https://cbu.uz/uz/arkhiv-kursov-valyut/json/');
      if (!response.ok) {
        res.status(502).json({ error: 'Unable to fetch live CBU exchange rates' });
        return;
      }
      const rows = (await response.json()) as Array<{
        Ccy?: string;
        Rate?: string;
        Date?: string;
      }>;
      const usdRow = rows.find((r) => r.Ccy === 'USD');
      const eurRow = rows.find((r) => r.Ccy === 'EUR');
      const rates: Array<{ fromCurrency: 'USD' | 'EUR'; toCurrency: 'UZS'; rate: number }> = [];

      if (usdRow?.Rate && Number.isFinite(Number(usdRow.Rate))) {
        rates.push({ fromCurrency: 'USD', toCurrency: 'UZS', rate: Number(usdRow.Rate) });
      }
      if (eurRow?.Rate && Number.isFinite(Number(eurRow.Rate))) {
        rates.push({ fromCurrency: 'EUR', toCurrency: 'UZS', rate: Number(eurRow.Rate) });
      }

      const today = new Date().toISOString().slice(0, 10);
      res.json({ source: 'CBU', date: today, rates });
    } catch (error) {
      console.error('Live CBU rate fetch error:', error);
      res.status(502).json({ error: 'Unable to reach CBU exchange rate service' });
    }
  });

  app.post('/api/exchange-rates', auth, async (req: AuthRequest, res) => {
    try {
      const parsed = exchangeRateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid exchange rate payload' });
        return;
      }
      const user = await resolveUser(req);
      const exchangeRate = await repo.createExchangeRate(user.id, parsed.data);
      res.status(201).json({ exchangeRate });
    } catch (error) {
      handleRouteError(res, error, 'Unable to save exchange rate');
    }
  });

  app.delete('/api/exchange-rates/:id', auth, async (req: AuthRequest, res) => {
    try {
      const id = requireValidIdParam(req, res);
      if (id === null) return;

      const user = await resolveUser(req);
      const deleted = await repo.deleteExchangeRate(user.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Exchange rate not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Unable to delete exchange rate');
    }
  });

  app.get('/api/admin/overview', auth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      if (!isAdminEmail(req.user?.email ?? user.email)) {
        res.status(403).json({ error: 'Forbidden: Admin access required' });
        return;
      }
      const overview = await repo.getAdminOverview();
      res.json(overview);
    } catch (error) {
      handleRouteError(res, error, 'Unable to load admin overview');
    }
  });

  app.delete('/api/admin/users/:id', auth, async (req: AuthRequest, res) => {
    try {
      const currentUser = await resolveUser(req);
      if (!isAdminEmail(req.user?.email ?? currentUser.email)) {
        res.status(403).json({ error: 'Forbidden: Admin access required' });
        return;
      }
      const targetId = requireValidIdParam(req, res);
      if (targetId === null) return;
      if (targetId === currentUser.id) {
        res.status(400).json({ error: 'Cannot delete your own admin account from here' });
        return;
      }

      const deleted = await repo.adminDeleteUserById(targetId, async (uid) => {
        try {
          await deleteFirebaseUser(uid);
        } catch (err) {
          console.warn('Could not delete Firebase auth user during admin delete:', err);
        }
      });
      if (!deleted) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      res.json({ deleted: true, id: deleted.id });
    } catch (error) {
      handleRouteError(res, error, 'Unable to delete user');
    }
  });

  return app;
}
