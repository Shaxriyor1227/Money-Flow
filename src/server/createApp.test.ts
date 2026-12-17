import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { RequestHandler } from 'express';
import { createApiApp } from './createApp.ts';
import {
  AccountDeletedError,
  isDemoDataEnabled,
  NotFoundError,
  ValidationError,
} from '../db/repository.ts';
import type * as repoType from '../db/repository.ts';

async function withTestServer(
  repoOverrides: Partial<typeof repoType>,
  deleteFirebaseUser: (uid: string) => Promise<void> = async () => {},
  run: (baseUrl: string) => Promise<void>,
) {
  const fakeAuth: RequestHandler = (req, _res, next) => {
    (req as { user?: { uid: string; email: string; name?: string } }).user = {
      uid: 'uid-test-user',
      email: 'shaxriyor@moneyflow.uz',
      name: "Ro'zmamatov Shaxriyor",
    };
    next();
  };

  const baseRepo = {
    getOrCreateUser: async (uid: string, email: string, name?: string) => ({
      id: 42,
      uid,
      email,
      name: name ?? 'Test User',
      avatarUrl: '/avatar.jpg',
      currency: 'UZS',
      language: 'en',
      dateFormat: 'DD.MM.YYYY',
      timezone: 'Asia/Tashkent',
      theme: 'light',
      createdAt: new Date(),
    }),
    getUserWorkspace: async () => ({
      profile: {
        id: 42,
        uid: 'uid-test-user',
        email: 'shaxriyor@moneyflow.uz',
        name: "Ro'zmamatov Shaxriyor",
        avatarUrl: '/avatar.jpg',
        currency: 'UZS',
        language: 'en',
        dateFormat: 'DD.MM.YYYY',
        timezone: 'Asia/Tashkent',
        theme: 'light',
      },
      wallets: [],
      categories: [],
      transactions: [],
      budgets: [],
      savingsGoals: [],
      savingsContributions: [],
      subscriptions: [],
      exchangeRates: [],
    }),
    ...repoOverrides,
  } as unknown as typeof repoType;

  const app = createApiApp({
    authMiddleware: fakeAuth,
    repo: baseRepo,
    deleteFirebaseUser,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

test('route parameter validation rejects non-positive or malformed IDs with 400', async () => {
  await withTestServer({}, undefined, async (baseUrl) => {
    for (const badId of ['0', '-5', 'abc', '12.5']) {
      const res = await fetch(`${baseUrl}/api/transactions/${badId}`, {
        method: 'DELETE',
      });
      assert.equal(res.status, 400, `Expected 400 for id=${badId}`);
    }
  });
});

test('POST and PATCH /api/transactions enforce transfer destination and distinct wallet parity', async () => {
  await withTestServer(
    {
      createTransaction: async () => {
        throw new Error('Should not reach repository on invalid transfer shape');
      },
      updateTransaction: async () => {
        throw new Error('Should not reach repository on invalid transfer patch');
      },
    },
    undefined,
    async (baseUrl) => {
      const missingTo = await fetch(`${baseUrl}/api/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'transfer',
          amount: 100000,
          currency: 'UZS',
          categoryId: null,
          walletId: 1,
          toWalletId: null,
          date: '2026-12-16',
          description: 'Transfer test',
        }),
      });
      assert.equal(missingTo.status, 400);

      const sameWalletPatch = await fetch(`${baseUrl}/api/transactions/5`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'transfer',
          walletId: 2,
          toWalletId: 2,
        }),
      });
      assert.equal(sameWalletPatch.status, 400);
    },
  );
});

test('foreign wallet or category ownership violation returns 404 without generic 500 leak', async () => {
  await withTestServer(
    {
      createTransaction: async () => {
        throw new NotFoundError('Referenced wallet was not found.');
      },
    },
    undefined,
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'expense',
          amount: 50000,
          currency: 'UZS',
          categoryId: 1,
          walletId: 9999,
          toWalletId: null,
          date: '2026-12-16',
          description: 'Foreign wallet test',
        }),
      });
      assert.equal(res.status, 404);
      const body = (await res.json()) as { error: string };
      assert.equal(body.error, 'Referenced wallet was not found.');
    },
  );
});

test('savings over-withdrawal returns 400', async () => {
  await withTestServer(
    {
      contributeToSavingsGoal: async () => {
        throw new ValidationError('Cannot withdraw more than the savings jar currently holds.');
      },
    },
    undefined,
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/savings-goals/3/contribute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          walletId: 1,
          amount: 9999999,
          type: 'withdraw',
          date: '2026-12-16',
        }),
      });
      assert.equal(res.status, 400);
    },
  );
});

test('subscription pay supports idempotency deduplication and rejects paused subscriptions', async () => {
  const seenKeys = new Set<string>();
  await withTestServer(
    {
      paySubscription: async (_userId, subId, key) => {
        if (subId === 9) {
          throw new ValidationError('Paused subscriptions cannot be marked paid until resumed.');
        }
        const dedup = Boolean(key && seenKeys.has(key));
        if (key) seenKeys.add(key);
        return {
          subscription: { id: subId } as never,
          transaction: { id: 101 } as never,
          deduplicated: dedup,
        };
      },
    },
    undefined,
    async (baseUrl) => {
      const first = await fetch(`${baseUrl}/api/subscriptions/2/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: 'sub-2-key-1' }),
      });
      assert.equal(first.status, 201);

      const second = await fetch(`${baseUrl}/api/subscriptions/2/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: 'sub-2-key-1' }),
      });
      assert.equal(second.status, 200);

      const paused = await fetch(`${baseUrl}/api/subscriptions/9/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: 'sub-9-key-1' }),
      });
      assert.equal(paused.status, 400);
    },
  );
});

test('account deletion tombstone blocks resurrection on subsequent bootstrap and handles Firebase delete failure', async () => {
  let tombstoned = false;
  let firebaseShouldFail = false;

  await withTestServer(
    {
      getOrCreateUser: async (uid, email, name) => {
        if (tombstoned) {
          throw new AccountDeletedError('This account has been permanently deleted.');
        }
        return {
          id: 42,
          uid,
          email,
          name: name ?? 'User',
          avatarUrl: '/avatar.jpg',
          currency: 'UZS',
          language: 'en',
          dateFormat: 'DD.MM.YYYY',
          timezone: 'Asia/Tashkent',
          theme: 'light',
          createdAt: new Date(),
        };
      },
      deleteUserAccount: async (_uid, deleteFirebaseUserFn) => {
        await deleteFirebaseUserFn('uid-test-user');
        tombstoned = true;
      },
    },
    async () => {
      if (firebaseShouldFail) {
        throw new Error('Firebase unavailable');
      }
    },
    async (baseUrl) => {
      // Simulate Firebase delete failure -> endpoint fails cleanly
      firebaseShouldFail = true;
      const failedDelete = await fetch(`${baseUrl}/api/account`, { method: 'DELETE' });
      assert.equal(failedDelete.status, 500);
      assert.equal(tombstoned, false);

      // Now succeed
      firebaseShouldFail = false;
      const okDelete = await fetch(`${baseUrl}/api/account`, { method: 'DELETE' });
      assert.equal(okDelete.status, 200);

      // Subsequent bootstrap returns 410 tombstone error
      const bootstrap = await fetch(`${baseUrl}/api/bootstrap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(bootstrap.status, 410);
      const data = (await bootstrap.json()) as { accountDeleted?: boolean };
      assert.equal(data.accountDeleted, true);
    },
  );
});

test('DEMO_DATA_ENABLED defaults to false and POST /api/seed-demo returns 403 when disabled', async () => {
  const prev = process.env.DEMO_DATA_ENABLED;
  delete process.env.DEMO_DATA_ENABLED;
  try {
    assert.equal(isDemoDataEnabled(), false);

    await withTestServer({}, undefined, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/seed-demo`, { method: 'POST' });
      assert.equal(res.status, 403);
      const body = (await res.json()) as { error: string };
      assert.ok(body.error.toLowerCase().includes('disabled'));
    });
  } finally {
    if (prev !== undefined) process.env.DEMO_DATA_ENABLED = prev;
  }
});

test('GET /api/transactions validates query params, scopes by userId, and returns paginated slice', async () => {
  let capturedUserId: number | null = null;
  let capturedOpts: Record<string, unknown> | null = null;

  await withTestServer(
    {
      getTransactionsPaginated: async (userId, opts = {}) => {
        capturedUserId = userId;
        capturedOpts = opts as unknown as Record<string, unknown>;
        return {
          items: [
            {
              id: 7,
              userId,
              type: 'expense',
              amount: 45000,
              currency: 'UZS',
              categoryId: 1,
              walletId: 1,
              toWalletId: null,
              date: '2026-12-16',
              description: 'Coffee',
              note: null,
              idempotencyKey: null,
              appliedRate: null,
              baseCurrency: null,
              rateEffectiveDate: null,
            } as never,
          ],
          total: 1,
          page: opts.page ?? 1,
          pageSize: opts.pageSize ?? 25,
          totalPages: 1,
        };
      },
    },
    undefined,
    async (baseUrl) => {
      const res = await fetch(
        `${baseUrl}/api/transactions?page=2&pageSize=10&type=expense&search=Coffee&sortBy=amount_desc`,
      );
      assert.equal(res.status, 200);
      const payload = (await res.json()) as {
        items: Array<{ id: number }>;
        total: number;
        page: number;
        pageSize: number;
      };
      assert.equal(capturedUserId, 42);
      assert.equal(capturedOpts?.page, 2);
      assert.equal(capturedOpts?.pageSize, 10);
      assert.equal(capturedOpts?.type, 'expense');
      assert.equal(capturedOpts?.search, 'Coffee');
      assert.equal(capturedOpts?.sortBy, 'amount_desc');
      assert.equal(payload.items.length, 1);
      assert.equal(payload.total, 1);

      const badRes = await fetch(`${baseUrl}/api/transactions?pageSize=999&sortBy=hack`);
      assert.equal(badRes.status, 400);
    },
  );
});

test('clean user bootstrap returns empty financial records and preserves strict isolation', async () => {
  await withTestServer({}, undefined, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/bootstrap`);
    assert.equal(res.status, 200);
    const workspace = (await res.json()) as {
      wallets: unknown[];
      transactions: unknown[];
      budgets: unknown[];
      savingsGoals: unknown[];
      subscriptions: unknown[];
    };
    assert.equal(workspace.wallets.length, 0);
    assert.equal(workspace.transactions.length, 0);
    assert.equal(workspace.budgets.length, 0);
    assert.equal(workspace.savingsGoals.length, 0);
    assert.equal(workspace.subscriptions.length, 0);
  });
});
