'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Gift, Loader2, PlusCircle, ScanLine, Send, WifiOff } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { CafeOrdersPanel } from '@/components/CafeOrdersPanel';
import { QrCameraScanner } from '@/components/QrCameraScanner';
import { Toast, type ToastMessage } from '@/components/Toast';
import type { Reward, SessionUser, Shop, Transaction } from '@/lib/types';

interface FoundCustomer {
  id: string;
  name: string;
  qrCodeId: string;
  maskedMobile: string;
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `earn-${crypto.randomUUID()}`;
  }
  return `earn-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// Matches full Loyalty QR codes (e.g. LP-ASHA01, LP-8K4M2X9P) or 10-digit mobile numbers
function isCompleteLookupCode(val: string): boolean {
  const s = val.trim();
  return /^LP-[A-Z0-9]{6,12}$/i.test(s) || /^[0-9]{10}$/.test(s);
}

export default function StaffCashierPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [driver, setDriver] = useState<string>();
  const [shop, setShop] = useState<Shop | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [recentTx, setRecentTx] = useState<Transaction[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Lookup state
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [customer, setCustomer] = useState<FoundCustomer | null>(null);
  const [balance, setBalance] = useState<number>(0);
  const lastLookedUpRef = useRef<string>('');
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  // Earn state (no bill number needed!)
  const [amountRupees, setAmountRupees] = useState('');
  const [note, setNote] = useState('');
  const [idemKey, setIdemKey] = useState<string>(() => makeIdempotencyKey());
  const [submittingEarn, setSubmittingEarn] = useState(false);

  // Redeem state
  const [selectedRewardId, setSelectedRewardId] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpSentInfo, setOtpSentInfo] = useState<string | null>(null);
  const [submittingRedeem, setSubmittingRedeem] = useState(false);

  const refreshRecent = useCallback(async () => {
    const res = await fetch('/api/cashier/recent');
    if (res.ok) {
      const data = await res.json();
      setShop(data.shop);
      setRewards(data.rewards || []);
      setRecentTx(data.transactions || []);
      setSelectedRewardId((prev) => prev || data.rewards?.[0]?.id || '');
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const meRes = await fetch('/api/auth/me?role=cashier');
      const meData = await meRes.json();
      if (!active) return;
      if (!meData.user || meData.user.role !== 'cashier') {
        router.replace('/login?tab=staff');
        return;
      }
      setUser(meData.user);
      setDriver(meData.driver);
      await refreshRecent();
    }
    void init();
    return () => {
      active = false;
    };
  }, [router, refreshRecent]);

  const lookupCustomer = useCallback(async (queryValue: string) => {
    const q = queryValue.trim();
    if (!q) return;
    lastLookedUpRef.current = q.toUpperCase();
    setLookingUp(true);
    setToast(null);
    setOtpSentInfo(null);
    setOtpInput('');

    try {
      const res = await fetch(`/api/cashier/lookup?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) {
        setCustomer(null);
        setBalance(0);
        setToast({ type: 'error', text: data.error || 'Customer not found.' });
        return;
      }

      setCustomer(data.customer);
      setBalance(data.pointsBalance);
      setRewards(data.rewards || []);
      if (data.rewards?.length) {
        setSelectedRewardId(data.rewards[0].id);
      }
      setToast({
        type: 'success',
        text: `Opened ${data.customer.name} (${data.customer.qrCodeId}) — ${data.pointsBalance} pts at ${data.shop?.name}.`,
      });
      // Automatically focus Amount input so cashier can immediately type the bill amount
      setTimeout(() => amountInputRef.current?.focus(), 60);
    } finally {
      setLookingUp(false);
    }
  }, []);

  // Auto-open customer as soon as a full QR code or 10-digit mobile number is scanned/typed
  useEffect(() => {
    const cleaned = lookupQuery.trim();
    if (!isCompleteLookupCode(cleaned)) return;
    if (cleaned.toUpperCase() === lastLookedUpRef.current) return;

    const timer = setTimeout(() => {
      void lookupCustomer(cleaned);
    }, 180);
    return () => clearTimeout(timer);
  }, [lookupQuery, lookupCustomer]);

  async function handleEarnSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customer) return;
    setSubmittingEarn(true);
    setToast(null);

    try {
      const res = await fetch('/api/cashier/earn', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idemKey,
        },
        body: JSON.stringify({
          customerId: customer.id,
          amountRupees: Number(amountRupees),
          note: note.trim() || undefined,
          idempotencyKey: idemKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: 'error', text: data.error || 'Could not add points.' });
        return;
      }

      setBalance(data.walletBalance);
      setAmountRupees('');
      setNote('');
      setIdemKey(makeIdempotencyKey());
      setToast({
        type: 'success',
        text: `Added +${data.transaction.points} pts for ₹${data.transaction.amountRupees}. New balance: ${data.walletBalance} pts.`,
      });
      await refreshRecent();
    } finally {
      setSubmittingEarn(false);
    }
  }

  async function handleSendRedeemOtp() {
    if (!customer || !selectedRewardId) return;
    setSubmittingRedeem(true);
    setToast(null);
    try {
      const res = await fetch('/api/cashier/redeem/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customer.id,
          rewardId: selectedRewardId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: 'error', text: data.error || 'Could not send OTP.' });
        return;
      }
      setOtpSentInfo(
        data.devOtp
          ? `${data.message} (Dev mode OTP also visible on Customer dashboard: ${data.devOtp})`
          : data.message
      );
      setToast({ type: 'success', text: data.message });
    } finally {
      setSubmittingRedeem(false);
    }
  }

  async function handleConfirmRedeem(e: React.FormEvent) {
    e.preventDefault();
    if (!customer || !selectedRewardId) return;
    setSubmittingRedeem(true);
    setToast(null);
    try {
      const res = await fetch('/api/cashier/redeem/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customer.id,
          rewardId: selectedRewardId,
          otp: otpInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: 'error', text: data.error || 'Redemption failed.' });
        return;
      }

      setBalance(data.walletBalance);
      setOtpInput('');
      setOtpSentInfo(null);
      setToast({
        type: 'success',
        text: `Redeemed "${data.reward.title}" (-${data.reward.pointsCost} pts). Apply the reward on the bill now! Remaining balance: ${data.walletBalance} pts.`,
      });
      await refreshRecent();
    } finally {
      setSubmittingRedeem(false);
    }
  }

  const previewPts =
    shop && Number(amountRupees) > 0 ? Math.floor(Number(amountRupees) / shop.rupeesPerPoint) : 0;

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const myTodayBills = recentTx.filter(
    (t) => t.type === 'earn' && !t.cancelled && t.createdAt.startsWith(todayPrefix)
  ).length;
  const myTodayRedeems = recentTx.filter(
    (t) => t.type === 'redeem' && t.createdAt.startsWith(todayPrefix)
  ).length;

  return (
    <div className="min-h-screen bg-sky-50/40">
      <Navbar user={user} driver={driver} />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Staff / Cashier Locked Counter Header */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-800/20 bg-gradient-to-r from-sky-900 to-sky-800 px-6 py-5 text-white shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
              <ScanLine className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-sky-200">
                Staff Counter POS · Locked to Your Cafe
              </div>
              <h1 className="text-xl font-bold">{shop?.name || user?.shopName || 'Loading…'}</h1>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 text-xs">
            {shop && (
              <div className="rounded-xl bg-white/10 px-3.5 py-2">
                <div className="text-[10px] uppercase text-sky-200">Earning Rate</div>
                <div className="font-bold">1 pt / ₹{shop.rupeesPerPoint}</div>
              </div>
            )}
            <div className="rounded-xl bg-white/10 px-3.5 py-2">
              <div className="text-[10px] uppercase text-sky-200">Today&apos;s Entries</div>
              <div className="tabular-nums font-bold">{myTodayBills}</div>
            </div>
            <div className="rounded-xl bg-white/10 px-3.5 py-2">
              <div className="text-[10px] uppercase text-sky-200">Today&apos;s Rewards</div>
              <div className="tabular-nums font-bold">{myTodayRedeems}</div>
            </div>
          </div>
        </section>

        <Toast message={toast} onClose={() => setToast(null)} />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Step 1: Auto-Open Customer on QR Scan or Mobile */}
          <section className="min-w-0 space-y-4 rounded-2xl border border-sky-200/70 bg-white p-5 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900">1. Scan Customer QR</h2>
              <p className="text-xs text-slate-500">
                Scan QR with camera or enter QR ID / 10-digit mobile number — customer opens
                automatically.
              </p>
            </div>

            <QrCameraScanner
              onScan={(code) => {
                setLookupQuery(code);
                void lookupCustomer(code);
              }}
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void lookupCustomer(lookupQuery);
              }}
              className="relative"
            >
              <input
                type="text"
                value={lookupQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setLookupQuery(val);
                  if (!val.trim()) {
                    lastLookedUpRef.current = '';
                  }
                }}
                placeholder="Scan QR, LP-ASHA01, or mobile"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-9 text-sm focus:border-sky-600 focus:outline-none"
              />
              {lookingUp && (
                <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-sky-700" />
              )}
            </form>

            {customer ? (
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold uppercase tracking-wide text-sky-800">
                    Active Customer
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomer(null);
                      setBalance(0);
                      setLookupQuery('');
                      lastLookedUpRef.current = '';
                    }}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Clear
                  </button>
                </div>
                <div className="mt-1 text-lg font-bold text-slate-900">{customer.name}</div>
                <div className="text-xs text-slate-600">
                  ID: <span className="font-mono font-semibold">{customer.qrCodeId}</span> · Mobile:{' '}
                  {customer.maskedMobile}
                </div>
                <div className="mt-3 flex items-baseline justify-between border-t border-sky-200/80 pt-3">
                  <span className="text-xs text-slate-600">Balance at {shop?.name}</span>
                  <span className="tabular-nums text-2xl font-extrabold text-sky-900">
                    {balance} pts
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                Scan a QR code or enter a 10-digit mobile number to open the customer automatically.
              </div>
            )}
          </section>

          {/* Step 2: Add Points (Amount Only — No Bill Number Required) */}
          <section className="min-w-0 space-y-4 rounded-2xl border border-sky-200/70 bg-white p-5 shadow-sm">
            <div>
              <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
                <PlusCircle className="h-4 w-4 text-sky-700" />
                2. Add Points
              </h2>
              <p className="text-xs text-slate-500">
                Enter the purchase amount in ₹ to instantly credit points to the customer&apos;s
                wallet.
              </p>
            </div>

            {customer ? (
              <form onSubmit={handleEarnSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Purchase Amount (₹)
                  </label>
                  <input
                    ref={amountInputRef}
                    type="number"
                    min={1}
                    max={500000}
                    step="0.01"
                    required
                    value={amountRupees}
                    onChange={(e) => setAmountRupees(e.target.value)}
                    placeholder="500"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base font-semibold focus:border-sky-600 focus:outline-none"
                  />
                  {shop && (
                    <p className="mt-1.5 text-xs text-slate-500">
                      Will award <strong className="text-sky-800">{previewPts} points</strong> (1 pt
                      per ₹{shop.rupeesPerPoint})
                    </p>
                  )}
                </div>

                <div>
                  <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                    <WifiOff className="h-3 w-3 text-slate-400" />
                    Optional Note
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional counter note"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-sky-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingEarn}
                  className="w-full rounded-xl bg-sky-700 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
                >
                  {submittingEarn ? 'Adding Points…' : 'Add Points to Wallet'}
                </button>
              </form>
            ) : (
              <p className="text-xs text-slate-400">Scan a customer in Step 1 first.</p>
            )}
          </section>

          {/* Step 3: Redeem Reward with OTP */}
          <section className="min-w-0 space-y-4 rounded-2xl border border-sky-200/70 bg-white p-5 shadow-sm">
            <div>
              <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
                <Gift className="h-4 w-4 text-sky-700" />
                3. Redeem Reward (OTP)
              </h2>
              <p className="text-xs text-slate-500">
                Customer must approve every reward redemption with an OTP sent to their phone.
              </p>
            </div>

            {customer ? (
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Choose Reward
                  </label>
                  <select
                    value={selectedRewardId}
                    onChange={(e) => {
                      setSelectedRewardId(e.target.value);
                      setOtpSentInfo(null);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-600 focus:outline-none"
                  >
                    {rewards.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({r.pointsCost} pts)
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={submittingRedeem || !selectedRewardId}
                  onClick={() => void handleSendRedeemOtp()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-700 bg-sky-50 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send Approval OTP to Customer
                </button>

                {otpSentInfo && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    {otpSentInfo}
                  </p>
                )}

                <form onSubmit={handleConfirmRedeem} className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      OTP from Customer
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="Enter 4-digit OTP"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-center font-mono text-base tracking-widest focus:border-sky-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingRedeem || !otpInput}
                    className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {submittingRedeem ? 'Verifying…' : 'Verify OTP & Redeem Reward'}
                  </button>
                </form>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Scan a customer in Step 1 first.</p>
            )}
          </section>
        </div>

        {/* Live Digital Menu Orders */}
        <CafeOrdersPanel
          accent="sky"
          onNotify={(type, text) => setToast({ type, text })}
        />

        {/* Recent Counter Activity */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Recent Counter Activity ({shop?.name || 'This Counter'})
          </h2>
          <div className="mt-4 overflow-x-auto">
            {recentTx.length === 0 ? (
              <p className="py-4 text-sm text-slate-500">No counter transactions yet.</p>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2 pr-4">Time</th>
                    <th className="py-2 pr-4">Customer</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4">Details</th>
                    <th className="py-2 pr-4">Amount</th>
                    <th className="py-2 pr-4">Points</th>
                    <th className="py-2">Staff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentTx.map((t) => (
                    <tr key={t.id}>
                      <td className="whitespace-nowrap py-2.5 pr-4 text-xs text-slate-500">
                        {new Date(t.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-4">
                        <div className="font-medium text-slate-800">{t.customerName}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {t.customerQrCodeId}
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-4 text-xs capitalize">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            t.type === 'earn'
                              ? 'bg-emerald-50 text-emerald-700'
                              : t.type === 'redeem'
                                ? 'bg-sky-50 text-sky-700'
                                : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {t.type}
                          {t.cancelled ? ' (void)' : ''}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-700">
                        {t.rewardTitle || t.note || t.billNumber || '—'}
                      </td>
                      <td className="tabular-nums whitespace-nowrap py-2.5 pr-4 text-xs">
                        {t.amountRupees > 0 ? `₹${t.amountRupees}` : '—'}
                      </td>
                      <td
                        className={`tabular-nums whitespace-nowrap py-2.5 pr-4 font-bold ${
                          t.points > 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {t.points > 0 ? `+${t.points}` : t.points}
                      </td>
                      <td className="whitespace-nowrap py-2.5 text-xs text-slate-600">
                        {t.staffName}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
