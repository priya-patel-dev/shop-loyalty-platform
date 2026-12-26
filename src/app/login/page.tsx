'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Coffee, Eye, EyeOff, KeyRound, Sparkles } from 'lucide-react';
import { Toast, type ToastMessage } from '@/components/Toast';

function looksLikeEmail(value: string): boolean {
  return value.trim().includes('@');
}

function normalizeMobile(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}

function isTenDigitMobile(value: string): boolean {
  return /^[0-9]{10}$/.test(normalizeMobile(value));
}

function LoginContent() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // OTP login / new sign-up flow (triggered for any 10-digit mobile number)
  const [otpStep, setOtpStep] = useState(false);
  const [otpMobile, setOtpMobile] = useState('');
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [consent, setConsent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showPasswordField = !otpStep && looksLikeEmail(identifier);

  async function handlePrimarySubmit(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    const trimmed = identifier.trim();

    // Branch 1: Email + password -> auto-routes to the user's dashboard
    if (looksLikeEmail(trimmed)) {
      if (password.trim().length < 6) {
        setToast({ type: 'error', text: 'Enter your password (at least 6 characters).' });
        return;
      }
      setLoading(true);
      try {
        const res = await fetch('/api/auth/staff-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: trimmed.toLowerCase(),
            password: password.trim(),
            portal: 'partner',
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setToast({ type: 'error', text: data.error || 'Invalid login credentials.' });
          return;
        }
        if (data.user?.role === 'shop_owner') {
          window.location.assign('/owner');
        } else if (data.user?.role === 'cashier') {
          window.location.assign('/staff');
        } else {
          setToast({ type: 'error', text: 'Invalid login credentials.' });
        }
      } catch {
        setToast({ type: 'error', text: 'Network error while signing in. Please try again.' });
      } finally {
        setLoading(false);
      }
      return;
    }

    // Branch 2: Mobile number -> send OTP for login or new sign-up
    const cleanedMobile = normalizeMobile(trimmed);
    if (!/^[0-9]{10}$/.test(cleanedMobile) || /[a-zA-Z]/.test(trimmed)) {
      setToast({
        type: 'error',
        text: 'Enter a valid 10-digit mobile number (digits only) for OTP, or an email address containing @.',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/customer/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobileNumber: cleanedMobile }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: 'error', text: data.error || 'Could not send OTP.' });
        return;
      }
      setOtpMobile(cleanedMobile);
      setOtpStep(true);
      setIsNewCustomer(Boolean(data.isNewCustomer));
      setDevOtp(data.devOtp || null);
      setToast({
        type: 'success',
        text: data.devOtp
          ? `OTP sent (Demo code: ${data.devOtp}). Enter it below to continue.`
          : 'OTP sent to your mobile number.',
      });
    } catch {
      setToast({ type: 'error', text: 'Network error while sending OTP. Please try again.' });
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/customer/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobileNumber: otpMobile,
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

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-x-hidden bg-gradient-to-br from-[#fff9f0] via-[#fdf3e7] to-[#eef7f2] px-4 py-8">
      <div
        aria-hidden
        className="pointer-events-none fixed -top-24 -left-24 h-72 w-72 rounded-full bg-amber-200/40 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none fixed -right-24 -bottom-24 h-80 w-80 rounded-full bg-emerald-200/35 blur-3xl"
      />

      <main className="relative z-10 w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-stone-700 shadow-sm backdrop-blur hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Link>
        </div>

        <section className="rounded-[28px] border border-amber-200/70 bg-white/95 p-6 shadow-[0_20px_50px_-20px_rgba(92,55,20,0.18)] backdrop-blur sm:p-7">
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-md">
              <Coffee className="h-6 w-6" />
            </div>
            <h1 className="mt-3 font-serif text-2xl font-bold text-stone-900">
              Sign In / Sign Up
            </h1>
            <p className="mt-1 text-xs text-stone-500">
              Enter your 10-digit mobile number for instant OTP login or new sign-up — or your email
              to sign in with a password.
            </p>
          </div>

          <div className="mt-4">
            <Toast message={toast} onClose={() => setToast(null)} />
          </div>

          {!otpStep ? (
            <form onSubmit={handlePrimarySubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  Mobile Number or Email
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (!looksLikeEmail(e.target.value)) setPassword('');
                  }}
                  placeholder="9876543210 or name@email.com"
                  className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                />
                {!showPasswordField && identifier.trim().length > 0 && !isTenDigitMobile(identifier) && (
                  <p className="mt-1 text-[11px] text-amber-800">
                    {/[a-zA-Z]/.test(identifier)
                      ? 'Include @ for an email address, or enter digits only for a 10-digit mobile number.'
                      : `${normalizeMobile(identifier).length}/10 digits entered`}
                  </p>
                )}
              </div>

              {showPasswordField && (
                <div>
                  <label className="block text-xs font-semibold text-stone-700">Password</label>
                  <div className="relative mt-1.5">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 pr-10 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex cursor-pointer items-center px-3 text-stone-400 hover:text-stone-700"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
              >
                {showPasswordField && <KeyRound className="h-4 w-4" />}
                {loading ? 'Please wait…' : showPasswordField ? 'Sign In' : 'Send OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              <div className="flex items-center justify-between rounded-xl bg-stone-50 px-3.5 py-2.5 text-xs">
                <span className="text-stone-600">
                  Mobile: <strong className="text-stone-900">+91 {otpMobile}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep(false);
                    setOtp('');
                    setDevOtp(null);
                  }}
                  className="cursor-pointer font-semibold text-emerald-700 hover:underline"
                >
                  Change
                </button>
              </div>

              {isNewCustomer && (
                <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  New number! Enter your name and the OTP below to sign up.
                </div>
              )}

              {devOtp && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                  <strong>OTP Code:</strong>{' '}
                  <span className="ml-1 rounded bg-white px-2 py-0.5 font-mono text-sm font-bold tracking-widest">
                    {devOtp}
                  </span>
                </div>
              )}

              {isNewCustomer && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700">Your Name</label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Priya Nair"
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <label className="flex items-start gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-stone-700">
                    <input
                      type="checkbox"
                      required
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-stone-300 text-emerald-700"
                    />
                    <span>
                      I agree to store my mobile number and loyalty points under DPDP guidelines.
                    </span>
                  </label>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-700">Enter OTP</label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="1234"
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-center font-mono text-lg tracking-widest focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full cursor-pointer touch-manipulation rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
              >
                {loading
                  ? 'Verifying…'
                  : isNewCustomer
                    ? 'Verify OTP & Create Account'
                    : 'Verify OTP & Sign In'}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-stone-500">Loading…</div>}>
      <LoginContent />
    </Suspense>
  );
}
