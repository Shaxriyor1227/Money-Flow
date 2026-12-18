import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  auth,
  authFetch,
  consumePendingProfileName,
  logOut,
} from '../lib/firebase';
import {
  createCleanEmptyFinanceState,
  createDemoFinanceState,
  DEMO_AVATAR_URL,
  getCurrentMonthKey,
} from '../data/demoData';
import {
  advanceSubscriptionDate,
  getLocalDateString,
} from '../utils/finance';
import { t } from '../utils/i18n';
import type {
  AppPage,
  Budget,
  Category,
  ContributionType,
  ExchangeRate,
  FinanceState,
  LanguageCode,
  SavingsGoal,
  Subscription,
  ThemePreference,
  Transaction,
  TransactionType,
  UserProfile,
  Wallet,
} from '../types/finance';

const DEMO_STORAGE_KEY = 'moneyflow_state_v1';
const CLEAN_STORAGE_KEY = 'moneyflow_guest_clean_v2';

export function isDemoFeatureEnabled(): boolean {
  return import.meta.env.VITE_DEMO_DATA_ENABLED === 'true';
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

export interface PaginatedTransactionsQuery {
  page: number;
  pageSize: number;
  type?: 'all' | TransactionType;
  categoryId?: string;
  walletId?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  sortBy?: 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';
}

export interface PaginatedTransactionsResult {
  items: Transaction[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface FinanceDataContextValue {
  state: FinanceState;
  isLoading: boolean;
  loadError: string | null;
  firebaseUser: FirebaseUser | null;
  isAdmin: boolean;
  isDemoMode: boolean;
  isDemoFeatureEnabled: boolean;
  transactionsVersion: number;
}

export interface FinanceUiContextValue {
  activePage: AppPage;
  selectedMonth: string;
  globalSearch: string;
  authModalOpen: boolean;
  toasts: ToastMessage[];
}

export interface FinanceActionsContextValue {
  setActivePage: (page: AppPage) => void;
  setSelectedMonth: (month: string) => void;
  setGlobalSearch: (q: string) => void;
  setAuthModalOpen: (open: boolean) => void;
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  retryWorkspace: () => Promise<void>;
  fetchTransactionsPage: (
    query: PaginatedTransactionsQuery,
  ) => Promise<PaginatedTransactionsResult>;
  addTransaction: (payload: Omit<Transaction, 'id'>) => Promise<void>;
  updateTransaction: (id: number, payload: Partial<Transaction>) => Promise<void>;
  deleteTransaction: (id: number) => Promise<void>;
  saveBudget: (payload: Omit<Budget, 'id'>) => Promise<void>;
  deleteBudget: (id: number) => Promise<void>;
  addCategory: (payload: Omit<Category, 'id'>) => Promise<void>;
  updateCategory: (id: number, payload: Partial<Category>) => Promise<void>;
  deleteCategory: (id: number) => Promise<boolean>;
  addWallet: (payload: Omit<Wallet, 'id'>) => Promise<void>;
  updateWallet: (id: number, payload: Partial<Wallet>) => Promise<void>;
  deleteWallet: (id: number) => Promise<void>;
  addSavingsGoal: (payload: Omit<SavingsGoal, 'id' | 'isCompleted'>) => Promise<void>;
  updateSavingsGoal: (id: number, payload: Partial<SavingsGoal>) => Promise<void>;
  deleteSavingsGoal: (id: number) => Promise<void>;
  contributeToGoal: (
    goalId: number,
    payload: {
      walletId: number;
      amount: number;
      type: ContributionType;
      note?: string;
      date: string;
    },
  ) => Promise<void>;
  addSubscription: (payload: Omit<Subscription, 'id'>) => Promise<void>;
  updateSubscription: (id: number, payload: Partial<Subscription>) => Promise<void>;
  deleteSubscription: (id: number) => Promise<void>;
  markSubscriptionPaid: (sub: Subscription) => Promise<void>;
  addExchangeRate: (payload: Omit<ExchangeRate, 'id'>) => Promise<void>;
  deleteExchangeRate: (id: number) => Promise<void>;
  updateProfile: (payload: Partial<UserProfile>) => Promise<void>;
  setTheme: (theme: ThemePreference) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearDemoData: () => Promise<void>;
  restoreDemoData: () => Promise<void>;
  signOutUser: () => Promise<void>;
  deleteUserAccount: () => Promise<void>;
}

const FinanceDataContext = createContext<FinanceDataContextValue | null>(null);
const FinanceUiContext = createContext<FinanceUiContextValue | null>(null);
const FinanceActionsContext = createContext<FinanceActionsContextValue | null>(null);

function normalizeSavedState(parsed: FinanceState): FinanceState {
  const legacyAvatar = '/src/assets/images/moneyflow_user_avatar_1797433854200.jpg';
  const isLegacyDemoProfile =
    parsed.profile?.name === 'Madina Karimova' ||
    parsed.profile?.email === 'madina.karimova@moneyflow.uz' ||
    parsed.profile?.avatarUrl === legacyAvatar;
  if (isLegacyDemoProfile) {
    parsed.profile = {
      ...parsed.profile,
      name:
        parsed.profile.name === 'Madina Karimova'
          ? "Ro'zmamatov Shaxriyor"
          : parsed.profile.name,
      email:
        parsed.profile.email === 'madina.karimova@moneyflow.uz'
          ? 'shaxriyor.rozmamatov@moneyflow.uz'
          : parsed.profile.email,
      avatarUrl:
        parsed.profile.avatarUrl === legacyAvatar
          ? DEMO_AVATAR_URL
          : parsed.profile.avatarUrl,
    };
  }
  return {
    ...parsed,
    exchangeRates: Array.isArray(parsed.exchangeRates) ? parsed.exchangeRates : [],
    subscriptions: Array.isArray(parsed.subscriptions)
      ? parsed.subscriptions.map((s) => ({
          ...s,
          currency: s.currency ?? parsed.profile?.currency ?? 'UZS',
        }))
      : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
  };
}

function loadGuestFinanceState(demoEnabled: boolean): FinanceState {
  const storageKey = demoEnabled ? DEMO_STORAGE_KEY : CLEAN_STORAGE_KEY;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as FinanceState;
      if (parsed && Array.isArray(parsed.wallets) && Array.isArray(parsed.transactions)) {
        return normalizeSavedState(parsed);
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return demoEnabled ? createDemoFinanceState() : createCleanEmptyFinanceState();
}

function nextLocalId(items: Array<{ id: number }>): number {
  let max = 0;
  for (let i = 0; i < items.length; i++) {
    if (items[i].id > max) max = items[i].id;
  }
  return max + 1;
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    if (body?.error) return body.error;
  } catch {
    // Ignore non-JSON errors
  }
  return fallback;
}

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const demoFeatureEnabled = isDemoFeatureEnabled();

  const [state, setState] = useState<FinanceState>(() =>
    loadGuestFinanceState(demoFeatureEnabled),
  );
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getCurrentMonthKey(new Date(), 'Asia/Tashkent'),
  );
  const [globalSearch, setGlobalSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [transactionsVersion, setTransactionsVersion] = useState(0);
  const [serverIsAdmin, setServerIsAdmin] = useState(false);

  const payingSubIdsRef = useRef<Set<number>>(new Set());
  const bootstrapSeqRef = useRef(0);
  const activeUidRef = useRef<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  const isDemoMode = firebaseUser === null;
  const isDemoModeRef = useRef(isDemoMode);
  isDemoModeRef.current = isDemoMode;

  const firebaseUserRef = useRef(firebaseUser);
  firebaseUserRef.current = firebaseUser;

  const langRef = useRef<LanguageCode>(state.profile.language);
  langRef.current = state.profile.language;

  const bumpTransactionsVersion = useCallback(() => {
    setTransactionsVersion((v) => v + 1);
  }, []);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Persist local guest workspace strictly in its isolated storage key
  useEffect(() => {
    if (isDemoMode) {
      try {
        const key = demoFeatureEnabled ? DEMO_STORAGE_KEY : CLEAN_STORAGE_KEY;
        localStorage.setItem(key, JSON.stringify(state));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [state, isDemoMode, demoFeatureEnabled]);

  // Apply light / dark theme cleanly to <html>
  useEffect(() => {
    const pref = state.profile.theme;
    const apply = (dark: boolean) => {
      document.documentElement.classList.toggle('dark', dark);
    };
    if (pref === 'dark') {
      apply(true);
      return;
    }
    if (pref === 'light') {
      apply(false);
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    apply(mq.matches);
    const handler = (e: MediaQueryListEvent) => apply(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [state.profile.theme]);

  const bootstrapCloudUser = useCallback(
    async (user: FirebaseUser) => {
      const seq = ++bootstrapSeqRef.current;
      setIsLoading(true);
      setLoadError(null);
      try {
        const pendingName = consumePendingProfileName();
        const preferredName = pendingName || user.displayName || undefined;
        const res = await authFetch('/api/bootstrap', {
          method: 'POST',
          body: JSON.stringify(preferredName ? { name: preferredName } : {}),
        });
        if (seq !== bootstrapSeqRef.current) return;

        if (res.status === 410) {
          await logOut();
          pushToast(t(langRef.current, 'toastAccountDeletedBlocked'), 'error');
          return;
        }
        if (!res.ok) {
          throw new Error(await readErrorMessage(res, 'Failed to load cloud workspace'));
        }
        const data = await res.json();
        if (seq !== bootstrapSeqRef.current) return;

        setState({
          ...createCleanEmptyFinanceState(),
          ...data,
          wallets: Array.isArray(data.wallets) ? data.wallets : [],
          categories: Array.isArray(data.categories) ? data.categories : [],
          transactions: Array.isArray(data.transactions) ? data.transactions : [],
          budgets: Array.isArray(data.budgets) ? data.budgets : [],
          savingsGoals: Array.isArray(data.savingsGoals) ? data.savingsGoals : [],
          savingsContributions: Array.isArray(data.savingsContributions)
            ? data.savingsContributions
            : [],
          subscriptions: Array.isArray(data.subscriptions) ? data.subscriptions : [],
          exchangeRates: Array.isArray(data.exchangeRates) ? data.exchangeRates : [],
          profile: {
            ...data.profile,
            avatarUrl:
              data.profile?.avatarUrl &&
              data.profile.avatarUrl !== '/src/assets/images/shaxriyor_profile_avatar_1797477241233.jpg'
                ? data.profile.avatarUrl
                : user.photoURL || DEMO_AVATAR_URL,
          },
          notifications: [],
        });
        setLoadError(null);
        setServerIsAdmin(Boolean(data.isAdmin));
        setAuthModalOpen(false);
        bumpTransactionsVersion();
      } catch (error) {
        if (seq !== bootstrapSeqRef.current) return;
        console.error(error);
        const msg =
          error instanceof Error ? error.message : t(langRef.current, 'toastCloudSyncError');
        setLoadError(msg);
        pushToast(t(langRef.current, 'toastCloudSyncError'), 'error');
      } finally {
        if (seq === bootstrapSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [bumpTransactionsVersion, pushToast],
  );

  // Listen to Firebase auth & strictly isolate account workspaces
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      const nextUid = user?.uid ?? null;
      const switchedAccount = activeUidRef.current !== nextUid;
      activeUidRef.current = nextUid;
      setFirebaseUser(user);

      if (switchedAccount) {
        setGlobalSearch('');
        setLoadError(null);
        setSelectedMonth(getCurrentMonthKey(new Date(), 'Asia/Tashkent'));
      }

      if (!user) {
        bootstrapSeqRef.current += 1;
        setIsLoading(false);
        setServerIsAdmin(false);
        setState(loadGuestFinanceState(demoFeatureEnabled));
        bumpTransactionsVersion();
        return;
      }

      if (switchedAccount) {
        // Clear previous user's state immediately while cloud workspace loads
        setState(
          createCleanEmptyFinanceState({
            uid: user.uid,
            email: user.email ?? '',
            name: user.displayName ?? "Ro'zmamatov Shaxriyor",
            avatarUrl: user.photoURL ?? DEMO_AVATAR_URL,
          }),
        );
      }
      await bootstrapCloudUser(user);
    });
    return () => unsub();
  }, [bootstrapCloudUser, bumpTransactionsVersion, demoFeatureEnabled]);

  const retryWorkspace = useCallback(async () => {
    const user = firebaseUserRef.current;
    if (!user) {
      setLoadError(null);
      return;
    }
    await bootstrapCloudUser(user);
  }, [bootstrapCloudUser]);

  const fetchTransactionsPage = useCallback(
    async (query: PaginatedTransactionsQuery): Promise<PaginatedTransactionsResult> => {
      const params = new URLSearchParams();
      params.set('page', String(query.page));
      params.set('pageSize', String(query.pageSize));
      if (query.type && query.type !== 'all') params.set('type', query.type);
      if (query.categoryId && query.categoryId !== 'all') params.set('categoryId', query.categoryId);
      if (query.walletId && query.walletId !== 'all') params.set('walletId', query.walletId);
      if (query.dateFrom) params.set('dateFrom', query.dateFrom);
      if (query.dateTo) params.set('dateTo', query.dateTo);
      if (query.search?.trim()) params.set('search', query.search.trim());
      if (query.sortBy) params.set('sortBy', query.sortBy);

      const res = await authFetch(`/api/transactions?${params.toString()}`);
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not load transactions'));
      }
      return (await res.json()) as PaginatedTransactionsResult;
    },
    [],
  );

  const addTransaction = useCallback(
    async (payload: Omit<Transaction, 'id'>) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          transactions: [{ ...payload, id: nextLocalId(prev.transactions) }, ...prev.transactions],
        }));
        bumpTransactionsVersion();
        pushToast(t(langRef.current, 'toastTxAdded'));
        return;
      }
      const res = await authFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not save transaction'));
      }
      const { transaction } = await res.json();
      setState((prev) => ({ ...prev, transactions: [transaction, ...prev.transactions] }));
      bumpTransactionsVersion();
      pushToast(t(langRef.current, 'toastTxSaved'));
    },
    [bumpTransactionsVersion, pushToast],
  );

  const updateTransaction = useCallback(
    async (id: number, payload: Partial<Transaction>) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          transactions: prev.transactions.map((tx) => (tx.id === id ? { ...tx, ...payload } : tx)),
        }));
        bumpTransactionsVersion();
        pushToast(t(langRef.current, 'toastTxUpdated'));
        return;
      }
      const res = await authFetch(`/api/transactions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not update transaction'));
      }
      const { transaction } = await res.json();
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) => (tx.id === id ? transaction : tx)),
      }));
      bumpTransactionsVersion();
      pushToast(t(langRef.current, 'toastTxUpdated'));
    },
    [bumpTransactionsVersion, pushToast],
  );

  const deleteTransaction = useCallback(
    async (id: number) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          transactions: prev.transactions.filter((tx) => tx.id !== id),
        }));
        bumpTransactionsVersion();
        pushToast(t(langRef.current, 'toastTxRemoved'));
        return;
      }
      const res = await authFetch(`/api/transactions/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const msg = await readErrorMessage(res, 'Could not delete transaction');
        pushToast(msg, 'error');
        throw new Error(msg);
      }
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((tx) => tx.id !== id),
      }));
      bumpTransactionsVersion();
      pushToast(t(langRef.current, 'toastTxRemoved'));
    },
    [bumpTransactionsVersion, pushToast],
  );

  const saveBudget = useCallback(
    async (payload: Omit<Budget, 'id'>) => {
      if (isDemoModeRef.current) {
        setState((prev) => {
          const existing = prev.budgets.find(
            (b) => b.categoryId === payload.categoryId && b.month === payload.month,
          );
          if (existing) {
            return {
              ...prev,
              budgets: prev.budgets.map((b) =>
                b.id === existing.id
                  ? {
                      ...b,
                      limitAmount: payload.limitAmount,
                      currency: payload.currency ?? b.currency,
                    }
                  : b,
              ),
            };
          }
          return {
            ...prev,
            budgets: [...prev.budgets, { ...payload, id: nextLocalId(prev.budgets) }],
          };
        });
        pushToast(t(langRef.current, 'toastBudgetSaved'));
        return;
      }
      const res = await authFetch('/api/budgets', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not save budget'));
      }
      const { budget } = await res.json();
      setState((prev) => {
        const exists = prev.budgets.some((b) => b.id === budget.id);
        return {
          ...prev,
          budgets: exists
            ? prev.budgets.map((b) => (b.id === budget.id ? budget : b))
            : [...prev.budgets, budget],
        };
      });
      pushToast(t(langRef.current, 'toastBudgetSaved'));
    },
    [pushToast],
  );

  const deleteBudget = useCallback(
    async (id: number) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({ ...prev, budgets: prev.budgets.filter((b) => b.id !== id) }));
        pushToast(t(langRef.current, 'toastBudgetDeleted'));
        return;
      }
      const res = await authFetch(`/api/budgets/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const msg = await readErrorMessage(res, 'Could not delete budget');
        pushToast(msg, 'error');
        throw new Error(msg);
      }
      setState((prev) => ({ ...prev, budgets: prev.budgets.filter((b) => b.id !== id) }));
      pushToast(t(langRef.current, 'toastBudgetDeleted'));
    },
    [pushToast],
  );

  const addCategory = useCallback(
    async (payload: Omit<Category, 'id'>) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          categories: [...prev.categories, { ...payload, id: nextLocalId(prev.categories) }],
        }));
        pushToast(t(langRef.current, 'toastCategoryAdded'));
        return;
      }
      const res = await authFetch('/api/categories', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not create category'));
      }
      const { category } = await res.json();
      setState((prev) => ({ ...prev, categories: [...prev.categories, category] }));
      pushToast(t(langRef.current, 'toastCategoryAdded'));
    },
    [pushToast],
  );

  const updateCategory = useCallback(
    async (id: number, payload: Partial<Category>) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          categories: prev.categories.map((c) => (c.id === id ? { ...c, ...payload } : c)),
        }));
        bumpTransactionsVersion();
        pushToast(t(langRef.current, 'toastCategoryUpdated'));
        return;
      }
      const res = await authFetch(`/api/categories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not update category'));
      }
      const { category } = await res.json();
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === id ? category : c)),
      }));
      bumpTransactionsVersion();
      pushToast(t(langRef.current, 'toastCategoryUpdated'));
    },
    [bumpTransactionsVersion, pushToast],
  );

  const deleteCategory = useCallback(
    async (id: number): Promise<boolean> => {
      const hasLinked = stateRef.current.transactions.some((tx) => tx.categoryId === id);
      if (hasLinked) {
        pushToast(t(langRef.current, 'toastCategoryInUse'), 'error');
        return false;
      }
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          categories: prev.categories.filter((c) => c.id !== id),
          budgets: prev.budgets.filter((b) => b.categoryId !== id),
        }));
        pushToast(t(langRef.current, 'toastCategoryRemoved'));
        return true;
      }
      const res = await authFetch(`/api/categories/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const msg = await readErrorMessage(res, 'Unable to delete category');
        pushToast(msg, 'error');
        return false;
      }
      setState((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
        budgets: prev.budgets.filter((b) => b.categoryId !== id),
      }));
      pushToast(t(langRef.current, 'toastCategoryRemoved'));
      return true;
    },
    [pushToast],
  );

  const addWallet = useCallback(
    async (payload: Omit<Wallet, 'id'>) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          wallets: [...prev.wallets, { ...payload, id: nextLocalId(prev.wallets) }],
        }));
        pushToast(t(langRef.current, 'toastWalletCreated'));
        return;
      }
      const res = await authFetch('/api/wallets', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not create wallet'));
      }
      const { wallet } = await res.json();
      setState((prev) => ({ ...prev, wallets: [...prev.wallets, wallet] }));
      pushToast(t(langRef.current, 'toastWalletCreated'));
    },
    [pushToast],
  );

  const updateWallet = useCallback(
    async (id: number, payload: Partial<Wallet>) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          wallets: prev.wallets.map((w) => (w.id === id ? { ...w, ...payload } : w)),
        }));
        bumpTransactionsVersion();
        pushToast(t(langRef.current, 'toastWalletUpdated'));
        return;
      }
      const res = await authFetch(`/api/wallets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not update wallet'));
      }
      const { wallet } = await res.json();
      setState((prev) => ({
        ...prev,
        wallets: prev.wallets.map((w) => (w.id === id ? wallet : w)),
      }));
      bumpTransactionsVersion();
      pushToast(t(langRef.current, 'toastWalletUpdated'));
    },
    [bumpTransactionsVersion, pushToast],
  );

  const deleteWallet = useCallback(
    async (id: number) => {
      if (stateRef.current.wallets.length <= 1) {
        pushToast(t(langRef.current, 'toastKeepOneWallet'), 'error');
        return;
      }
      if (!isDemoModeRef.current) {
        const res = await authFetch(`/api/wallets/${id}`, { method: 'DELETE' });
        if (!res.ok) {
          const msg = await readErrorMessage(res, 'Could not delete wallet');
          pushToast(msg, 'error');
          throw new Error(msg);
        }
      }
      setState((prev) => ({
        ...prev,
        wallets: prev.wallets.filter((w) => w.id !== id),
        transactions: prev.transactions
          .filter((tx) => tx.walletId !== id)
          .map((tx) => (tx.toWalletId === id ? { ...tx, toWalletId: null } : tx)),
        subscriptions: prev.subscriptions.filter((s) => s.walletId !== id),
        savingsContributions: prev.savingsContributions.map((c) =>
          c.walletId === id ? { ...c, walletId: null } : c,
        ),
      }));
      bumpTransactionsVersion();
      pushToast(t(langRef.current, 'toastWalletDeleted'));
    },
    [bumpTransactionsVersion, pushToast],
  );

  const addSavingsGoal = useCallback(
    async (payload: Omit<SavingsGoal, 'id' | 'isCompleted'>) => {
      const isCompleted = payload.currentAmount >= payload.targetAmount;
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          savingsGoals: [
            ...prev.savingsGoals,
            { ...payload, isCompleted, id: nextLocalId(prev.savingsGoals) },
          ],
        }));
        pushToast(t(langRef.current, 'toastJarCreated'));
        return;
      }
      const res = await authFetch('/api/savings-goals', {
        method: 'POST',
        body: JSON.stringify({ ...payload, isCompleted }),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not create savings goal'));
      }
      const { goal } = await res.json();
      setState((prev) => ({ ...prev, savingsGoals: [...prev.savingsGoals, goal] }));
      pushToast(t(langRef.current, 'toastJarCreated'));
    },
    [pushToast],
  );

  const updateSavingsGoal = useCallback(
    async (id: number, payload: Partial<SavingsGoal>) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          savingsGoals: prev.savingsGoals.map((g) => {
            if (g.id !== id) return g;
            const merged = { ...g, ...payload };
            return {
              ...merged,
              isCompleted: payload.isCompleted ?? merged.currentAmount >= merged.targetAmount,
            };
          }),
        }));
        pushToast(t(langRef.current, 'toastGoalUpdated'));
        return;
      }
      const res = await authFetch(`/api/savings-goals/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not update savings goal'));
      }
      const { goal } = await res.json();
      setState((prev) => ({
        ...prev,
        savingsGoals: prev.savingsGoals.map((g) => (g.id === id ? goal : g)),
      }));
      pushToast(t(langRef.current, 'toastGoalUpdated'));
    },
    [pushToast],
  );

  const deleteSavingsGoal = useCallback(
    async (id: number) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          savingsGoals: prev.savingsGoals.filter((g) => g.id !== id),
          savingsContributions: prev.savingsContributions.filter((c) => c.goalId !== id),
        }));
        pushToast(t(langRef.current, 'toastGoalDeleted'));
        return;
      }
      const res = await authFetch(`/api/savings-goals/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const msg = await readErrorMessage(res, 'Could not delete savings goal');
        pushToast(msg, 'error');
        throw new Error(msg);
      }
      setState((prev) => ({
        ...prev,
        savingsGoals: prev.savingsGoals.filter((g) => g.id !== id),
        savingsContributions: prev.savingsContributions.filter((c) => c.goalId !== id),
      }));
      pushToast(t(langRef.current, 'toastGoalDeleted'));
    },
    [pushToast],
  );

  const contributeToGoal = useCallback(
    async (
      goalId: number,
      payload: {
        walletId: number;
        amount: number;
        type: ContributionType;
        note?: string;
        date: string;
      },
    ) => {
      if (isDemoModeRef.current) {
        const goal = stateRef.current.savingsGoals.find((g) => g.id === goalId);
        if (!goal) throw new Error('Savings goal not found.');
        if (payload.type === 'withdraw' && payload.amount > goal.currentAmount) {
          throw new Error(t(langRef.current, 'errWithdrawTooMuch'));
        }
        setState((prev) => {
          const nextGoals = prev.savingsGoals.map((g) => {
            if (g.id !== goalId) return g;
            const nextAmount =
              payload.type === 'deposit'
                ? g.currentAmount + payload.amount
                : Math.max(0, g.currentAmount - payload.amount);
            return {
              ...g,
              currentAmount: nextAmount,
              isCompleted: nextAmount >= g.targetAmount,
            };
          });
          const nextContrib = {
            ...payload,
            goalId,
            id: nextLocalId(prev.savingsContributions),
          };
          return {
            ...prev,
            savingsGoals: nextGoals,
            savingsContributions: [nextContrib, ...prev.savingsContributions],
          };
        });
        pushToast(
          t(
            langRef.current,
            payload.type === 'deposit' ? 'toastJarDeposited' : 'toastJarWithdrawn',
          ),
        );
        return;
      }
      const res = await authFetch(`/api/savings-goals/${goalId}/contribute`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not update savings jar'));
      }
      const { goal, contribution } = await res.json();
      setState((prev) => ({
        ...prev,
        savingsGoals: prev.savingsGoals.map((g) => (g.id === goalId ? goal : g)),
        savingsContributions: [contribution, ...prev.savingsContributions],
      }));
      pushToast(
        t(
          langRef.current,
          payload.type === 'deposit' ? 'toastJarDeposited' : 'toastJarWithdrawn',
        ),
      );
    },
    [pushToast],
  );

  const addSubscription = useCallback(
    async (payload: Omit<Subscription, 'id'>) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          subscriptions: [
            ...prev.subscriptions,
            {
              ...payload,
              currency: payload.currency ?? prev.profile.currency,
              id: nextLocalId(prev.subscriptions),
            },
          ],
        }));
        pushToast(t(langRef.current, 'toastSubAdded'));
        return;
      }
      const res = await authFetch('/api/subscriptions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not create subscription'));
      }
      const { subscription } = await res.json();
      setState((prev) => ({ ...prev, subscriptions: [...prev.subscriptions, subscription] }));
      pushToast(t(langRef.current, 'toastSubAdded'));
    },
    [pushToast],
  );

  const updateSubscription = useCallback(
    async (id: number, payload: Partial<Subscription>) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          subscriptions: prev.subscriptions.map((s) => (s.id === id ? { ...s, ...payload } : s)),
        }));
        pushToast(t(langRef.current, 'toastSubUpdated'));
        return;
      }
      const res = await authFetch(`/api/subscriptions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const msg = await readErrorMessage(res, 'Could not update subscription');
        pushToast(msg, 'error');
        throw new Error(msg);
      }
      const { subscription } = await res.json();
      setState((prev) => ({
        ...prev,
        subscriptions: prev.subscriptions.map((s) => (s.id === id ? subscription : s)),
      }));
      pushToast(t(langRef.current, 'toastSubUpdated'));
    },
    [pushToast],
  );

  const deleteSubscription = useCallback(
    async (id: number) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          subscriptions: prev.subscriptions.filter((s) => s.id !== id),
        }));
        pushToast(t(langRef.current, 'toastSubDeleted'));
        return;
      }
      const res = await authFetch(`/api/subscriptions/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const msg = await readErrorMessage(res, 'Could not delete subscription');
        pushToast(msg, 'error');
        throw new Error(msg);
      }
      setState((prev) => ({
        ...prev,
        subscriptions: prev.subscriptions.filter((s) => s.id !== id),
      }));
      pushToast(t(langRef.current, 'toastSubDeleted'));
    },
    [pushToast],
  );

  const markSubscriptionPaid = useCallback(
    async (sub: Subscription) => {
      if (payingSubIdsRef.current.has(sub.id)) {
        return;
      }
      payingSubIdsRef.current.add(sub.id);
      try {
        if (isDemoModeRef.current) {
          const today = getLocalDateString(stateRef.current.profile.timezone);
          const nextDate = advanceSubscriptionDate(sub.nextPaymentDate, sub.frequency);
          setState((prev) => {
            const txCurrency = sub.currency ?? prev.profile.currency;
            const newTx: Transaction = {
              id: nextLocalId(prev.transactions),
              type: 'expense',
              amount: sub.amount,
              currency: txCurrency,
              categoryId: sub.categoryId,
              walletId: sub.walletId,
              toWalletId: null,
              date: today,
              description: `${sub.name} (Recurring)`,
              note: `Paid ${sub.frequency} bill`,
            };
            return {
              ...prev,
              transactions: [newTx, ...prev.transactions],
              subscriptions: prev.subscriptions.map((s) =>
                s.id === sub.id
                  ? { ...s, lastPaidDate: today, nextPaymentDate: nextDate }
                  : s,
              ),
            };
          });
          bumpTransactionsVersion();
          pushToast(t(langRef.current, 'toastSubPaid'));
          return;
        }

        const idempotencyKey = `sub-${sub.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const res = await authFetch(`/api/subscriptions/${sub.id}/pay`, {
          method: 'POST',
          body: JSON.stringify({ idempotencyKey }),
        });
        if (!res.ok) {
          const msg = await readErrorMessage(res, 'Could not record subscription payment');
          pushToast(msg, 'error');
          throw new Error(msg);
        }
        const { subscription, transaction } = await res.json();
        setState((prev) => {
          const txExists = prev.transactions.some((tx) => tx.id === transaction.id);
          return {
            ...prev,
            transactions: txExists ? prev.transactions : [transaction, ...prev.transactions],
            subscriptions: prev.subscriptions.map((s) =>
              s.id === sub.id ? subscription : s,
            ),
          };
        });
        bumpTransactionsVersion();
        pushToast(t(langRef.current, 'toastSubPaid'));
      } finally {
        payingSubIdsRef.current.delete(sub.id);
      }
    },
    [bumpTransactionsVersion, pushToast],
  );

  const addExchangeRate = useCallback(
    async (payload: Omit<ExchangeRate, 'id'>) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          exchangeRates: [
            { ...payload, id: nextLocalId(prev.exchangeRates) },
            ...prev.exchangeRates,
          ],
        }));
        pushToast(t(langRef.current, 'toastRateAdded'));
        return;
      }
      const res = await authFetch('/api/exchange-rates', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not save exchange rate'));
      }
      const { exchangeRate } = await res.json();
      setState((prev) => ({
        ...prev,
        exchangeRates: [exchangeRate, ...prev.exchangeRates],
      }));
      pushToast(t(langRef.current, 'toastRateAdded'));
    },
    [pushToast],
  );

  const deleteExchangeRate = useCallback(
    async (id: number) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({
          ...prev,
          exchangeRates: prev.exchangeRates.filter((r) => r.id !== id),
        }));
        pushToast(t(langRef.current, 'toastRateRemoved'));
        return;
      }
      const res = await authFetch(`/api/exchange-rates/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const msg = await readErrorMessage(res, 'Could not delete exchange rate');
        pushToast(msg, 'error');
        throw new Error(msg);
      }
      setState((prev) => ({
        ...prev,
        exchangeRates: prev.exchangeRates.filter((r) => r.id !== id),
      }));
      pushToast(t(langRef.current, 'toastRateRemoved'));
    },
    [pushToast],
  );

  const updateProfile = useCallback(
    async (payload: Partial<UserProfile>) => {
      if (isDemoModeRef.current) {
        setState((prev) => ({ ...prev, profile: { ...prev.profile, ...payload } }));
        const nextLang = (payload.language ?? langRef.current) as LanguageCode;
        pushToast(t(nextLang, 'toastPrefsSaved'));
        return;
      }
      const res = await authFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Could not update profile'));
      }
      const { profile } = await res.json();
      setState((prev) => ({ ...prev, profile: { ...prev.profile, ...profile } }));
      const nextLang = (profile.language ?? langRef.current) as LanguageCode;
      pushToast(t(nextLang, 'toastPrefsSaved'));
    },
    [pushToast],
  );

  const setTheme = useCallback(
    (theme: ThemePreference) => {
      const previousTheme = stateRef.current.profile.theme;
      setState((prev) => ({ ...prev, profile: { ...prev.profile, theme } }));
      if (!isDemoModeRef.current) {
        authFetch('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ theme }),
        })
          .then(async (res) => {
            if (!res.ok) {
              throw new Error(await readErrorMessage(res, 'Failed to save theme'));
            }
          })
          .catch((err) => {
            console.error(err);
            setState((prev) => ({
              ...prev,
              profile: { ...prev.profile, theme: previousTheme },
            }));
            pushToast(t(langRef.current, 'errSaveFailed'), 'error');
          });
      }
    },
    [pushToast],
  );

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const clearDemoData = useCallback(async () => {
    if (isDemoModeRef.current) {
      setState((prev) => ({
        ...prev,
        transactions: [],
        budgets: [],
        savingsGoals: [],
        savingsContributions: [],
        subscriptions: [],
        wallets: prev.wallets.map((w) => ({ ...w, initialBalance: 0 })),
      }));
      bumpTransactionsVersion();
      pushToast(t(langRef.current, 'toastRecordsCleared'));
      return;
    }
    const res = await authFetch('/api/clear-data', { method: 'POST' });
    if (!res.ok) {
      const msg = await readErrorMessage(res, 'Could not clear financial records');
      pushToast(msg, 'error');
      throw new Error(msg);
    }
    const workspace = await res.json();
    setState((prev) => ({
      ...prev,
      ...workspace,
      exchangeRates: Array.isArray(workspace.exchangeRates)
        ? workspace.exchangeRates
        : prev.exchangeRates,
    }));
    bumpTransactionsVersion();
    pushToast(t(langRef.current, 'toastRecordsCleared'));
  }, [bumpTransactionsVersion, pushToast]);

  const restoreDemoData = useCallback(async () => {
    if (!demoFeatureEnabled) {
      const msg = t(langRef.current, 'demoDisabledError');
      pushToast(msg, 'error');
      throw new Error(msg);
    }
    if (isDemoModeRef.current) {
      const fresh = createDemoFinanceState();
      setState((prev) => ({
        ...fresh,
        profile: {
          ...fresh.profile,
          language: prev.profile.language,
          theme: prev.profile.theme,
          currency: prev.profile.currency,
          dateFormat: prev.profile.dateFormat,
          timezone: prev.profile.timezone,
        },
      }));
      bumpTransactionsVersion();
      pushToast(t(langRef.current, 'toastDemoRestored'));
      return;
    }
    const res = await authFetch('/api/seed-demo', { method: 'POST' });
    if (!res.ok) {
      const msg = await readErrorMessage(res, 'Could not restore example data');
      pushToast(msg, 'error');
      throw new Error(msg);
    }
    const workspace = await res.json();
    setState((prev) => ({
      ...prev,
      ...workspace,
      exchangeRates: Array.isArray(workspace.exchangeRates) ? workspace.exchangeRates : [],
    }));
    bumpTransactionsVersion();
    pushToast(t(langRef.current, 'toastDemoRestored'));
  }, [bumpTransactionsVersion, demoFeatureEnabled, pushToast]);

  const signOutUser = useCallback(async () => {
    if (!isDemoModeRef.current) {
      await logOut();
      setGlobalSearch('');
      setLoadError(null);
      setActivePage('dashboard');
      pushToast(t(langRef.current, 'toastSignedOut'));
    }
  }, [pushToast]);

  const deleteUserAccount = useCallback(async () => {
    if (isDemoModeRef.current) {
      localStorage.removeItem(DEMO_STORAGE_KEY);
      localStorage.removeItem(CLEAN_STORAGE_KEY);
      setState(demoFeatureEnabled ? createDemoFinanceState() : createCleanEmptyFinanceState());
      setGlobalSearch('');
      bumpTransactionsVersion();
      pushToast(t(langRef.current, 'toastLocalReset'));
      return;
    }
    const res = await authFetch('/api/account', { method: 'DELETE' });
    if (!res.ok) {
      const msg = await readErrorMessage(res, 'Could not delete account');
      pushToast(msg, 'error');
      throw new Error(msg);
    }
    localStorage.removeItem(DEMO_STORAGE_KEY);
    localStorage.removeItem(CLEAN_STORAGE_KEY);
    await logOut();
    setState(demoFeatureEnabled ? createDemoFinanceState() : createCleanEmptyFinanceState());
    setGlobalSearch('');
    bumpTransactionsVersion();
    pushToast(t(langRef.current, 'toastAccountDeleted'));
  }, [bumpTransactionsVersion, demoFeatureEnabled, pushToast]);

  const isAdmin = useMemo(() => {
    if (!firebaseUser) return false;
    if (serverIsAdmin) return true;
    return firebaseUser.email?.trim().toLowerCase() === 'kiyotasakiayanakoji@gmail.com';
  }, [firebaseUser, serverIsAdmin]);

  const dataValue = useMemo<FinanceDataContextValue>(
    () => ({
      state,
      isLoading,
      loadError,
      firebaseUser,
      isAdmin,
      isDemoMode,
      isDemoFeatureEnabled: demoFeatureEnabled,
      transactionsVersion,
    }),
    [state, isLoading, loadError, firebaseUser, isAdmin, isDemoMode, demoFeatureEnabled, transactionsVersion],
  );

  const uiValue = useMemo<FinanceUiContextValue>(
    () => ({
      activePage,
      selectedMonth,
      globalSearch,
      authModalOpen,
      toasts,
    }),
    [activePage, selectedMonth, globalSearch, authModalOpen, toasts],
  );

  const actionsValue = useMemo<FinanceActionsContextValue>(
    () => ({
      setActivePage,
      setSelectedMonth,
      setGlobalSearch,
      setAuthModalOpen,
      pushToast,
      dismissToast,
      retryWorkspace,
      fetchTransactionsPage,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      saveBudget,
      deleteBudget,
      addCategory,
      updateCategory,
      deleteCategory,
      addWallet,
      updateWallet,
      deleteWallet,
      addSavingsGoal,
      updateSavingsGoal,
      deleteSavingsGoal,
      contributeToGoal,
      addSubscription,
      updateSubscription,
      deleteSubscription,
      markSubscriptionPaid,
      addExchangeRate,
      deleteExchangeRate,
      updateProfile,
      setTheme,
      markNotificationRead,
      markAllNotificationsRead,
      clearDemoData,
      restoreDemoData,
      signOutUser,
      deleteUserAccount,
    }),
    [
      pushToast,
      dismissToast,
      retryWorkspace,
      fetchTransactionsPage,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      saveBudget,
      deleteBudget,
      addCategory,
      updateCategory,
      deleteCategory,
      addWallet,
      updateWallet,
      deleteWallet,
      addSavingsGoal,
      updateSavingsGoal,
      deleteSavingsGoal,
      contributeToGoal,
      addSubscription,
      updateSubscription,
      deleteSubscription,
      markSubscriptionPaid,
      addExchangeRate,
      deleteExchangeRate,
      updateProfile,
      setTheme,
      markNotificationRead,
      markAllNotificationsRead,
      clearDemoData,
      restoreDemoData,
      signOutUser,
      deleteUserAccount,
    ],
  );

  return (
    <FinanceActionsContext.Provider value={actionsValue}>
      <FinanceDataContext.Provider value={dataValue}>
        <FinanceUiContext.Provider value={uiValue}>{children}</FinanceUiContext.Provider>
      </FinanceDataContext.Provider>
    </FinanceActionsContext.Provider>
  );
};

export function useFinanceData(): FinanceDataContextValue {
  const ctx = useContext(FinanceDataContext);
  if (!ctx) throw new Error('useFinanceData must be used inside FinanceProvider');
  return ctx;
}

export function useFinanceUi(): FinanceUiContextValue {
  const ctx = useContext(FinanceUiContext);
  if (!ctx) throw new Error('useFinanceUi must be used inside FinanceProvider');
  return ctx;
}

export function useFinanceActions(): FinanceActionsContextValue {
  const ctx = useContext(FinanceActionsContext);
  if (!ctx) throw new Error('useFinanceActions must be used inside FinanceProvider');
  return ctx;
}

export function useFinance() {
  const data = useFinanceData();
  const ui = useFinanceUi();
  const actions = useFinanceActions();
  return useMemo(() => ({ ...data, ...ui, ...actions }), [data, ui, actions]);
}
