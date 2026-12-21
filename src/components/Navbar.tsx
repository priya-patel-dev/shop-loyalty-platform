'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BriefcaseBusiness,
  LogOut,
  QrCode,
  ScanLine,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { SessionUser } from '@/lib/types';

interface NavbarProps {
  user: SessionUser | null;
  driver?: string;
}

const ROLE_THEME: Record<
  string,
  { label: string; shortLabel: string; subtitle: string; badge: string; iconBg: string; href: string }
> = {
  customer: {
    label: 'Customer',
    shortLabel: 'Customer',
    subtitle: 'Personal Loyalty Wallet',
    badge: 'bg-emerald-100 text-emerald-800',
    iconBg: 'bg-emerald-700',
    href: '/customer',
  },
  cashier: {
    label: 'Staff (Cashier)',
    shortLabel: 'Staff POS',
    subtitle: 'Counter POS Terminal',
    badge: 'bg-sky-100 text-sky-900',
    iconBg: 'bg-sky-700',
    href: '/staff',
  },
  shop_owner: {
    label: 'Cafe Owner',
    shortLabel: 'Owner',
    subtitle: 'Cafe Analytics & Expenses',
    badge: 'bg-amber-100 text-amber-900',
    iconBg: 'bg-amber-700',
    href: '/owner',
  },
  platform_admin: {
    label: 'Platform Admin',
    shortLabel: 'Admin HQ',
    subtitle: 'All-Cafes Control Center',
    badge: 'bg-indigo-100 text-indigo-900',
    iconBg: 'bg-indigo-700',
    href: '/admin',
  },
};

export function Navbar({ user, driver }: NavbarProps) {
  const router = useRouter();

  async function handleLogout() {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: user?.role }),
    });
    const tabParam =
      user?.role === 'cashier'
        ? 'staff'
        : user?.role === 'shop_owner'
          ? 'owner'
          : user?.role === 'platform_admin'
            ? 'admin'
            : 'customer';
    router.push(`/login?tab=${tabParam}`);
    router.refresh();
  }

  const meta = user ? ROLE_THEME[user.role] : null;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
        <Link href={meta ? meta.href : '/'} className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ${
              meta ? meta.iconBg : 'bg-emerald-700'
            }`}
          >
            {user?.role === 'platform_admin' ? (
              <ShieldCheck className="h-5 w-5" />
            ) : user?.role === 'shop_owner' ? (
              <BriefcaseBusiness className="h-5 w-5" />
            ) : user?.role === 'cashier' ? (
              <ScanLine className="h-5 w-5" />
            ) : (
              <QrCode className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold leading-tight text-slate-900">
              <span className="sm:hidden">{meta ? meta.shortLabel : 'Shop Loyalty'}</span>
              <span className="hidden sm:inline">
                {meta ? `${meta.label} Portal` : 'Shop Loyalty Platform'}
              </span>
            </div>
            <div className="hidden truncate text-[11px] text-slate-500 sm:block">
              {meta ? meta.subtitle : 'Separate portals for Customer, Staff, Owner & Admin'}
            </div>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          {driver && (
            <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 md:inline-block">
              DB: {driver === 'supabase' ? 'Supabase' : 'Local SQLite'}
            </span>
          )}

          {user && meta ? (
            <>
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs sm:gap-2 sm:px-2.5">
                {user.role === 'platform_admin' ? (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-indigo-700" />
                ) : user.role === 'shop_owner' ? (
                  <BriefcaseBusiness className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                ) : user.role === 'cashier' ? (
                  <ScanLine className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                )}
                <span className="max-w-[92px] truncate font-semibold text-slate-800 sm:max-w-[140px]">
                  {user.name}
                </span>
                <span
                  className={`hidden whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-block ${meta.badge}`}
                >
                  {meta.label}
                </span>
                {user.shopName && (
                  <span className="hidden text-slate-500 md:inline">· {user.shopName}</span>
                )}
              </div>

              <button
                onClick={handleLogout}
                aria-label="Sign out"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="shrink-0 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
