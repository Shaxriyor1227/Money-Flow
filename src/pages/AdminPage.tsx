import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Coins,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { useFinanceActions, useFinanceData } from '../context/FinanceContext';
import { ConfirmDialog } from '../components/Modals';
import { authFetch } from '../lib/firebase';
import { formatDateDisplay } from '../utils/finance';

interface AdminStats {
  totalUsers: number;
  totalWallets: number;
  totalTransactions: number;
  totalBudgets: number;
  totalGoals: number;
  totalSubscriptions: number;
}

interface AdminUserRow {
  id: number;
  uid: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  currency: string;
  language: string;
  createdAt: string | null;
  walletsCount: number;
  transactionsCount: number;
  budgetsCount: number;
  goalsCount: number;
  subscriptionsCount: number;
}

export const AdminPage: React.FC = () => {
  const { state, isAdmin } = useFinanceData();
  const { pushToast } = useFinanceActions();

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authFetch('/api/admin/overview');
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load admin overview');
      }
      const data = (await res.json()) as { stats: AdminStats; users: AdminUserRow[] };
      setStats(data.stats);
      setUsers(data.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      void loadOverview();
    }
  }, [isAdmin, loadOverview]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q),
    );
  }, [users, search]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await authFetch(`/api/admin/users/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to delete user');
      }
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
      setStats((prev) =>
        prev
          ? {
              ...prev,
              totalUsers: Math.max(0, prev.totalUsers - 1),
              totalWallets: Math.max(0, prev.totalWallets - deleteTarget.walletsCount),
              totalTransactions: Math.max(
                0,
                prev.totalTransactions - deleteTarget.transactionsCount,
              ),
              totalBudgets: Math.max(0, prev.totalBudgets - deleteTarget.budgetsCount),
              totalGoals: Math.max(0, prev.totalGoals - deleteTarget.goalsCount),
              totalSubscriptions: Math.max(
                0,
                prev.totalSubscriptions - deleteTarget.subscriptionsCount,
              ),
            }
          : prev,
      );
      pushToast(`Deleted user ${deleteTarget.email}`);
      setDeleteTarget(null);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="mf-card p-8 text-center max-w-lg mx-auto mt-10">
        <ShieldCheck className="w-10 h-10 text-[#C98275] mx-auto mb-3" />
        <h2 className="font-serif-display text-2xl font-semibold">Admin access required</h2>
        <p className="text-xs text-[#747E75] dark:text-[#ABB4AA] mt-1">
          Only the configured administrator account can view this page.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5D765F] dark:text-[#A9C2A9] mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Administrator</span>
          </div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#29322C] dark:text-[#EFF2ED]">
            Admin Panel
          </h1>
          <p className="text-sm text-[#747E75] dark:text-[#ABB4AA] mt-1">
            Monitor registered accounts, database activity, and workspace totals.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] text-xs font-semibold transition-colors disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#C98275]/40 bg-[#C98275]/10 px-4 py-3 text-xs text-[#C98275] dark:text-[#D69689]"
        >
          {error}
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="mf-card p-5">
          <div className="flex items-center justify-between text-xs text-[#747E75] dark:text-[#ABB4AA]">
            <span>Total Users</span>
            <Users className="w-4 h-4 text-[#718A75] dark:text-[#91AA91]" />
          </div>
          <div className="text-2xl font-semibold tabular-nums mt-2 text-[#29322C] dark:text-[#EFF2ED]">
            {stats ? stats.totalUsers : '—'}
          </div>
        </div>

        <div className="mf-card p-5">
          <div className="flex items-center justify-between text-xs text-[#747E75] dark:text-[#ABB4AA]">
            <span>Total Transactions</span>
            <ArrowLeftRight className="w-4 h-4 text-[#6D967B] dark:text-[#86B194]" />
          </div>
          <div className="text-2xl font-semibold tabular-nums mt-2 text-[#29322C] dark:text-[#EFF2ED]">
            {stats ? stats.totalTransactions : '—'}
          </div>
        </div>

        <div className="mf-card p-5">
          <div className="flex items-center justify-between text-xs text-[#747E75] dark:text-[#ABB4AA]">
            <span>Total Wallets</span>
            <Wallet className="w-4 h-4 text-[#789D91] dark:text-[#93B6A8]" />
          </div>
          <div className="text-2xl font-semibold tabular-nums mt-2 text-[#29322C] dark:text-[#EFF2ED]">
            {stats ? stats.totalWallets : '—'}
          </div>
        </div>

        <div className="mf-card p-5">
          <div className="flex items-center justify-between text-xs text-[#747E75] dark:text-[#ABB4AA]">
            <span>Goals & Subscriptions</span>
            <Coins className="w-4 h-4 text-[#BEA16D] dark:text-[#D0B37C]" />
          </div>
          <div className="text-2xl font-semibold tabular-nums mt-2 text-[#29322C] dark:text-[#EFF2ED]">
            {stats ? `${stats.totalGoals} / ${stats.totalSubscriptions}` : '—'}
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="mf-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif-display text-2xl font-semibold">Registered Users</h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#747E75] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E7EBE4] dark:border-[#343D35] text-[11px] uppercase tracking-wider text-[#747E75] dark:text-[#ABB4AA]">
                <th className="py-2.5 pr-4 font-semibold">User</th>
                <th className="py-2.5 px-3 font-semibold">Preferences</th>
                <th className="py-2.5 px-3 font-semibold text-right">Wallets</th>
                <th className="py-2.5 px-3 font-semibold text-right">Transactions</th>
                <th className="py-2.5 px-3 font-semibold text-right">Goals</th>
                <th className="py-2.5 px-3 font-semibold">Joined</th>
                <th className="py-2.5 pl-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7EBE4] dark:divide-[#343D35] text-xs">
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#747E75] dark:text-[#ABB4AA]">
                    Loading users...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#747E75] dark:text-[#ABB4AA]">
                    No users found.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.id === state.profile.id || u.uid === state.profile.uid;
                  return (
                    <tr key={u.id} className="hover:bg-[#F6F7F4]/60 dark:hover:bg-[#272F29]/40">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9] flex items-center justify-center text-[11px] font-semibold shrink-0">
                            {u.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-[#29322C] dark:text-[#EFF2ED] truncate flex items-center gap-1.5">
                              <span>{u.name}</span>
                              {isSelf && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9] font-semibold">
                                  Admin
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#747E75] dark:text-[#ABB4AA] truncate">
                              {u.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#747E75] dark:text-[#ABB4AA]">
                        {u.currency} · {u.language.toUpperCase()}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-medium">
                        {u.walletsCount}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-medium">
                        {u.transactionsCount}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-medium">
                        {u.goalsCount}
                      </td>
                      <td className="py-3 px-3 text-[#747E75] dark:text-[#ABB4AA] tabular-nums whitespace-nowrap">
                        {u.createdAt
                          ? formatDateDisplay(u.createdAt.slice(0, 10), state.profile.dateFormat)
                          : '—'}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => setDeleteTarget(u)}
                          title={isSelf ? 'Cannot delete active admin account' : 'Delete user'}
                          className="p-1.5 rounded-lg text-[#747E75] hover:text-[#C98275] hover:bg-[#C98275]/10 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete user account?"
        message={
          deleteTarget
            ? `This will permanently delete ${deleteTarget.email} and all their wallets, transactions, budgets, and goals.`
            : ''
        }
        confirmLabel={deleting ? 'Deleting...' : 'Delete user'}
        danger
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
