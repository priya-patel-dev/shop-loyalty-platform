'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BellRing,
  ChevronDown,
  ChevronUp,
  Clock,
  Gift,
  History,
  QrCode,
  RefreshCw,
  Sparkles,
  Store,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { QrCodeDisplay } from '@/components/QrCodeDisplay';
import type { Customer, SessionUser, ShopWalletSummary, Transaction } from '@/lib/types';

type CustomerTab = 'wallet' | 'history';

interface ActiveOtp {
  id: string;
  shopId: string;
  shopName: string;
  rewardTitle: string;
  devPlainCode: string;
  expiresAt: string;
}

export default function CustomerDashboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<CustomerTab>('wallet');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [driver, setDriver] = useState<string>();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [wallets, setWallets] = useState<ShopWalletSummary[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [activeOtps, setActiveOtps] = useState<ActiveOtp[]>([]);
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [shopFilter, setShopFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const meRes = await fetch('/api/auth/me?role=customer');
      const meData = await meRes.json();
      if (!meData.user || meData.user.role !== 'customer') {
        router.replace('/login?tab=customer');
        return;
      }
      setUser(meData.user);
      setDriver(meData.driver);

      const res = await fetch('/api/customer/dashboard');
      if (!res.ok) {
        router.replace('/login?tab=customer');
        return;
      }
      const data = await res.json();
      setCustomer(data.customer);
      setWallets(data.wallets || []);
      setTransactions(data.transactions || []);
      setActiveOtps(data.activeOtps || []);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const filteredTx = shopFilter
    ? transactions.filter((t) => t.shopId === shopFilter)
    : transactions;

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="min-h-screen">
      <Navbar user={user} driver={driver} />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {customer ? `Welcome, ${customer.name}` : 'My Loyalty Wallet'}
            </h1>
            <p className="text-sm text-slate-600">
              Show your personal QR code at any cafe. Tap a cafe to view its free items and rewards.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Separate Tabs: My QR & Cafes vs Transaction History */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setTab('wallet')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'wallet'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <QrCode className="h-4 w-4" />
            My QR &amp; Cafes
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'history'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <History className="h-4 w-4" />
            Transaction History
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] ${
                tab === 'history' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {transactions.length}
            </span>
          </button>
        </div>

        {/* Active Redemption OTP Requests (Always visible when pending) */}
        {activeOtps.length > 0 && (
          <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
              <BellRing className="h-4 w-4 text-amber-700" />
              Active Redemption Approval OTP
            </div>
            <p className="mt-1 text-xs text-amber-900/80">
              Share this OTP with the cashier ONLY if you want to redeem the reward below.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {activeOtps.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between rounded-xl border border-amber-200 bg-white px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">{o.shopName}</div>
                    <div className="text-xs text-slate-600">Reward: {o.rewardTitle}</div>
                  </div>
                  <div className="rounded-lg bg-amber-100 px-3 py-1.5 font-mono text-2xl font-bold tracking-widest text-amber-950">
                    {o.devPlainCode}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 1: MY QR & CAFES (Click a cafe to reveal its free items / rewards) */}
        {tab === 'wallet' && customer && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Personal QR Code Card */}
            <section className="flex flex-col items-center justify-between rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900">My Personal QR Code</h2>
                <p className="text-xs text-slate-500">
                  Contains a random ID only — your mobile number is never encoded in this QR.
                </p>
              </div>

              <div className="my-5">
                <QrCodeDisplay value={customer.qrCodeId} size={200} />
              </div>

              <div className="w-full space-y-2 rounded-xl bg-slate-50 px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Loyalty ID
                </div>
                <div className="font-mono text-xl font-bold tracking-wider text-emerald-800">
                  {customer.qrCodeId}
                </div>
                <div className="text-xs text-slate-500">
                  Linked mobile: +91 {customer.mobileNumber}
                </div>
              </div>
            </section>

            {/* Separate Cafe Wallets — Free Items Shown On Click */}
            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Points by Cafe</h2>
                <p className="text-xs text-slate-500">
                  Click any cafe below to see its free items and rewards.
                </p>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {wallets.map((w) => {
                  const isOpen = selectedShopId === w.shop.id;
                  const unlockedCount = w.rewards.filter(
                    (r) => w.pointsBalance >= r.pointsCost
                  ).length;

                  return (
                    <div
                      key={w.shop.id}
                      className={`rounded-xl border transition ${
                        isOpen
                          ? 'border-emerald-500 bg-emerald-50/40 shadow-sm sm:col-span-2'
                          : 'border-slate-200 bg-slate-50/60 hover:border-emerald-300 hover:bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedShopId(isOpen ? null : w.shop.id)}
                        className="flex w-full items-center justify-between gap-3 p-4 text-left"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <Store className="h-4 w-4 text-emerald-700" />
                            {w.shop.name}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            1 pt per ₹{w.shop.rupeesPerPoint} ·{' '}
                            {w.shop.pointsExpiryDays
                              ? `${w.shop.pointsExpiryDays}-day expiry`
                              : 'No expiry'}
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {unlockedCount > 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                <Gift className="h-3 w-3" />
                                {unlockedCount} free item{unlockedCount > 1 ? 's' : ''} ready!
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                <Gift className="h-3 w-3" />
                                {w.rewards.length} reward{w.rewards.length === 1 ? '' : 's'}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700">
                              {isOpen ? (
                                <>
                                  Hide <ChevronUp className="h-3.5 w-3.5" />
                                </>
                              ) : (
                                <>
                                  View free items <ChevronDown className="h-3.5 w-3.5" />
                                </>
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="tabular-nums text-2xl font-extrabold text-emerald-800">
                            {w.pointsBalance}
                          </div>
                          <div className="text-[10px] font-semibold uppercase text-slate-400">
                            points
                          </div>
                        </div>
                      </button>

                      {/* Direct 1-Tap Menu & Order Action (Always visible on every cafe card) */}
                      <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 bg-white/70 px-4 py-2">
                        <span className="text-[11px] font-medium text-slate-500">
                          Browse &amp; order from table
                        </span>
                        <Link
                          href={`/menu/${w.shop.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#261810] to-[#3f2616] px-3 py-1 text-[11px] font-bold text-amber-200 shadow-sm hover:opacity-95"
                        >
                          <Sparkles className="h-3 w-3 text-amber-400" />
                          Open 3D Menu
                        </Link>
                      </div>

                      {/* Expanded Free Items / Rewards for Clicked Cafe */}
                      {isOpen && (
                        <div className="border-t border-emerald-200/70 bg-white/90 px-4 pb-4 pt-3">
                          {w.expiringSoonPoints > 0 && (
                            <div className="mb-3 flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                              <Clock className="h-3.5 w-3.5" />
                              {w.expiringSoonPoints} pts expiring within 30 days
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                              Free Items &amp; Rewards at {w.shop.name}
                            </div>
                            <Link
                              href={`/menu/${w.shop.id}`}
                              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#261810] to-[#3f2616] px-3 py-1 text-[11px] font-bold text-amber-200 shadow-sm hover:opacity-95"
                            >
                              <Sparkles className="h-3 w-3 text-amber-400" />
                              View 3D Menu
                            </Link>
                          </div>

                          {w.rewards.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-500">
                              No rewards listed for this cafe yet.
                            </p>
                          ) : (
                            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              {w.rewards.map((r) => {
                                const unlocked = w.pointsBalance >= r.pointsCost;
                                const pct = Math.min(
                                  100,
                                  Math.round((w.pointsBalance / r.pointsCost) * 100)
                                );
                                return (
                                  <div
                                    key={r.id}
                                    className={`rounded-xl border p-3 ${
                                      unlocked
                                        ? 'border-emerald-300 bg-emerald-50/50'
                                        : 'border-slate-200 bg-slate-50/50'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div>
                                        <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                                          <Gift className="h-4 w-4 text-emerald-600" />
                                          {r.title}
                                        </div>
                                        {r.description && (
                                          <p className="mt-0.5 text-xs text-slate-500">
                                            {r.description}
                                          </p>
                                        )}
                                      </div>
                                      <span
                                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                          unlocked
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-slate-200 text-slate-700'
                                        }`}
                                      >
                                        {unlocked ? 'Ready!' : `${r.pointsCost} pts`}
                                      </span>
                                    </div>

                                    <div className="mt-2.5">
                                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                                        <div
                                          className="h-full rounded-full bg-emerald-600 transition-all"
                                          style={{ width: `${pct}%` }}
                                        />
                                      </div>
                                      <div className="mt-1 text-[11px] text-slate-600">
                                        {unlocked
                                          ? `You can redeem this for ${r.pointsCost} pts at the counter.`
                                          : `${r.pointsCost - w.pointsBalance} more pts needed (${w.pointsBalance}/${r.pointsCost})`}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: SEPARATE TRANSACTION HISTORY TAB */}
        {tab === 'history' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Transaction History</h2>
                <p className="text-xs text-slate-500">
                  Complete record of your earned, redeemed, cancelled, and expired points across all
                  cafes.
                </p>
              </div>
              <select
                value={shopFilter}
                onChange={(e) => setShopFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="">All cafes</option>
                {wallets.map((w) => (
                  <option key={w.shop.id} value={w.shop.id}>
                    {w.shop.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4">
              {filteredTx.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No transactions yet. Show your QR code at any participating cafe to start earning!
                </p>
              ) : (
                <>
                  {/* Mobile stacked cards (zero horizontal scroll on phones) */}
                  <div className="space-y-2.5 sm:hidden">
                    {filteredTx.map((tx) => (
                      <div
                        key={tx.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-slate-900">{tx.shopName}</div>
                            <div className="text-[11px] text-slate-500">
                              {formatTime(tx.createdAt)}
                            </div>
                          </div>
                          <div
                            className={`tabular-nums text-base font-extrabold ${
                              tx.points > 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {tx.points > 0 ? `+${tx.points} pts` : `${tx.points} pts`}
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2 text-xs">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                              tx.type === 'earn'
                                ? 'bg-emerald-100 text-emerald-800'
                                : tx.type === 'redeem'
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {tx.type}
                            {tx.cancelled ? ' (cancelled)' : ''}
                          </span>
                          <span className="truncate text-slate-700">
                            {tx.rewardTitle || tx.note || tx.billNumber || '—'}
                            {tx.amountRupees > 0 ? ` · ₹${tx.amountRupees}` : ''}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop table */}
                  <div className="hidden overflow-x-auto sm:block">
                    <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2.5 pr-4">Time</th>
                      <th className="py-2.5 pr-4">Cafe</th>
                      <th className="py-2.5 pr-4">Type</th>
                      <th className="py-2.5 pr-4">Details</th>
                      <th className="py-2.5 pr-4">Amount</th>
                      <th className="py-2.5 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTx.map((tx) => (
                      <tr key={tx.id}>
                        <td className="whitespace-nowrap py-2.5 pr-4 text-xs text-slate-500">
                          {formatTime(tx.createdAt)}
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-4 font-medium text-slate-800">
                          {tx.shopName}
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-4">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                              tx.type === 'earn'
                                ? 'bg-emerald-50 text-emerald-700'
                                : tx.type === 'redeem'
                                  ? 'bg-sky-50 text-sky-700'
                                  : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {tx.type}
                            {tx.cancelled ? ' (cancelled)' : ''}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-slate-700">
                          {tx.rewardTitle || tx.note || tx.billNumber || '—'}
                        </td>
                        <td className="tabular-nums whitespace-nowrap py-2.5 pr-4 text-xs text-slate-600">
                          {tx.amountRupees > 0 ? `₹${tx.amountRupees}` : '—'}
                        </td>
                        <td
                          className={`tabular-nums whitespace-nowrap py-2.5 text-right font-bold ${
                            tx.points > 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {tx.points > 0 ? `+${tx.points}` : tx.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                  </div>
                </>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
