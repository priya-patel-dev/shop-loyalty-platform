'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckSquare,
  Clock,
  Download,
  Gift,
  Plus,
  Receipt,
  ShieldCheck,
  Store,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Toast, type ToastMessage } from '@/components/Toast';
import { WeekRangeBar } from '@/components/WeekRangeBar';
import { buildCsv } from '@/lib/csv';
import { getRecentWeekOptions } from '@/lib/date-weeks';
import type {
  ActivityLog,
  CafeExpense,
  ExpenseCategory,
  Reward,
  SessionUser,
  Shop,
  ShopMetrics,
  StaffMember,
  Transaction,
} from '@/lib/types';

type AdminTab = 'cafes' | 'manage' | 'audit';

interface ShopWithDetails extends Shop {
  rewards: Reward[];
  metrics: ShopMetrics;
}

interface CustomerDirectoryItem {
  id: string;
  name: string;
  qrCodeId: string;
  mobileNumber: string;
  createdAt: string;
  totalPoints: number;
  activeShops: number;
}

const inr = (n: number) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function PlatformAdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>('cafes');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [driver, setDriver] = useState<string>();
  const [metrics, setMetrics] = useState<ShopMetrics | null>(null);
  const [shops, setShops] = useState<ShopWithDetails[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [customers, setCustomers] = useState<CustomerDirectoryItem[]>([]);
  const [expenses, setExpenses] = useState<CafeExpense[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [shopFilter, setShopFilter] = useState('');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Weekly / 30-day data switcher
  const weeks = useMemo(() => getRecentWeekOptions(new Date(), 30), []);
  const [rangeMode, setRangeMode] = useState<'weekly' | 'all30d'>('weekly');
  const [weekIndex, setWeekIndex] = useState<number>(0);

  // Onboard new cafe form
  const [newShopName, setNewShopName] = useState('');
  const [newPerPoint, setNewPerPoint] = useState('10');
  const [newExpiry, setNewExpiry] = useState('180');
  const [newRewardTitle, setNewRewardTitle] = useState('₹50 Off Voucher');
  const [newRewardCost, setNewRewardCost] = useState('100');
  const [newRewardRupees, setNewRewardRupees] = useState('50');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');

  // Inline edit cafe
  const [editingShopId, setEditingShopId] = useState<string | null>(null);
  const [editShopName, setEditShopName] = useState('');
  const [editPerPoint, setEditPerPoint] = useState('10');
  const [editExpiry, setEditExpiry] = useState('');

  // Admin add staff (owner or cashier) for any cafe
  const [staffShopId, setStaffShopId] = useState('');
  const [staffRole, setStaffRole] = useState<'cashier' | 'shop_owner'>('cashier');
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');

  // Admin add reward for any cafe
  const [rewardShopId, setRewardShopId] = useState('');
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardPoints, setRewardPoints] = useState('80');
  const [rewardCostRupees, setRewardCostRupees] = useState('40');

  // Admin log expense for any cafe
  const [expShopId, setExpShopId] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('rewards_promo');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');

  const loadOverview = useCallback(
    async (
      fShop = '',
      fQuery = '',
      overrideMode?: 'weekly' | 'all30d',
      overrideWeekIdx?: number
    ) => {
      const meRes = await fetch('/api/auth/me?role=platform_admin');
      const meData = await meRes.json();
      if (!meData.user || meData.user.role !== 'platform_admin') {
        router.replace('/admin/login');
        return;
      }

      setUser(meData.user);
      setDriver(meData.driver);

      const activeMode = overrideMode ?? rangeMode;
      const activeWeekIdx = overrideWeekIdx ?? weekIndex;
      const params = new URLSearchParams();
      if (fShop) params.set('shopId', fShop);
      if (fQuery) params.set('q', fQuery);
      if (activeMode === 'weekly' && weeks[activeWeekIdx]) {
        const w = weeks[activeWeekIdx];
        params.set('fromIso', w.fromIso);
        params.set('toIso', w.toIso);
        params.set('fromDate', w.fromDate);
        params.set('toDate', w.toDate);
      }

      const res = await fetch(`/api/admin/overview?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      setMetrics(data.metrics);
      setShops(data.shops || []);
      setStaff(data.staff || []);
      setCustomers(data.customers || []);
      setExpenses(data.expenses || []);
      setTransactions(data.transactions || []);
      setLogs(data.logs || []);

      if (data.shops?.length) {
        const firstId = data.shops[0].id;
        setStaffShopId((prev) => prev || firstId);
        setRewardShopId((prev) => prev || firstId);
        setExpShopId((prev) => prev || firstId);
      }
    },
    [router, rangeMode, weekIndex, weeks]
  );

  useEffect(() => {
    void loadOverview(shopFilter, search, rangeMode, weekIndex);
  }, [loadOverview, rangeMode, weekIndex]);

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    const res = await fetch('/api/admin/shops', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newShopName,
        rupeesPerPoint: Number(newPerPoint),
        pointsExpiryDays: newExpiry.trim() === '' ? null : Number(newExpiry),
        defaultRewardTitle: newRewardTitle,
        defaultRewardPointsCost: Number(newRewardCost),
        defaultRewardCostRupees: Number(newRewardRupees),
        ownerName: ownerName.trim() || undefined,
        ownerEmail: ownerEmail.trim() || undefined,
        ownerPassword: ownerPassword || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Could not onboard cafe.' });
      return;
    }
    setNewShopName('');
    setOwnerName('');
    setOwnerEmail('');
    setOwnerPassword('');
    setToast({ type: 'success', text: `Onboarded cafe "${data.shop.name}" successfully.` });
    await loadOverview(shopFilter, search);
  }

  function startEditShop(s: ShopWithDetails) {
    setEditingShopId(s.id);
    setEditShopName(s.name);
    setEditPerPoint(String(s.rupeesPerPoint));
    setEditExpiry(s.pointsExpiryDays == null ? '' : String(s.pointsExpiryDays));
  }

  async function handleSaveEditShop(e: React.FormEvent) {
    e.preventDefault();
    if (!editingShopId) return;
    setToast(null);
    const res = await fetch(`/api/admin/shops/${editingShopId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: editShopName,
        rupeesPerPoint: Number(editPerPoint),
        pointsExpiryDays: editExpiry.trim() === '' ? null : Number(editExpiry),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Update failed.' });
      return;
    }
    setEditingShopId(null);
    setToast({ type: 'success', text: `Updated cafe "${data.shop.name}".` });
    await loadOverview(shopFilter, search);
  }

  async function handleToggleShopActive(shop: ShopWithDetails) {
    const res = await fetch(`/api/admin/shops/${shop.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rupeesPerPoint: shop.rupeesPerPoint,
        pointsExpiryDays: shop.pointsExpiryDays,
        active: !shop.active,
      }),
    });
    if (res.ok) {
      setToast({
        type: 'success',
        text: `Cafe "${shop.name}" ${shop.active ? 'paused' : 'activated'}.`,
      });
      await loadOverview(shopFilter, search);
    }
  }

  async function handleAdminCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    const res = await fetch('/api/admin/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopId: staffShopId,
        role: staffRole,
        name: staffName,
        email: staffEmail,
        password: staffPassword,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Could not create staff.' });
      return;
    }
    setStaffName('');
    setStaffEmail('');
    setStaffPassword('');
    setToast({ type: 'success', text: `Created ${data.staff.role} ${data.staff.name}.` });
    await loadOverview(shopFilter, search);
  }

  async function handleAdminToggleStaff(member: StaffMember) {
    const res = await fetch(`/api/admin/staff/${member.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !member.active }),
    });
    if (res.ok) {
      setToast({
        type: 'success',
        text: `${member.name} ${member.active ? 'deactivated' : 'activated'}.`,
      });
      await loadOverview(shopFilter, search);
    }
  }

  async function handleAdminCreateReward(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    const res = await fetch('/api/admin/rewards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopId: rewardShopId,
        title: rewardTitle,
        pointsCost: Number(rewardPoints),
        costRupees: Number(rewardCostRupees),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Could not create reward.' });
      return;
    }
    setRewardTitle('');
    setToast({ type: 'success', text: `Reward "${data.reward.title}" added.` });
    await loadOverview(shopFilter, search);
  }

  async function handleAdminToggleReward(r: Reward) {
    const res = await fetch(`/api/admin/rewards/${r.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !r.active }),
    });
    if (res.ok) {
      setToast({ type: 'success', text: `Reward "${r.title}" updated.` });
      await loadOverview(shopFilter, search);
    }
  }

  async function handleAdminAddExpense(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    const res = await fetch('/api/admin/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopId: expShopId,
        category: expCategory,
        title: expTitle,
        amountRupees: Number(expAmount),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Could not record expense.' });
      return;
    }
    setExpTitle('');
    setExpAmount('');
    setToast({ type: 'success', text: `Logged expense "${data.expense.title}".` });
    await loadOverview(shopFilter, search);
  }

  async function handleAdminDeleteExpense(id: string) {
    const res = await fetch(`/api/admin/expenses/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setToast({ type: 'success', text: 'Expense entry removed.' });
      await loadOverview(shopFilter, search);
    }
  }

  async function handleCancelBill(tx: Transaction) {
    setToast(null);
    const res = await fetch('/api/admin/cancel-bill', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transactionId: tx.id,
        reason: 'Cancelled by platform admin',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Cancellation failed.' });
      return;
    }
    setToast({
      type: 'success',
      text: `Cancelled bill ${tx.billNumber} (${data.transaction.points} pts).`,
    });
    await loadOverview(shopFilter, search);
  }

  async function handleExpireSweep() {
    const res = await fetch('/api/admin/expire-points', { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setToast({
        type: 'success',
        text: `Expiry sweep complete: expired ${data.totalPointsExpired} points across ${data.expiredTransactionsCount} bill lots.`,
      });
      await loadOverview(shopFilter, search);
    }
  }

  async function handlePurgeOldData() {
    const res = await fetch('/api/admin/purge-old-data', { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setToast({
        type: 'success',
        text: `1-month cleanup done: removed ${data.transactionsRemoved} transactions, ${data.expensesRemoved} expenses, and ${data.logsRemoved} logs older than 30 days.`,
      });
      await loadOverview(shopFilter, search);
    }
  }

  function handleExportLogsCsv() {
    const csv = buildCsv(
      ['Time', 'Cafe', 'Actor', 'Role', 'Action', 'Result', 'Details'],
      logs.map((l) => [
        l.createdAt,
        l.shopName || 'All',
        l.actorName,
        l.actorRole,
        l.action,
        l.success ? 'Done' : 'Blocked',
        l.details,
      ])
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'platform-all-cafes-audit.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!user || user.role !== 'platform_admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-xs font-semibold text-indigo-200">
        Checking administrator access…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-indigo-50/30">
      <Navbar user={user} driver={driver} />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Platform Admin HQ Header */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-900/15 bg-gradient-to-r from-indigo-950 via-indigo-900 to-purple-900 px-6 py-5 text-white shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                Platform Admin HQ · Full Multi-Cafe Control
              </div>
              <h1 className="text-2xl font-bold">Manage All Cafes, Expenses, Staff &amp; Data</h1>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handlePurgeOldData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/40 bg-rose-400/20 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-400/30"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clean &gt;30d Data
            </button>
            <button
              type="button"
              onClick={() => void handleExpireSweep()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/20 px-3.5 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-400/30"
            >
              <Clock className="h-3.5 w-3.5" />
              Run Points Expiry Sweep
            </button>
            <button
              type="button"
              onClick={handleExportLogsCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-indigo-950 hover:bg-indigo-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export Audit CSV
            </button>
          </div>
        </section>

        {/* Global Cafe Filter + Sub-Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'cafes' as const, label: 'All Cafes & Financials', icon: Store },
              { id: 'manage' as const, label: 'Manage Staff, Rewards & Expenses', icon: UserPlus },
              { id: 'audit' as const, label: 'Customers, Bills & Audit Log', icon: Users },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-indigo-700 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Scope:</span>
            <select
              value={shopFilter}
              onChange={(e) => {
                setShopFilter(e.target.value);
                void loadOverview(e.target.value, search);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="">All Cafes ({shops.length})</option>
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Weekly / Last 30 Days Filter Bar */}
        <WeekRangeBar
          mode={rangeMode}
          weekIndex={weekIndex}
          weeks={weeks}
          accent="indigo"
          onModeChange={(nextMode) => setRangeMode(nextMode)}
          onWeekChange={(nextIdx) => setWeekIndex(nextIdx)}
        />

        <Toast message={toast} onClose={() => setToast(null)} />

        {/* Global Platform KPIs */}
        {metrics && (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Active Cafes</div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-indigo-900">
                {metrics.shopsCount}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">{staff.length} staff accounts</div>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Sales</div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-emerald-800">
                {inr(metrics.totalSalesRupees)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">{metrics.billsCount} valid bills</div>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Expenses</div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-rose-800">
                {inr(metrics.totalExpenseRupees)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Rewards {inr(metrics.rewardExpenseRupees)} + Ops {inr(metrics.manualExpenseRupees)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Customers</div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-slate-900">
                {metrics.customersCount}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {metrics.repeatCustomersCount} repeat
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Points Liability</div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-slate-900">
                {inr(metrics.estimatedLiabilityRupees)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {metrics.activePointsLiability} active pts
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Blocked Attempts</div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-rose-700">
                {metrics.blockedAttempts}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">Fraud &amp; dup guards</div>
            </div>
          </section>
        )}

        {/* TAB 1: ALL CAFES & FINANCIAL COMPARISON */}
        {tab === 'cafes' && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Store className="h-4 w-4 text-indigo-700" />
                All Cafes Performance &amp; Expenses ({shops.length})
              </h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 uppercase text-slate-500">
                      <th className="py-2 pr-3">Cafe</th>
                      <th className="py-2 pr-3">Rules</th>
                      <th className="py-2 pr-3">Sales (₹)</th>
                      <th className="py-2 pr-3">Reward Exp</th>
                      <th className="py-2 pr-3">Cafe Exp</th>
                      <th className="py-2 pr-3">Liability</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {shops.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-slate-900">{s.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {s.metrics.billsCount} bills · {s.rewards.filter((r) => r.active).length}{' '}
                            rewards
                          </div>
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-3">
                          1 pt / ₹{s.rupeesPerPoint}
                          <div className="text-[11px] text-slate-500">
                            {s.pointsExpiryDays ? `${s.pointsExpiryDays}d expiry` : 'No expiry'}
                          </div>
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 font-bold text-emerald-700">
                          {inr(s.metrics.totalSalesRupees)}
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 font-semibold text-amber-900">
                          {inr(s.metrics.rewardExpenseRupees)}
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 font-semibold text-rose-700">
                          {inr(s.metrics.manualExpenseRupees)}
                        </td>
                        <td className="tabular-nums py-2.5 pr-3">
                          {inr(s.metrics.estimatedLiabilityRupees)}
                          <div className="text-[11px] text-slate-500">
                            {s.metrics.activePointsLiability} pts
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              s.active
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {s.active ? 'Active' : 'Paused'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-2.5">
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditShop(s)}
                              className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleShopActive(s)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {s.active ? 'Pause' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {editingShopId && (
                <form
                  onSubmit={handleSaveEditShop}
                  className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 sm:grid-cols-4"
                >
                  <div className="text-xs font-bold text-indigo-950 sm:col-span-4">
                    Edit Cafe Settings
                  </div>
                  <input
                    type="text"
                    required
                    value={editShopName}
                    onChange={(e) => setEditShopName(e.target.value)}
                    placeholder="Cafe name"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={editPerPoint}
                    onChange={(e) => setEditPerPoint(e.target.value)}
                    placeholder="₹ per point"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    value={editExpiry}
                    onChange={(e) => setEditExpiry(e.target.value)}
                    placeholder="Expiry days (blank=never)"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingShopId(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* Onboard New Cafe */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Plus className="h-4 w-4 text-indigo-700" />
                Onboard New Cafe / Shop
              </h2>
              <form onSubmit={handleCreateShop} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  placeholder="Cafe name (e.g. Brew House)"
                  value={newShopName}
                  onChange={(e) => setNewShopName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="₹ per point (e.g. 10)"
                  value={newPerPoint}
                  onChange={(e) => setNewPerPoint(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Expiry days (blank = never)"
                  value={newExpiry}
                  onChange={(e) => setNewExpiry(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Initial reward title"
                  value={newRewardTitle}
                  onChange={(e) => setNewRewardTitle(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Reward points cost"
                  value={newRewardCost}
                  onChange={(e) => setNewRewardCost(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Reward cafe cost (₹)"
                  value={newRewardRupees}
                  onChange={(e) => setNewRewardRupees(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Owner Full Name (optional)"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="email"
                  placeholder="Owner Email (optional)"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="password"
                  minLength={6}
                  placeholder="Owner Password (optional)"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-800 sm:col-span-3"
                >
                  Create Cafe, Default Reward &amp; Owner Login
                </button>
              </form>
            </section>
          </div>
        )}

        {/* TAB 2: MANAGE STAFF, REWARDS & EXPENSES ACROSS ALL CAFES */}
        {tab === 'manage' && (
          <div className="space-y-6">
            {/* All Staff & Owners */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <UserPlus className="h-4 w-4 text-indigo-700" />
                All Owners &amp; Counter Staff ({staff.length})
              </h2>

              <form
                onSubmit={handleAdminCreateStaff}
                className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-6"
              >
                <select
                  value={staffShopId}
                  onChange={(e) => setStaffShopId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value as 'cashier' | 'shop_owner')}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="cashier">Staff (Cashier)</option>
                  <option value="shop_owner">Cafe Owner</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Name"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="email"
                  required
                  placeholder="Email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Password"
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-800"
                >
                  Add Account
                </button>
              </form>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 uppercase text-slate-500">
                      <th className="py-2 pr-3">Name</th>
                      <th className="py-2 pr-3">Role</th>
                      <th className="py-2 pr-3">Cafe</th>
                      <th className="py-2 pr-3">Email</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {staff.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 pr-3 font-semibold text-slate-900">{m.name}</td>
                        <td className="py-2 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              m.role === 'platform_admin'
                                ? 'bg-indigo-100 text-indigo-800'
                                : m.role === 'shop_owner'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-sky-100 text-sky-900'
                            }`}
                          >
                            {m.role.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-slate-600">{m.shopName || 'All Platform'}</td>
                        <td className="py-2 pr-3 text-slate-600">{m.email}</td>
                        <td className="py-2 pr-3">
                          {m.active ? (
                            <span className="font-semibold text-emerald-700">Active</span>
                          ) : (
                            <span className="font-semibold text-rose-600">Deactivated</span>
                          )}
                        </td>
                        <td className="py-2">
                          {m.role !== 'platform_admin' && (
                            <button
                              type="button"
                              onClick={() => void handleAdminToggleStaff(m)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {m.active ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* All Rewards across Cafes */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Gift className="h-4 w-4 text-indigo-700" />
                Manage Rewards Across All Cafes
              </h2>
              <form
                onSubmit={handleAdminCreateReward}
                className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-5"
              >
                <select
                  value={rewardShopId}
                  onChange={(e) => setRewardShopId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Reward title"
                  value={rewardTitle}
                  onChange={(e) => setRewardTitle(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Points cost"
                  value={rewardPoints}
                  onChange={(e) => setRewardPoints(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Cafe cost (₹)"
                  value={rewardCostRupees}
                  onChange={(e) => setRewardCostRupees(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-800"
                >
                  Add Reward
                </button>
              </form>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {shops
                  .filter((s) => !shopFilter || s.id === shopFilter)
                  .flatMap((s) => s.rewards.map((r) => ({ ...r, shopName: s.name })))
                  .map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                    >
                      <div>
                        <div className="text-[10px] font-bold uppercase text-indigo-700">
                          {r.shopName}
                        </div>
                        <div className="font-semibold text-slate-900">{r.title}</div>
                        <div className="text-slate-500">
                          {r.pointsCost} pts · Cost {inr(r.costRupees)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleAdminToggleReward(r)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {r.active ? 'Pause' : 'Enable'}
                      </button>
                    </div>
                  ))}
              </div>
            </section>

            {/* All Cafe Expenses */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Receipt className="h-4 w-4 text-indigo-700" />
                All Cafe Expenses ({expenses.length})
              </h2>
              <form
                onSubmit={handleAdminAddExpense}
                className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-5"
              >
                <select
                  value={expShopId}
                  onChange={(e) => setExpShopId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="rewards_promo">Rewards &amp; Promo</option>
                  <option value="supplies">Supplies</option>
                  <option value="staff">Staff</option>
                  <option value="utilities">Utilities</option>
                  <option value="rent">Rent</option>
                  <option value="other">Other</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Expense title"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Amount (₹)"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-800"
                >
                  Log Expense
                </button>
              </form>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 uppercase text-slate-500">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Cafe</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Title</th>
                      <th className="py-2 pr-3 text-right">Amount</th>
                      <th className="py-2 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expenses.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2 pr-3 text-slate-500">{e.expenseDate}</td>
                        <td className="py-2 pr-3 font-semibold text-slate-800">{e.shopName}</td>
                        <td className="py-2 pr-3 capitalize">{e.category.replace('_', ' ')}</td>
                        <td className="py-2 pr-3">{e.title}</td>
                        <td className="tabular-nums py-2 pr-3 text-right font-bold text-rose-700">
                          {inr(e.amountRupees)}
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => void handleAdminDeleteExpense(e.id)}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: CUSTOMERS, GLOBAL TRANSACTIONS & AUDIT */}
        {tab === 'audit' && (
          <div className="space-y-6">
            {/* Customer Directory */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">
                All Registered Customers ({customers.length})
              </h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 uppercase text-slate-500">
                      <th className="py-2 pr-3">Name</th>
                      <th className="py-2 pr-3">QR ID</th>
                      <th className="py-2 pr-3">Mobile</th>
                      <th className="py-2 pr-3">Cafes With Points</th>
                      <th className="py-2">Total Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 pr-3 font-semibold text-slate-900">{c.name}</td>
                        <td className="py-2 pr-3 font-mono">{c.qrCodeId}</td>
                        <td className="py-2 pr-3 text-slate-600">+91 {c.mobileNumber}</td>
                        <td className="tabular-nums py-2 pr-3">{c.activeShops}</td>
                        <td className="tabular-nums py-2 font-bold text-indigo-800">
                          {c.totalPoints} pts
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Global Transactions */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-slate-900">Global Transactions</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadOverview(shopFilter, search);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Bill, QR code, staff"
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Search
                  </button>
                </form>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 uppercase text-slate-500">
                      <th className="py-2 pr-3">Time</th>
                      <th className="py-2 pr-3">Cafe</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Bill / Reward</th>
                      <th className="py-2 pr-3">Amount / Cost</th>
                      <th className="py-2 pr-3">Points</th>
                      <th className="py-2 pr-3">By</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="whitespace-nowrap py-2 pr-3 text-slate-500">
                          {new Date(t.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="whitespace-nowrap py-2 pr-3 font-medium text-slate-800">
                          {t.shopName}
                        </td>
                        <td className="whitespace-nowrap py-2 pr-3 font-mono">
                          {t.customerQrCodeId}
                        </td>
                        <td className="whitespace-nowrap py-2 pr-3 capitalize">{t.type}</td>
                        <td className="py-2 pr-3">{t.billNumber || t.rewardTitle || '—'}</td>
                        <td className="tabular-nums py-2 pr-3">
                          {t.amountRupees > 0
                            ? inr(t.amountRupees)
                            : t.expenseRupees > 0
                              ? `Cost: ${inr(t.expenseRupees)}`
                              : '—'}
                        </td>
                        <td
                          className={`tabular-nums py-2 pr-3 font-bold ${
                            t.points > 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {t.points > 0 ? `+${t.points}` : t.points}
                        </td>
                        <td className="whitespace-nowrap py-2 pr-3 text-slate-600">
                          {t.staffName}
                        </td>
                        <td className="whitespace-nowrap py-2">
                          {t.type === 'earn' && !t.cancelled ? (
                            <button
                              type="button"
                              onClick={() => void handleCancelBill(t)}
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <XCircle className="h-3 w-3" />
                              Cancel
                            </button>
                          ) : t.cancelled ? (
                            <span className="text-slate-400">Cancelled</span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Audit Log + Pre-Launch Checklist */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
                <h2 className="text-base font-bold text-slate-900">
                  System Activity Log ({logs.length})
                </h2>
                <div className="mt-3 max-h-80 overflow-x-auto overflow-y-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 uppercase text-slate-500">
                        <th className="py-2 pr-3">Time</th>
                        <th className="py-2 pr-3">Cafe</th>
                        <th className="py-2 pr-3">Actor</th>
                        <th className="py-2 pr-3">Result</th>
                        <th className="py-2">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {logs.map((l) => (
                        <tr key={l.id}>
                          <td className="whitespace-nowrap py-2 pr-3 text-slate-500">
                            {new Date(l.createdAt).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="whitespace-nowrap py-2 pr-3 text-slate-600">
                            {l.shopName || 'All'}
                          </td>
                          <td className="whitespace-nowrap py-2 pr-3 font-medium text-slate-800">
                            {l.actorName}
                          </td>
                          <td className="whitespace-nowrap py-2 pr-3">
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ${
                                l.success
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {l.success ? 'Done' : 'Blocked'}
                            </span>
                          </td>
                          <td className="py-2 text-slate-700">{l.details}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <CheckSquare className="h-4 w-4 text-indigo-700" />
                  Pre-Launch Operations Checklist
                </h2>
                <ul className="space-y-2.5 text-xs text-slate-700">
                  <li>
                    • Confirm with adviser that RBI prepaid payment rules do not apply (non-cash,
                    non-transferable points).
                  </li>
                  <li>• DPDP customer consent notice active at sign-up.</li>
                  <li>• Verify GST &amp; business registration with CA.</li>
                  <li>• Written agreement confirming each cafe funds its own rewards.</li>
                  <li>• Supabase automated backups enabled &amp; restore drill verified.</li>
                  <li>• 1-week single-cafe pilot reconciliation before onboarding cafes 2–5.</li>
                </ul>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
