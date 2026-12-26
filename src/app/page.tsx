import Link from 'next/link';
import {
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  ScanLine,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { getServerSession } from '@/lib/auth/session';
import { getStore } from '@/lib/db';
import { Navbar } from '@/components/Navbar';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await getServerSession();
  const store = getStore();
  const shops = await store.listShops(false);

  const portals = [
    {
      title: 'Customer Wallet',
      desc: 'Sign up with mobile OTP, show one personal QR code, track separate point wallets per cafe, and approve redemptions with OTP.',
      href: user?.role === 'customer' ? '/customer' : '/login?tab=customer',
      cta: user?.role === 'customer' ? 'Open My Wallet' : 'Customer Login',
      icon: Smartphone,
      badge: '/customer',
      accent: 'border-emerald-200 hover:border-emerald-400',
      iconStyle: 'bg-emerald-50 text-emerald-700',
      linkStyle: 'text-emerald-700 hover:text-emerald-900',
    },
    {
      title: 'Staff (Cashier) POS',
      desc: 'Dedicated counter dashboard for cashiers. Scan customer QR via camera or mobile number, enter bills, and verify OTP redemptions.',
      href: user?.role === 'cashier' ? '/staff' : '/login?tab=staff',
      cta: user?.role === 'cashier' ? 'Open Staff Counter' : 'Staff Login',
      icon: ScanLine,
      badge: '/staff',
      accent: 'border-sky-200 hover:border-sky-400',
      iconStyle: 'bg-sky-50 text-sky-700',
      linkStyle: 'text-sky-700 hover:text-sky-900',
    },
    {
      title: 'Cafe Owner Dashboard',
      desc: 'Dedicated owner portal to track cafe sales, reward expense (₹), operational expenses, repeat customers, cashier performance, and rules.',
      href: user?.role === 'shop_owner' ? '/owner' : '/login?tab=owner',
      cta: user?.role === 'shop_owner' ? 'Open Owner Dashboard' : 'Owner Login',
      icon: BriefcaseBusiness,
      badge: '/owner',
      accent: 'border-amber-200 hover:border-amber-400',
      iconStyle: 'bg-amber-50 text-amber-700',
      linkStyle: 'text-amber-800 hover:text-amber-950',
    },
    {
      title: 'Platform Admin HQ',
      desc: 'Central control panel for us to manage all cafes: onboard cafes, compare all sales & expenses, manage all owners/staff, rewards, and audits.',
      href: user?.role === 'platform_admin' ? '/admin' : '/login?tab=admin',
      cta: user?.role === 'platform_admin' ? 'Open Admin HQ' : 'Admin Login',
      icon: ShieldCheck,
      badge: '/admin',
      accent: 'border-indigo-200 hover:border-indigo-400',
      iconStyle: 'bg-indigo-50 text-indigo-700',
      linkStyle: 'text-indigo-700 hover:text-indigo-950',
    },
  ];

  return (
    <div className="min-h-screen">
      <Navbar user={user} driver={store.driver} />

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-10">
        <section className="rounded-2xl border border-slate-900/10 bg-gradient-to-br from-slate-900 via-emerald-950 to-teal-900 p-8 text-white shadow-md sm:p-10">
          <div className="max-w-3xl space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide text-emerald-100">
              <UserCheck className="h-3.5 w-3.5" />
              4 Dedicated Dashboards · Zero POS Hardware Required
            </span>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Shop Loyalty Points Platform
            </h1>
            <p className="text-base text-slate-200 sm:text-lg">
              Separate, role-isolated dashboards for <strong>Customers</strong>,{' '}
              <strong>Staff (Cashiers)</strong>, <strong>Cafe Owners</strong> (full cafe expense &amp;
              sales tracking), and <strong>Platform Admin</strong> (manage all cafes from one HQ).
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Link
                href="/login?tab=customer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Customer Portal
              </Link>
              <Link
                href="/login?tab=staff"
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                Staff (Cashier)
              </Link>
              <Link
                href="/login?tab=owner"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                Cafe Owner
              </Link>
              <Link
                href="/login?tab=owner&mode=onboard"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-500/20 px-4 py-2.5 text-xs font-bold text-amber-100 hover:bg-amber-500/30"
              >
                + Onboard New Cafe
              </Link>
              <Link
                href="/login?tab=admin"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20"
              >
                Platform Admin
              </Link>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {portals.map((r) => {
            const Icon = r.icon;
            return (
              <div
                key={r.title}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition ${r.accent}`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${r.iconStyle}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                      {r.badge}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">{r.title}</h2>
                  <p className="text-sm leading-relaxed text-slate-600">{r.desc}</p>
                </div>
                <Link
                  href={r.href}
                  className={`mt-5 inline-flex items-center gap-1.5 text-sm font-semibold ${r.linkStyle}`}
                >
                  {r.cta}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            );
          })}
        </section>

        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              Participating Cafes &amp; Shops ({shops.length})
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Each cafe has its own isolated balance, expenses, rewards, and cashiers.
            </p>
            <div className="mt-4 divide-y divide-slate-100">
              {shops.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="font-semibold text-slate-800">{s.name}</span>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">
                      1 pt / ₹{s.rupeesPerPoint}
                    </span>
                    <span className="hidden sm:inline">
                      {s.pointsExpiryDays ? `${s.pointsExpiryDays}d expiry` : 'No expiry'}
                    </span>
                    <Link
                      href={`/menu/${s.id}`}
                      className="rounded-lg bg-amber-900 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-800"
                    >
                      Menu &amp; Order
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              Strict Role Separation &amp; Safety
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
              {[
                'Staff (Cashier) only sees counter QR scan, bill points, OTP redeem & shift bills',
                'Cafe Owner sees full sales (₹), reward & cafe expenses (₹), customers, cashiers & rules for their cafe only',
                'Platform Admin manages all cafes, rewards, owners/staff, expenses, customers & global logs',
                'Unique bill number per cafe + idempotency keys prevent double credits',
                'Append-only ledger ensures bill cancellations never erase audit history',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>
    </div>
  );
}
