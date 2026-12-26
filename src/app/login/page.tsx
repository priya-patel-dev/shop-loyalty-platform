'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  BriefcaseBusiness,
  Eye,
  EyeOff,
  KeyRound,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Store,
  UserPlus,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Toast, type ToastMessage } from '@/components/Toast';

type LoginTab = 'customer' | 'staff' | 'owner' | 'admin';

const ROLE_TO_TAB: Record<string, LoginTab> = {
  cashier: 'staff',
  shop_owner: 'owner',
  platform_admin: 'admin',
};

const ROLE_DESTINATION: Record<string, string> = {
  platform_admin: '/admin',
  shop_owner: '/owner',
  cashier: '/staff',
  customer: '/customer',
};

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
    heading: 'Cafe Owner Portal',
    subtext: 'Sign in to manage your cafe sales, expenses, 3D menu & staff — or onboard a new cafe in seconds.',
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
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<LoginTab>(() => parseTab(searchParams.get('tab')));
  const [ownerMode, setOwnerMode] = useState<'signin' | 'onboard'>(() =>
    searchParams.get('mode') === 'onboard' ? 'onboard' : 'signin'
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [suggestedTab, setSuggestedTab] = useState<LoginTab | null>(null);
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
  const [showPassword, setShowPassword] = useState(false);

  // New Cafe Owner Onboarding state
  const [cafeName, setCafeName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [rupeesPerPoint, setRupeesPerPoint] = useState('10');
  const [expiryDays, setExpiryDays] = useState('180');
  const [rewardTitle, setRewardTitle] = useState('Free Masala Chai');
  const [rewardPointsCost, setRewardPointsCost] = useState('50');
  const [rewardCostRupees, setRewardCostRupees] = useState('25');

  const cfg = TAB_CONFIG[tab];

  function switchTab(next: LoginTab, preserveCreds = false) {
    setTab(next);
    setToast(null);
    setSuggestedTab(null);
    if (!preserveCreds) {
      setEmail('');
      setPassword('');
    }
    if (next !== 'owner') {
      setOwnerMode('signin');
    }
  }

  async function handleSendCustomerOtp(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/customer/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobileNumber: mobile.trim() }),
      });
      const data = await res.json().catch(() => ({}));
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
    } catch {
      setToast({ type: 'error', text: 'Network error while sending OTP. Please try again.' });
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
          mobileNumber: mobile.trim(),
          otp: otp.trim(),
          name: isNewCustomer ? customerName.trim() : undefined,
          consentAccepted: isNewCustomer ? consent : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: 'error', text: data.error || 'OTP verification failed.' });
        return;
      }
      window.location.assign('/customer');
    } catch {
      setToast({ type: 'error', text: 'Network error while verifying OTP. Please try again.' });
    } finally {
      setLoading(false);
    }
  }

  async function submitRoleLogin(targetEmail: string, targetPassword: string, expectedRole?: LoginTab) {
    const activeTab = expectedRole || tab;
    const roleMeta = TAB_CONFIG[activeTab];
    setToast(null);
    setSuggestedTab(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/staff-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: targetEmail.trim().toLowerCase(),
          password: targetPassword.trim(),
          expectedRole: roleMeta.expectedRole,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: 'error', text: data.error || 'Login failed. Please check email & password.' });
        if (data.suggestedRole && ROLE_TO_TAB[data.suggestedRole]) {
          setSuggestedTab(ROLE_TO_TAB[data.suggestedRole]);
        }
        return;
      }
      const dest = ROLE_DESTINATION[data.user?.role] || '/';
      window.location.assign(dest);
    } catch {
      setToast({ type: 'error', text: 'Network error while signing in. Please try again.' });
    } finally {
      setLoading(false);
    }
  }

  function handleRoleLogin(e: React.FormEvent) {
    e.preventDefault();
    void submitRoleLogin(email, password);
  }

  async function handleOwnerOnboard(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/owner/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cafeName: cafeName.trim(),
          ownerName: ownerName.trim(),
          ownerEmail: ownerEmail.trim().toLowerCase(),
          ownerPassword: ownerPassword.trim(),
          rupeesPerPoint: Number(rupeesPerPoint) || 10,
          pointsExpiryDays: expiryDays.trim() ? Number(expiryDays) : null,
          defaultRewardTitle: rewardTitle.trim() || 'Free Signature Drink',
          defaultRewardPointsCost: Number(rewardPointsCost) || 50,
          defaultRewardCostRupees: Number(rewardCostRupees) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: 'error', text: data.error || 'Could not onboard your cafe.' });
        return;
      }
      setToast({ type: 'success', text: `Welcome! "${data.shop?.name}" is ready. Opening Owner Dashboard…` });
      window.location.assign('/owner');
    } catch {
      setToast({ type: 'error', text: 'Network error during onboarding. Please try again.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden">
      <Navbar user={null} />

      <main className="mx-auto w-full max-w-2xl space-y-6 px-3 py-8 sm:px-4 sm:py-10">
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
            className={`flex cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              tab === 'customer'
                ? TAB_CONFIG.customer.activeClass
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Smartphone className="h-4 w-4 shrink-0" />
            Customer
          </button>
          <button
            type="button"
            onClick={() => switchTab('staff')}
            className={`flex cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              tab === 'staff' ? TAB_CONFIG.staff.activeClass : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ScanLine className="h-4 w-4 shrink-0" />
            Staff
          </button>
          <button
            type="button"
            onClick={() => switchTab('owner')}
            className={`flex cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              tab === 'owner' ? TAB_CONFIG.owner.activeClass : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <BriefcaseBusiness className="h-4 w-4 shrink-0" />
            Cafe Owner
          </button>
          <button
            type="button"
            onClick={() => switchTab('admin')}
            className={`flex cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              tab === 'admin' ? TAB_CONFIG.admin.activeClass : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            Admin
          </button>
        </div>

        <Toast message={toast} onClose={() => setToast(null)} />

        {suggestedTab && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
            <span>
              Want to sign in on the <strong>{TAB_CONFIG[suggestedTab].label}</strong> tab instead?
            </span>
            <button
              type="button"
              onClick={() => switchTab(suggestedTab, true)}
              className="cursor-pointer touch-manipulation rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-800"
            >
              Switch to {TAB_CONFIG[suggestedTab].short} Tab
            </button>
          </div>
        )}

        {tab === 'customer' ? (
          <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-6">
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
                      className="min-w-0 flex-1 rounded-r-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={`w-full cursor-pointer touch-manipulation rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${cfg.buttonClass}`}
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
                      className="cursor-pointer touch-manipulation rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Asha Patel (9000000001)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobile('9000000002')}
                      className="cursor-pointer touch-manipulation rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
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
                    className="cursor-pointer font-semibold text-emerald-700 hover:underline"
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
                  className={`w-full cursor-pointer touch-manipulation rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${cfg.buttonClass}`}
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
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{cfg.heading}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{cfg.subtext}</p>
              </div>

              {tab === 'owner' && (
                <div className="inline-flex rounded-xl border border-amber-200 bg-amber-50 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOwnerMode('signin');
                      setToast(null);
                    }}
                    className={`cursor-pointer touch-manipulation rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      ownerMode === 'signin'
                        ? 'bg-amber-700 text-white shadow-sm'
                        : 'text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOwnerMode('onboard');
                      setToast(null);
                    }}
                    className={`inline-flex cursor-pointer touch-manipulation items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      ownerMode === 'onboard'
                        ? 'bg-amber-700 text-white shadow-sm'
                        : 'text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Onboard New Cafe
                  </button>
                </div>
              )}
            </div>

            {tab === 'owner' && ownerMode === 'onboard' ? (
              <form onSubmit={handleOwnerOnboard} className="space-y-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
                  <div className="flex items-center gap-1.5 font-bold">
                    <Store className="h-4 w-4 text-amber-700" />
                    Self-Service Cafe Onboarding
                  </div>
                  <p className="mt-0.5 text-amber-900/80">
                    Create your cafe workspace, initial free reward, and owner login in one step.
                    You&apos;ll land directly in your Owner Dashboard.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Cafe / Shop Name *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={cafeName}
                      onChange={(e) => setCafeName(e.target.value)}
                      placeholder="e.g. Aroma Brew Cafe"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Owner Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="e.g. Priya Patel"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Owner Login Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      placeholder="owner@yourcafe.com"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Password (min 6 chars) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Earning Rate (₹ spent per 1 point) *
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
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-xs font-bold text-slate-800">First Free Reward</div>
                  <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="sm:col-span-1">
                      <label className="block text-[11px] font-semibold text-slate-600">
                        Reward Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={rewardTitle}
                        onChange={(e) => setRewardTitle(e.target.value)}
                        placeholder="Free Coffee"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600">
                        Points Cost *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={rewardPointsCost}
                        onChange={(e) => setRewardPointsCost(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600">
                        Cafe Cost (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={rewardCostRupees}
                        onChange={(e) => setRewardCostRupees(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-xl bg-amber-700 py-2.5 text-sm font-bold text-white shadow hover:bg-amber-800 disabled:opacity-60"
                >
                  <Store className="h-4 w-4" />
                  {loading ? 'Creating Cafe Workspace…' : 'Create My Cafe & Open Owner Dashboard'}
                </button>
              </form>
            ) : (
              <>
                <form onSubmit={handleRoleLogin} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      {cfg.label} Email
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={cfg.demoAccounts[0]?.email || 'email@loyalty.local'}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">Password</label>
                    <div className="relative mt-1">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="password123"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 text-sm focus:border-slate-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-0 flex cursor-pointer items-center px-3 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className={`inline-flex w-full cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${cfg.buttonClass}`}
                  >
                    <KeyRound className="h-4 w-4" />
                    {loading ? 'Signing in…' : `Sign in to ${cfg.label} Dashboard`}
                  </button>
                </form>

                <div className="mt-6 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Demo {cfg.label} Credentials
                    </div>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                      Password: password123
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Tap <strong>Quick Sign In</strong> to log in immediately, or tap the card to
                    fill the form.
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {cfg.demoAccounts.map((acct) => (
                      <div
                        key={acct.email}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setEmail(acct.email);
                            setPassword('password123');
                            setToast({
                              type: 'success',
                              text: `Filled ${acct.label} credentials. Tap "Sign in" above.`,
                            });
                          }}
                          className="min-w-0 flex-1 cursor-pointer text-left"
                        >
                          <div className="truncate text-xs font-semibold text-slate-800">
                            {acct.label}
                          </div>
                          <div className="truncate font-mono text-[10px] text-slate-500">
                            {acct.email}
                          </div>
                        </button>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => {
                            setEmail(acct.email);
                            setPassword('password123');
                            void submitRoleLogin(acct.email, 'password123');
                          }}
                          className={`shrink-0 cursor-pointer touch-manipulation rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-50 ${cfg.buttonClass}`}
                        >
                          Sign In
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </section>
        )}

        {/* Quick Credentials Reference Summary for Testing */}
        <section className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-xs text-slate-600">
          <div className="font-bold text-slate-800">All Portal Login Credentials (Demo)</div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-indigo-200 bg-white p-2.5">
              <div className="font-bold text-indigo-800">Platform Admin</div>
              <div className="mt-0.5 break-all font-mono text-[10px]">admin@loyalty.local</div>
              <div className="font-mono text-[10px] text-slate-500">pass: password123</div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-white p-2.5">
              <div className="font-bold text-amber-800">Cafe Owner (Chai Corner)</div>
              <div className="mt-0.5 break-all font-mono text-[10px]">owner.chai@loyalty.local</div>
              <div className="font-mono text-[10px] text-slate-500">pass: password123</div>
            </div>
            <div className="rounded-xl border border-sky-200 bg-white p-2.5">
              <div className="font-bold text-sky-800">Staff / Cashier (Chai)</div>
              <div className="mt-0.5 break-all font-mono text-[10px]">cashier.chai@loyalty.local</div>
              <div className="font-mono text-[10px] text-slate-500">pass: password123</div>
            </div>
          </div>
        </section>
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
