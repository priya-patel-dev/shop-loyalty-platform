'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BriefcaseBusiness,
  Download,
  Gift,
  IndianRupee,
  Receipt,
  Settings2,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { CafeOrdersPanel } from '@/components/CafeOrdersPanel';
import { OwnerMenuCreator } from '@/components/OwnerMenuCreator';
import { Toast, type ToastMessage } from '@/components/Toast';
import { WeekRangeBar } from '@/components/WeekRangeBar';
import { buildCsv } from '@/lib/csv';
import { getRecentWeekOptions } from '@/lib/date-weeks';
import type {
  ActivityLog,
  CafeExpense,
  CashierPerformanceSummary,
  ExpenseCategory,
  MenuItem,
  Reward,
  SessionUser,
  Shop,
  ShopCustomerSummary,
  ShopMetrics,
  StaffMember,
  Transaction,
} from '@/lib/types';

type OwnerTab = 'financials' | 'customers' | 'menu' | 'settings';

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rewards_promo: 'Rewards & Promo',
  supplies: 'Cafe Supplies',
  staff: 'Staff & Payroll',
  utilities: 'Electricity & Utilities',
  rent: 'Rent & Maintenance',
  other: 'Other',
};

const inr = (n: number) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function ShopOwnerPage() {
  const router = useRouter();
  const [tab, setTab] = useState<OwnerTab>('financials');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [driver, setDriver] = useState<string>();
  const [shop, setShop] = useState<Shop | null>(null);
  const [metrics, setMetrics] = useState<ShopMetrics | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [expenses, setExpenses] = useState<CafeExpense[]>([]);
  const [customers, setCustomers] = useState<ShopCustomerSummary[]>([]);
  const [cashierPerf, setCashierPerf] = useState<CashierPerformanceSummary[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Weekly / 30-day data switcher
  const weeks = useMemo(() => getRecentWeekOptions(new Date(), 30), []);
  const [rangeMode, setRangeMode] = useState<'weekly' | 'all30d'>('weekly');
  const [weekIndex, setWeekIndex] = useState<number>(0);

  // Rules form
  const [rupeesPerPoint, setRupeesPerPoint] = useState('10');
  const [expiryDays, setExpiryDays] = useState('180');

  // New expense form
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('supplies');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expNote, setExpNote] = useState('');

  // New reward form
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardDesc, setRewardDesc] = useState('');
  const [rewardCost, setRewardCost] = useState('100');
  const [rewardRupees, setRewardRupees] = useState('40');

  // New cashier form
  const [cashierName, setCashierName] = useState('');
  const [cashierEmail, setCashierEmail] = useState('');
  const [cashierPassword, setCashierPassword] = useState('');

  const loadDashboard = useCallback(
    async (
      query = '',
      overrideMode?: 'weekly' | 'all30d',
      overrideWeekIdx?: number
    ) => {
      const meRes = await fetch('/api/auth/me?role=shop_owner');
      const meData = await meRes.json();
      if (!meData.user || meData.user.role !== 'shop_owner') {
        router.replace('/login?tab=owner');
        return;
      }

      setUser(meData.user);
      setDriver(meData.driver);

      const activeMode = overrideMode ?? rangeMode;
      const activeWeekIdx = overrideWeekIdx ?? weekIndex;
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (activeMode === 'weekly' && weeks[activeWeekIdx]) {
        const w = weeks[activeWeekIdx];
        params.set('fromIso', w.fromIso);
        params.set('toIso', w.toIso);
        params.set('fromDate', w.fromDate);
        params.set('toDate', w.toDate);
      }

      const qs = params.toString();
      const url = qs ? `/api/owner/dashboard?${qs}` : '/api/owner/dashboard';
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      setShop(data.shop);
      setMetrics(data.metrics);
      setRewards(data.rewards || []);
      setMenuItems(data.menuItems || []);
      setStaff(data.staff || []);
      setExpenses(data.expenses || []);
      setCustomers(data.customers || []);
      setCashierPerf(data.cashierPerformance || []);
      setTransactions(data.transactions || []);
      setLogs(data.logs || []);
      if (data.shop) {
        setRupeesPerPoint(String(data.shop.rupeesPerPoint));
        setExpiryDays(data.shop.pointsExpiryDays == null ? '' : String(data.shop.pointsExpiryDays));
      }
    },
    [router, rangeMode, weekIndex, weeks]
  );

  useEffect(() => {
    void loadDashboard(search, rangeMode, weekIndex);
  }, [loadDashboard, rangeMode, weekIndex]);

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    const res = await fetch('/api/owner/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: expCategory,
        title: expTitle,
        amountRupees: Number(expAmount),
        expenseDate: expDate,
        note: expNote.trim() || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Could not record expense.' });
      return;
    }
    setExpTitle('');
    setExpAmount('');
    setExpNote('');
    setToast({ type: 'success', text: `Recorded expense "${data.expense.title}" (${inr(data.expense.amountRupees)}).` });
    await loadDashboard(search);
  }

  async function handleDeleteExpense(expense: CafeExpense) {
    setToast(null);
    const res = await fetch(`/api/owner/expenses/${expense.id}`, { method: 'DELETE' });
    if (res.ok) {
      setToast({ type: 'success', text: `Deleted expense "${expense.title}".` });
      await loadDashboard(search);
    }
  }

  async function handleSaveRules(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    const res = await fetch('/api/owner/rules', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rupeesPerPoint: Number(rupeesPerPoint),
        pointsExpiryDays: expiryDays.trim() === '' ? null : Number(expiryDays),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Failed to update rules.' });
      return;
    }
    setToast({ type: 'success', text: 'Cafe earning and expiry rules updated.' });
    await loadDashboard(search);
  }

  async function handleAddReward(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    const res = await fetch('/api/owner/rewards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: rewardTitle,
        description: rewardDesc,
        pointsCost: Number(rewardCost),
        costRupees: Number(rewardRupees),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Could not add reward.' });
      return;
    }
    setRewardTitle('');
    setRewardDesc('');
    setRewardCost('100');
    setRewardRupees('40');
    setToast({ type: 'success', text: `Reward "${data.reward.title}" added.` });
    await loadDashboard(search);
  }

  async function handleToggleReward(r: Reward) {
    const res = await fetch(`/api/owner/rewards/${r.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !r.active }),
    });
    if (res.ok) {
      setToast({
        type: 'success',
        text: `Reward "${r.title}" ${r.active ? 'paused' : 'activated'}.`,
      });
      await loadDashboard(search);
    }
  }

  async function handleAddCashier(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    const res = await fetch('/api/owner/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cashierName,
        email: cashierEmail,
        password: cashierPassword,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Could not add cashier.' });
      return;
    }
    setCashierName('');
    setCashierEmail('');
    setCashierPassword('');
    setToast({ type: 'success', text: `Staff cashier ${data.staff.name} created.` });
    await loadDashboard(search);
  }

  async function handleToggleCashier(member: StaffMember) {
    const res = await fetch(`/api/owner/staff/${member.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !member.active }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Update failed.' });
      return;
    }
    setToast({
      type: 'success',
      text: `${member.name} ${member.active ? 'deactivated' : 'reactivated'}.`,
    });
    await loadDashboard(search);
  }

  async function handleCancelBill(tx: Transaction) {
    setToast(null);
    const res = await fetch('/api/owner/cancel-bill', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transactionId: tx.id,
        reason: 'Cancelled by cafe owner',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ type: 'error', text: data.error || 'Could not cancel bill.' });
      return;
    }
    setToast({
      type: 'success',
      text: `Cancelled bill ${tx.billNumber} and recorded reversal (${data.transaction.points} pts).`,
    });
    await loadDashboard(search);
  }

  function exportCsv(filename: string, headers: string[], rows: unknown[][]) {
    const csv = buildCsv(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const netAfterExpense = metrics
    ? metrics.totalSalesRupees - metrics.totalExpenseRupees
    : 0;
  const rewardCostPct =
    metrics && metrics.totalSalesRupees > 0
      ? ((metrics.rewardExpenseRupees / metrics.totalSalesRupees) * 100).toFixed(1)
      : '0.0';

  const expenseByCategory = expenses.reduce<Record<string, number>>((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + e.amountRupees;
    return acc;
  }, {});

  return (
    <div className="min-h-screen bg-amber-50/30">
      <Navbar user={user} driver={driver} />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Owner Header Banner */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-900/15 bg-gradient-to-r from-amber-900 via-amber-800 to-stone-900 px-6 py-5 text-white shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
              <BriefcaseBusiness className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-200">
                Cafe Owner Dashboard · Exclusive to Your Cafe
              </div>
              <h1 className="text-2xl font-bold">{shop?.name || 'Loading…'}</h1>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                exportCsv(
                  `${(shop?.name || 'cafe').toLowerCase().replace(/\s+/g, '-')}-expenses.csv`,
                  ['Date', 'Category', 'Title', 'Amount (INR)', 'Recorded By', 'Note'],
                  expenses.map((e) => [
                    e.expenseDate,
                    CATEGORY_LABELS[e.category],
                    e.title,
                    e.amountRupees,
                    e.recordedByName,
                    e.note || '',
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5" />
              Export Expenses CSV
            </button>
            <button
              type="button"
              onClick={() =>
                exportCsv(
                  `${(shop?.name || 'cafe').toLowerCase().replace(/\s+/g, '-')}-transactions.csv`,
                  ['Time', 'Customer', 'QR ID', 'Type', 'Bill / Reward', 'Sale (INR)', 'Reward Cost (INR)', 'Points', 'Staff'],
                  transactions.map((t) => [
                    t.createdAt,
                    t.customerName || '',
                    t.customerQrCodeId || '',
                    t.type,
                    t.billNumber || t.rewardTitle || '',
                    t.amountRupees,
                    t.expenseRupees,
                    t.points,
                    t.staffName,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export Bills CSV
            </button>
          </div>
        </section>

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: 'financials' as const, label: 'Expenses & Cafe Financials', icon: IndianRupee },
            { id: 'customers' as const, label: 'Customers & Bills Ledger', icon: Users },
            { id: 'menu' as const, label: '3D Digital Menu', icon: Sparkles },
            { id: 'settings' as const, label: 'Rules, Rewards & Staff', icon: Settings2 },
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
                    ? 'bg-amber-800 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Weekly / Last 30 Days Filter Bar */}
        {tab !== 'menu' && (
          <WeekRangeBar
            mode={rangeMode}
            weekIndex={weekIndex}
            weeks={weeks}
            accent="amber"
            onModeChange={(nextMode) => setRangeMode(nextMode)}
            onWeekChange={(nextIdx) => setWeekIndex(nextIdx)}
          />
        )}

        <Toast message={toast} onClose={() => setToast(null)} />

        {/* Headline Financial & Expense KPIs (Always visible on data tabs) */}
        {tab !== 'menu' && metrics && (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Cafe Sales</span>
                <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-emerald-800">
                {inr(metrics.totalSalesRupees)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">{metrics.billsCount} valid bills</div>
            </div>

            <div className="rounded-2xl border border-rose-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Total Expense</span>
                <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-rose-800">
                {inr(metrics.totalExpenseRupees)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Rewards {inr(metrics.rewardExpenseRupees)} + Ops {inr(metrics.manualExpenseRupees)}
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Reward Expense</div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-amber-900">
                {inr(metrics.rewardExpenseRupees)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {metrics.rewardsRedeemed} redeemed · {rewardCostPct}% of sales
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Pending Liability</div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-slate-900">
                {inr(metrics.estimatedLiabilityRupees)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {metrics.activePointsLiability} unredeemed pts
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Net (Sales − Exp)</div>
              <div
                className={`tabular-nums mt-1 text-xl font-extrabold ${
                  netAfterExpense >= 0 ? 'text-emerald-800' : 'text-rose-700'
                }`}
              >
                {inr(netAfterExpense)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">Recorded bills minus expenses</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Cafe Customers</div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-slate-900">
                {metrics.customersCount}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {metrics.repeatCustomersCount} repeat visitors
              </div>
            </div>
          </section>
        )}

        {/* TAB 1: EXPENSES & CAFE FINANCIALS */}
        {tab === 'financials' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Record New Cafe Expense */}
              <section className="min-w-0 rounded-2xl border border-amber-200/80 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Receipt className="h-4 w-4 text-amber-700" />
                  Record Cafe Expense
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Log supplies, promo printing, staff, utilities, or other cafe costs.
                </p>
                <form onSubmit={handleAddExpense} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Category</label>
                    <select
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Expense Title
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Milk & Coffee Beans Restock"
                      value={expTitle}
                      onChange={(e) => setExpTitle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Amount (₹)
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="0.01"
                        required
                        placeholder="1200"
                        value={expAmount}
                        onChange={(e) => setExpAmount(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Date</label>
                      <input
                        type="date"
                        required
                        value={expDate}
                        onChange={(e) => setExpDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Optional Note
                    </label>
                    <input
                      type="text"
                      placeholder="Vendor or receipt ref"
                      value={expNote}
                      onChange={(e) => setExpNote(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-amber-800 py-2.5 text-xs font-bold text-white hover:bg-amber-900"
                  >
                    Save Expense
                  </button>
                </form>
              </section>

              {/* Expense Breakdown + Ledger */}
              <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Cafe Expense Ledger ({expenses.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Reward redemptions are automatically tracked above; manual cafe expenses are
                      listed below.
                    </p>
                  </div>
                </div>

                {Object.keys(expenseByCategory).length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {Object.entries(expenseByCategory).map(([cat, amt]) => (
                      <div
                        key={cat}
                        className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs"
                      >
                        <span className="text-slate-600">
                          {CATEGORY_LABELS[cat as ExpenseCategory] || cat}:
                        </span>{' '}
                        <strong className="tabular-nums text-amber-950">{inr(amt)}</strong>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4 overflow-x-auto">
                  {expenses.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">
                      No manual cafe expenses logged yet.
                    </p>
                  ) : (
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 uppercase text-slate-500">
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3">Category</th>
                          <th className="py-2 pr-3">Description</th>
                          <th className="py-2 pr-3 text-right">Amount</th>
                          <th className="py-2 text-right">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {expenses.map((e) => (
                          <tr key={e.id}>
                            <td className="whitespace-nowrap py-2.5 pr-3 text-slate-500">
                              {e.expenseDate}
                            </td>
                            <td className="whitespace-nowrap py-2.5 pr-3">
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
                                {CATEGORY_LABELS[e.category]}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="font-semibold text-slate-800">{e.title}</div>
                              {e.note && <div className="text-[11px] text-slate-500">{e.note}</div>}
                            </td>
                            <td className="tabular-nums whitespace-nowrap py-2.5 pr-3 text-right font-bold text-rose-700">
                              {inr(e.amountRupees)}
                            </td>
                            <td className="whitespace-nowrap py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => void handleDeleteExpense(e)}
                                className="inline-flex items-center rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                                title="Delete expense"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            </div>

            {/* Cashier Performance Breakdown */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">
                Staff / Cashier Performance ({shop?.name})
              </h2>
              <p className="text-xs text-slate-500">
                See how much billing volume, points, and reward expense each staff member handled.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 uppercase text-slate-500">
                      <th className="py-2 pr-4">Staff Member</th>
                      <th className="py-2 pr-4">Bills Recorded</th>
                      <th className="py-2 pr-4">Sales Volume</th>
                      <th className="py-2 pr-4">Points Issued</th>
                      <th className="py-2 pr-4">Redemptions</th>
                      <th className="py-2">Reward Expense</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cashierPerf.map((p) => (
                      <tr key={p.staffId}>
                        <td className="py-2.5 pr-4">
                          <div className="font-semibold text-slate-900">{p.staffName}</div>
                          <div className="text-[11px] text-slate-500">{p.email}</div>
                        </td>
                        <td className="tabular-nums py-2.5 pr-4 font-medium">{p.billsCount}</td>
                        <td className="tabular-nums py-2.5 pr-4 font-bold text-emerald-700">
                          {inr(p.salesRupees)}
                        </td>
                        <td className="tabular-nums py-2.5 pr-4">{p.pointsIssued} pts</td>
                        <td className="tabular-nums py-2.5 pr-4">{p.redemptionsCount}</td>
                        <td className="tabular-nums py-2.5 font-semibold text-rose-700">
                          {inr(p.rewardExpenseRupees)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: CUSTOMERS & BILLS */}
        {tab === 'customers' && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">
                Cafe Customers ({customers.length})
              </h2>
              <p className="text-xs text-slate-500">
                Customers who have earned or redeemed points at {shop?.name}.
              </p>
              <div className="mt-4 overflow-x-auto">
                {customers.length === 0 ? (
                  <p className="py-4 text-sm text-slate-500">No customers at this cafe yet.</p>
                ) : (
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 uppercase text-slate-500">
                        <th className="py-2 pr-4">Customer</th>
                        <th className="py-2 pr-4">QR ID</th>
                        <th className="py-2 pr-4">Visits</th>
                        <th className="py-2 pr-4">Total Spend</th>
                        <th className="py-2 pr-4">Points Balance</th>
                        <th className="py-2">Last Visit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {customers.map((c) => (
                        <tr key={c.customerId}>
                          <td className="py-2.5 pr-4 font-semibold text-slate-900">
                            {c.name}{' '}
                            <span className="font-normal text-slate-400">({c.maskedMobile})</span>
                          </td>
                          <td className="py-2.5 pr-4 font-mono">{c.qrCodeId}</td>
                          <td className="tabular-nums py-2.5 pr-4">{c.visitsCount}</td>
                          <td className="tabular-nums py-2.5 pr-4 font-bold text-emerald-700">
                            {inr(c.totalSpendRupees)}
                          </td>
                          <td className="tabular-nums py-2.5 pr-4 font-bold text-amber-900">
                            {c.pointsBalance} pts
                          </td>
                          <td className="whitespace-nowrap py-2.5 text-slate-500">
                            {c.lastVisitAt
                              ? new Date(c.lastVisitAt).toLocaleDateString('en-IN')
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            {/* Transactions + Bill Cancellation */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">All Cafe Transactions</h2>
                  <p className="text-xs text-slate-500">
                    Cancelling a bill adds a reversal transaction without deleting audit history.
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadDashboard(search);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Bill, QR ID, staff"
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Filter
                  </button>
                </form>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 uppercase text-slate-500">
                      <th className="py-2 pr-3">Time</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Bill / Reward</th>
                      <th className="py-2 pr-3">Sale / Cost</th>
                      <th className="py-2 pr-3">Points</th>
                      <th className="py-2 pr-3">By</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="whitespace-nowrap py-2.5 pr-3 text-slate-500">
                          {new Date(t.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-3">
                          <div className="font-semibold text-slate-800">{t.customerName}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {t.customerQrCodeId}
                          </div>
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-3 capitalize">{t.type}</td>
                        <td className="py-2.5 pr-3">{t.billNumber || t.rewardTitle || '—'}</td>
                        <td className="tabular-nums whitespace-nowrap py-2.5 pr-3">
                          {t.amountRupees > 0
                            ? inr(t.amountRupees)
                            : t.expenseRupees > 0
                              ? `Cost: ${inr(t.expenseRupees)}`
                              : '—'}
                        </td>
                        <td
                          className={`tabular-nums whitespace-nowrap py-2.5 pr-3 font-bold ${
                            t.points > 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {t.points > 0 ? `+${t.points}` : t.points}
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-3 text-slate-600">
                          {t.staffName}
                        </td>
                        <td className="whitespace-nowrap py-2.5">
                          {t.type === 'earn' && !t.cancelled ? (
                            <button
                              type="button"
                              onClick={() => void handleCancelBill(t)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancel bill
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
          </div>
        )}

        {/* TAB: 3D DIGITAL MENU CREATOR & LIVE ORDERS */}
        {tab === 'menu' && (
          <div className="space-y-6">
            <CafeOrdersPanel
              accent="amber"
              onNotify={(type, text) => setToast({ type, text })}
            />
            <OwnerMenuCreator
              shop={shop}
              menuItems={menuItems}
              onRefresh={() => loadDashboard(search, rangeMode, weekIndex)}
              onNotify={(type, text) => setToast({ type, text })}
            />
          </div>
        )}

        {/* TAB 3: RULES, REWARDS & STAFF */}
        {tab === 'settings' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Settings2 className="h-4 w-4 text-amber-700" />
                  Earning Rate &amp; Expiry Policy
                </h2>
                <form onSubmit={handleSaveRules} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Rupees (₹) per 1 Point
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      required
                      value={rupeesPerPoint}
                      onChange={(e) => setRupeesPerPoint(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Points Expiry (Days, blank = never)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={expiryDays}
                      onChange={(e) => setExpiryDays(e.target.value)}
                      placeholder="180"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="rounded-xl bg-amber-800 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-900"
                    >
                      Save Cafe Rules
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <UserPlus className="h-4 w-4 text-amber-700" />
                  Manage Counter Staff (Cashiers)
                </h2>
                <div className="mt-3 divide-y divide-slate-100">
                  {staff.map((s) => (
                    <div key={s.id} className="flex items-center justify-between py-2 text-xs">
                      <div>
                        <span className="font-semibold text-slate-900">{s.name}</span>{' '}
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-600">
                          {s.role === 'cashier' ? 'Staff' : 'Owner'}
                        </span>
                        <div className="text-slate-500">{s.email}</div>
                      </div>
                      {s.role === 'cashier' && (
                        <button
                          type="button"
                          onClick={() => void handleToggleCashier(s)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            s.active
                              ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {s.active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddCashier}
                  className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-3"
                >
                  <input
                    type="text"
                    required
                    placeholder="Cashier name"
                    value={cashierName}
                    onChange={(e) => setCashierName(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="email"
                    required
                    placeholder="staff2@cafe.in"
                    value={cashierEmail}
                    onChange={(e) => setCashierEmail(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Password (6+ chars)"
                    value={cashierPassword}
                    onChange={(e) => setCashierPassword(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 sm:col-span-3"
                  >
                    Create Staff (Cashier) Account
                  </button>
                </form>
              </section>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Gift className="h-4 w-4 text-amber-700" />
                Rewards Catalog &amp; Cost per Redemption (₹)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Set each reward&apos;s rupee cost so every redemption automatically updates your
                Reward Expense total.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {rewards.map((r) => (
                  <div
                    key={r.id}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-4 ${
                      r.active
                        ? 'border-slate-200 bg-slate-50/50'
                        : 'border-slate-200 bg-slate-100 opacity-60'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-slate-900">{r.title}</div>
                      {r.description && (
                        <div className="mt-0.5 text-xs text-slate-500">{r.description}</div>
                      )}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                          {r.pointsCost} pts
                        </span>
                        <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                          Cafe cost: {inr(r.costRupees)}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleReward(r)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {r.active ? 'Pause' : 'Enable'}
                    </button>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddReward}
                className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-5"
              >
                <input
                  type="text"
                  required
                  placeholder="Reward title"
                  value={rewardTitle}
                  onChange={(e) => setRewardTitle(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Description"
                  value={rewardDesc}
                  onChange={(e) => setRewardDesc(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Points needed"
                  value={rewardCost}
                  onChange={(e) => setRewardCost(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  placeholder="Cafe cost (₹)"
                  value={rewardRupees}
                  onChange={(e) => setRewardRupees(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-amber-800 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-900"
                >
                  Add Reward
                </button>
              </form>
            </section>

            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">Cafe Security &amp; Audit Log</h2>
              <div className="mt-3 max-h-64 overflow-x-auto overflow-y-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 uppercase text-slate-500">
                      <th className="py-2 pr-3">Time</th>
                      <th className="py-2 pr-3">Actor</th>
                      <th className="py-2 pr-3">Status</th>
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
                        <td className="whitespace-nowrap py-2 pr-3 font-medium text-slate-800">
                          {l.actorName}
                        </td>
                        <td className="whitespace-nowrap py-2 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              l.success ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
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
          </div>
        )}
      </main>
    </div>
  );
}
