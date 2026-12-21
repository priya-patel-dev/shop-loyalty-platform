'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BriefcaseBusiness,
  KeyRound,
  ScanLine,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Toast, type ToastMessage } from '@/components/Toast';

type LoginTab = 'customer' | 'staff' | 'owner' | 'admin';

const TAB_CONFIG: Record<
  LoginTab,
  {
    label: string;
    short: string;
    heading: string;
    subtext: string;
    expectedRole?: 'cashier' | 'shop_owner' | 'platform_admin';
    activeClass: string;
    buttonClass: string;
    demoAccounts: Array<{ label: string; email: string }>;
  }
> = {
  customer: {
    label: 'Customer',
    short: 'Customer',
    heading: 'Customer Wallet Login / Sign Up',
    subtext: 'Sign in with your 10-digit mobile number to view your QR code and points at each cafe.',
    activeClass: 'bg-emerald-700 text-white shadow-sm',
    buttonClass: 'bg-emerald-700 hover:bg-emerald-800',
    demoAccounts: [],
  },
  staff: {
    label: 'Staff (Cashier)',
    short: 'Staff',
    heading: 'Staff (Cashier) Counter Login',
    subtext: 'For counter staff to scan customer QR codes, record bills, and process OTP reward redemptions.',
    expectedRole: 'cashier',
    activeClass: 'bg-sky-700 text-white shadow-sm',
    buttonClass: 'bg-sky-700 hover:bg-sky-800',
    demoAccounts: [
      { label: 'Chai Corner Cashier', email: 'cashier.chai@loyalty.local' },
      { label: 'Fresh Mart Cashier', email: 'cashier.fresh@loyalty.local' },
      { label: 'Style Salon Cashier', email: 'cashier.style@loyalty.local' },
      { label: 'Book Nook Cashier', email: 'cashier.book@loyalty.local' },
      { label: 'Sweet House Cashier', email: 'cashier.sweet@loyalty.local' },
    ],
  },
  owner: {
    label: 'Cafe Owner',
    short: 'Owner',
    heading: 'Cafe Owner Login',
    subtext: 'For cafe owners to monitor cafe sales, reward & operational expenses (₹), cashiers, and reward rules.',
    expectedRole: 'shop_owner',
    activeClass: 'bg-amber-700 text-white shadow-sm',
    buttonClass: 'bg-amber-700 hover:bg-amber-800',
    demoAccounts: [
      { label: 'Chai Corner Owner', email: 'owner.chai@loyalty.local' },
      { label: 'Fresh Mart Owner', email: 'owner.fresh@loyalty.local' },
      { label: 'Style Salon Owner', email: 'owner.style@loyalty.local' },
      { label: 'Book Nook Owner', email: 'owner.book@loyalty.local' },
      { label: 'Sweet House Owner', email: 'owner.sweet@loyalty.local' },
    ],
  },
  admin: {
    label: 'Platform Admin',
    short: 'Admin',
    heading: 'Platform Admin HQ Login',
    subtext: 'For platform operators to onboard cafes, manage all cafe data, staff, rewards, expenses, and system audits.',
    expectedRole: 'platform_admin',
    activeClass: 'bg-indigo-700 text-white shadow-sm',
    buttonClass: 'bg-indigo-700 hover:bg-indigo-800',
    demoAccounts: [{ label: 'Platform Admin HQ', email: 'admin@loyalty.local' }],
  },
};

function parseTab(raw: string | null): LoginTab {
  if (raw === 'staff' || raw === 'cashier') return 'staff';
  if (raw === 'owner') return 'owner';
  if (raw === 'admin') return 'admin';
  return 'customer';
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<LoginTab>(() => parseTab(searchParams.get('tab')));
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [loading, setLoading] = useState(false);

  // Customer OTP state
  const [mobile, setMobile] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [consent, setConsent] = useState(false);

  // Staff / Owner / Admin login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const cfg = TAB_CONFIG[tab];

  function switchTab(next: LoginTab) {
    setTab(next);
    setToast(null);
    setEmail('');
    setPassword('');
  }

  async function handleSendCustomerOtp(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/customer/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobileNumber: mobile }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: 'error', text: data.error || 'Could not send OTP.' });
        return;
      }
      setOtpSent(true);
      setIsNewCustomer(Boolean(data.isNewCustomer));
      setDevOtp(data.devOtp || null);
      setToast({
        type: 'success',
        text: data.devOtp
          ? `OTP sent (Dev mode code: ${data.devOtp}). Enter it below to continue.`
          : 'OTP sent to your mobile number via SMS.',
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyCustomerOtp(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/customer/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobileNumber: mobile,
          otp,
          name: isNewCustomer ? customerName : undefined,
          consentAccepted: isNewCustomer ? consent : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: 'error', text: data.error || 'OTP verification failed.' });
        return;
      }
      router.push('/customer');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleRoleLogin(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/staff-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          expectedRole: cfg.expectedRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: 'error', text: data.error || 'Login failed.' });
        return;
      }
      const role = data.user?.role;
      if (role === 'platform_admin') router.push('/admin');
      else if (role === 'shop_owner') router.push('/owner');
      else router.push('/staff');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen">
      <Navbar user={null} />

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-slate-900">Choose Your Portal</h1>
          <p className="mt-1 text-sm text-slate-600">
            Separate dashboards for Customers, Staff (Cashiers), Cafe Owners, and Platform Admin.
          </p>
        </div>

        {/* 4 Separate Portal Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm sm:grid-cols-4">
          <button
            type="button"
            onClick={() => switchTab('customer')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              tab === 'customer'
                ? TAB_CONFIG.customer.activeClass
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Smartphone className="h-4 w-4" />
            Customer
          </button>
          <button
            type="button"
            onClick={() => switchTab('staff')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              tab === 'staff' ? TAB_CONFIG.staff.activeClass : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ScanLine className="h-4 w-4" />
            Staff (Cashier)
          </button>
          <button
            type="button"
            onClick={() => switchTab('owner')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              tab === 'owner' ? TAB_CONFIG.owner.activeClass : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <BriefcaseBusiness className="h-4 w-4" />
            Cafe Owner
          </button>
          <button
            type="button"
            onClick={() => switchTab('admin')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              tab === 'admin' ? TAB_CONFIG.admin.activeClass : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            Platform Admin
          </button>
        </div>

        <Toast message={toast} onClose={() => setToast(null)} />

        {tab === 'customer' ? (
          <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
            <div className="mb-5">
              <h2 className="text-lg font-bold text-slate-900">{cfg.heading}</h2>
              <p className="mt-0.5 text-xs text-slate-500">{cfg.subtext}</p>
            </div>

            {!otpSent ? (
              <form onSubmit={handleSendCustomerOtp} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    10-digit Mobile Number
                  </label>
                  <div className="mt-1.5 flex">
                    <span className="inline-flex items-center rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-600">
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="9000000001"
                      className="w-full rounded-r-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={`w-full rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${cfg.buttonClass}`}
                >
                  {loading ? 'Sending OTP…' : 'Send Verification OTP'}
                </button>

                <div className="border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Sample Customers (Quick Fill)
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setMobile('9000000001')}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Asha Patel (9000000001)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobile('9000000002')}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Ravi Sharma (9000000002)
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyCustomerOtp} className="space-y-4">
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-600">
                    Mobile: <strong className="text-slate-900">+91 {mobile}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtp('');
                      setDevOtp(null);
                    }}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    Change number
                  </button>
                </div>

                {devOtp && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                    <strong>Dev OTP Mode:</strong> Your code is{' '}
                    <span className="ml-1 rounded bg-white px-2 py-0.5 font-mono text-sm font-bold tracking-widest">
                      {devOtp}
                    </span>
                    . In production, this is sent via MSG91 SMS.
                  </div>
                )}

                {isNewCustomer && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Full Name</label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Priya Nair"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        required
                        checked={consent}
                        onChange={(e) => setConsent(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700"
                      />
                      <span>
                        I agree to store my mobile number and purchase points in accordance with
                        India&apos;s Digital Personal Data Protection (DPDP) Act. Points cannot be
                        bought, transferred, or converted to cash.
                      </span>
                    </label>
                  </>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Enter 4-digit OTP
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="1234"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-center font-mono text-lg tracking-widest focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={`w-full rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${cfg.buttonClass}`}
                >
                  {loading
                    ? 'Verifying…'
                    : isNewCustomer
                      ? 'Verify OTP & Create Personal QR'
                      : 'Verify OTP & Open Wallet'}
                </button>
              </form>
            )}
          </section>
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5">
              <h2 className="text-lg font-bold text-slate-900">{cfg.heading}</h2>
              <p className="mt-0.5 text-xs text-slate-500">{cfg.subtext}</p>
            </div>

            <form onSubmit={handleRoleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  {cfg.label} Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={cfg.demoAccounts[0]?.email || 'email@loyalty.local'}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${cfg.buttonClass}`}
              >
                <KeyRound className="h-4 w-4" />
                {loading ? 'Signing in…' : `Sign in to ${cfg.label} Dashboard`}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-100 pt-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Demo {cfg.label} Accounts (Password: password123)
              </div>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {cfg.demoAccounts.map((acct) => (
                  <button
                    key={acct.email}
                    type="button"
                    onClick={() => {
                      setEmail(acct.email);
                      setPassword('password123');
                    }}
                    className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:border-slate-400 hover:bg-slate-100/70"
                  >
                    <span className="text-xs font-semibold text-slate-800">{acct.label}</span>
                    <span className="text-[11px] text-slate-500">{acct.email}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Loading…</div>}>
      <LoginContent />
    </Suspense>
  );
}
