'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Camera,
  Coffee,
  QrCode,
  Sparkles,
  Store,
  UserRound,
  X,
} from 'lucide-react';
import { QrCameraScanner } from '@/components/QrCameraScanner';
import type { SessionUser, Shop } from '@/lib/types';

interface WelcomePortalProps {
  user: SessionUser | null;
  shops: Shop[];
}

function extractMenuPath(raw: string, shops: Shop[]): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  const menuMatch = cleaned.match(/\/menu\/([A-Za-z0-9_-]+)/);
  if (menuMatch) {
    return `/menu/${encodeURIComponent(menuMatch[1])}`;
  }

  const lower = cleaned.toLowerCase();
  const byId = shops.find((s) => s.id.toLowerCase() === lower);
  if (byId) return `/menu/${encodeURIComponent(byId.id)}`;
  const byName = shops.find((s) => s.name.toLowerCase() === lower);
  if (byName) return `/menu/${encodeURIComponent(byName.id)}`;

  return null;
}

export function WelcomePortal({ user, shops }: WelcomePortalProps) {
  const [scanOpen, setScanOpen] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  function handleQrDecoded(decoded: string) {
    const dest = extractMenuPath(decoded, shops);
    if (dest) {
      setScanError(null);
      setScanOpen(false);
      window.location.assign(dest);
      return;
    }
    setScanError(
      'That QR code does not look like a cafe menu QR. Try scanning the table menu QR or pick a cafe below.'
    );
  }

  const returnHref =
    user?.role === 'customer'
      ? '/customer'
      : user?.role === 'cashier'
        ? '/staff'
        : user?.role === 'shop_owner'
          ? '/owner'
          : null;

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-x-hidden bg-gradient-to-br from-[#fff9f0] via-[#fdf3e7] to-[#eef7f2] px-4 py-8 sm:py-12">
      {/* Soft ambient background blobs */}
      <div
        aria-hidden
        className="pointer-events-none fixed -top-24 -left-24 h-72 w-72 rounded-full bg-amber-200/40 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none fixed -right-24 -bottom-24 h-80 w-80 rounded-full bg-emerald-200/35 blur-3xl"
      />

      <main className="relative z-10 w-full max-w-md space-y-5">
        {/* Cute Brand Greeting Header */}
        <div className="text-center">
          <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-white/85 px-3.5 py-1 text-xs font-bold text-amber-900 shadow-sm backdrop-blur">
            <Coffee className="h-3.5 w-3.5 text-amber-600" />
            Cafe Rewards &amp; Menu
          </div>
          <h1 className="mt-3 font-serif text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">
            Welcome!
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Scan your table QR to browse the 3D menu &amp; order instantly.
          </p>
        </div>

        {/* BIG Hero Scan QR Card */}
        <button
          type="button"
          onClick={() => {
            setScanError(null);
            setScanOpen(true);
          }}
          className="group relative flex w-full cursor-pointer touch-manipulation flex-col items-center overflow-hidden rounded-[32px] border border-amber-400/35 bg-gradient-to-br from-[#23140b] via-[#341f12] to-[#1a0f08] px-6 py-10 text-center text-amber-50 shadow-[0_24px_60px_-18px_rgba(44,26,16,0.55)] transition hover:scale-[1.01] active:scale-[0.99] sm:py-12"
        >
          {/* Warm glow inside scan hero */}
          <div
            aria-hidden
            className="pointer-events-none absolute -top-16 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-amber-400/20 blur-3xl transition group-hover:bg-amber-400/30"
          />

          <div className="relative flex h-28 w-28 items-center justify-center rounded-3xl border-2 border-amber-300/60 bg-amber-400/15 shadow-[inset_0_0_24px_rgba(251,191,36,0.2)] transition group-hover:scale-105 sm:h-32 sm:w-32">
            {/* Corner scanner viewfinder brackets */}
            <span className="pointer-events-none absolute top-2 left-2 h-4 w-4 rounded-tl-md border-t-2 border-l-2 border-amber-300" />
            <span className="pointer-events-none absolute top-2 right-2 h-4 w-4 rounded-tr-md border-t-2 border-r-2 border-amber-300" />
            <span className="pointer-events-none absolute bottom-2 left-2 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-amber-300" />
            <span className="pointer-events-none absolute right-2 bottom-2 h-4 w-4 rounded-br-md border-b-2 border-r-2 border-amber-300" />
            <QrCode className="h-16 w-16 text-amber-300 sm:h-20 sm:w-20" />
          </div>

          <div className="relative mt-6 inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
            <Camera className="h-3.5 w-3.5" />
            Tap to Open Camera
          </div>

          <h2 className="relative mt-2.5 font-serif text-2xl font-bold text-white sm:text-3xl">
            Scan QR to See Menu
          </h2>
          <p className="relative mt-1.5 max-w-xs text-xs leading-relaxed text-amber-100/80 sm:text-sm">
            No login needed · Explore dishes &amp; place your order right from your table.
          </p>
        </button>

        {/* Simple Log In / Sign Up Card (No Role Labels!) */}
        <section className="space-y-3 rounded-[26px] border border-amber-200/70 bg-white/95 p-5 shadow-lg shadow-amber-900/5 backdrop-blur">
          {user && returnHref ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-emerald-700">Signed in as</div>
                <div className="truncate text-sm font-bold text-emerald-950">{user.name}</div>
              </div>
              <Link
                href={returnHref}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
              >
                Open
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <Link
              href="/login"
              className="flex w-full cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800"
            >
              <UserRound className="h-4 w-4" />
              Log In / Sign Up
            </Link>
          )}

          {/* Direct Demo Cafe Menus (no camera required) */}
          {shops.length > 0 && (
            <div className="border-t border-stone-100 pt-3.5 text-center">
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                <Sparkles className="h-3 w-3 text-amber-500" />
                Browse a menu directly
              </div>
              <div className="mt-2.5 flex flex-wrap justify-center gap-2">
                {shops.map((s) => (
                  <Link
                    key={s.id}
                    href={`/menu/${s.id}`}
                    className="inline-flex cursor-pointer touch-manipulation items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50/75 px-3 py-1.5 text-xs font-semibold text-amber-950 transition hover:border-amber-400 hover:bg-amber-100"
                  >
                    <Store className="h-3 w-3 text-amber-700" />
                    {s.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        <p className="text-center text-[11px] text-stone-400">
          Earn free treats at participating cafes · No app download needed
        </p>
      </main>

      {/* Live QR Scanner Modal */}
      {scanOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-amber-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-stone-900">Scan Menu QR</h2>
                <p className="text-xs text-stone-500">
                  Point your camera at a cafe&apos;s table QR code.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScanOpen(false)}
                aria-label="Close scanner"
                className="cursor-pointer rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              <QrCameraScanner onScan={handleQrDecoded} />
              {scanError && (
                <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {scanError}
                </p>
              )}
            </div>

            {shops.length > 0 && (
              <div className="mt-5 border-t border-stone-100 pt-3">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                  Or pick a cafe menu
                </div>
                <div className="mt-2 grid grid-cols-1 gap-1.5">
                  {shops.map((s) => (
                    <Link
                      key={s.id}
                      href={`/menu/${s.id}`}
                      onClick={() => setScanOpen(false)}
                      className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-800 hover:border-amber-400 hover:bg-amber-50"
                    >
                      <span>{s.name}</span>
                      <span className="text-[11px] font-bold text-amber-800">Open Menu →</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
