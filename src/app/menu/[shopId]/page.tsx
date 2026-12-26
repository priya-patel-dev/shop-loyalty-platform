'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  ChefHat,
  Clock,
  Gift,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { CafeMenu3D } from '@/components/CafeMenu3D';
import { QrCodeDisplay } from '@/components/QrCodeDisplay';
import type { MenuItem, MenuOrder, MenuTheme, Reward, Shop } from '@/lib/types';

export default function PublicCafeMenu3DPage() {
  const params = useParams<{ shopId: string }>();
  const shopId = params?.shopId;
  const [shop, setShop] = useState<Shop | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [theme, setTheme] = useState<MenuTheme>('espresso_gold');
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Guest Ordering Cart State
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<MenuOrder | null>(null);

  // Shareable QR modal (no login needed!)
  const [showQrModal, setShowQrModal] = useState(false);
  const [shareUrl, setShareUrl] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setShareUrl(window.location.href);
    }
  }, []);

  useEffect(() => {
    if (!shopId) return;
    let active = true;
    fetch(`/api/menu/${encodeURIComponent(shopId)}`)
      .then(async (res) => {
        if (!res.ok) {
          if (active) setNotFound(true);
          return;
        }
        const data = await res.json();
        if (!active) return;
        setShop(data.shop);
        setMenuItems(data.menuItems || []);
        setRewards(data.rewards || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shopId]);

  // Poll guest order status while active
  useEffect(() => {
    if (!placedOrder || !shopId) return;
    if (placedOrder.status === 'served' || placedOrder.status === 'cancelled') return;
    const id = setInterval(() => {
      fetch(`/api/menu/${encodeURIComponent(shopId)}/orders?orderId=${encodeURIComponent(placedOrder.id)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.order) {
            setPlacedOrder((prev) => (prev ? { ...prev, ...data.order } : prev));
          }
        })
        .catch(() => {});
    }, 8000);
    return () => clearInterval(id);
  }, [placedOrder, shopId]);

  function addToCart(item: MenuItem) {
    setCart((prev) => ({ ...prev, [item.id]: (prev[item.id] || 0) + 1 }));
    setOrderError(null);
  }

  function removeFromCart(item: MenuItem) {
    setCart((prev) => {
      const next = { ...prev };
      const count = (next[item.id] || 0) - 1;
      if (count <= 0) delete next[item.id];
      else next[item.id] = count;
      return next;
    });
  }

  const cartLines = useMemo(() => {
    const byId = new Map(menuItems.map((m) => [m.id, m]));
    return Object.entries(cart)
      .map(([id, qty]) => {
        const item = byId.get(id);
        return item ? { item, qty } : null;
      })
      .filter((x): x is { item: MenuItem; qty: number } => Boolean(x));
  }, [cart, menuItems]);

  const totalCount = cartLines.reduce((sum, l) => sum + l.qty, 0);
  const totalAmount = cartLines.reduce((sum, l) => sum + l.item.priceRupees * l.qty, 0);

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!shopId || cartLines.length === 0) return;
    setPlacingOrder(true);
    setOrderError(null);

    try {
      const res = await fetch(`/api/menu/${encodeURIComponent(shopId)}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          tableNumber,
          mobileNumber: mobileNumber.trim() || undefined,
          note: orderNote.trim() || undefined,
          items: cartLines.map((l) => ({
            menuItemId: l.item.id,
            quantity: l.qty,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrderError(data.error || 'Could not place your order. Please try again.');
        return;
      }

      setPlacedOrder(data.order);
      setCart({});
      setCartOpen(false);
      setOrderNote('');
    } finally {
      setPlacingOrder(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#120b07] text-amber-100">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="h-4 w-4 animate-spin text-amber-400" />
          Loading 3D Artisanal Cafe Menu…
        </div>
      </div>
    );
  }

  if (notFound || !shop) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#120b07] px-4 text-center text-amber-100">
        <h1 className="font-serif text-2xl font-bold">Cafe Menu Unavailable</h1>
        <Link
          href="/"
          className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-stone-950"
        >
          Back to Home
        </Link>
      </div>
    );
  }

  const orderStatusText: Record<string, string> = {
    pending: 'Order received! Waiting for the cafe counter to start preparing.',
    preparing: 'Being freshly prepared at the cafe right now.',
    ready: 'Your order is ready! Please collect it or wait at your table.',
    served: 'Order served. Enjoy your meal!',
    cancelled: 'This order was cancelled by the cafe.',
  };

  return (
    <div className={`min-h-screen w-full overflow-x-hidden bg-[#0e0906] px-3 py-5 text-amber-50 sm:px-6 sm:py-8 ${totalCount > 0 ? 'pb-28' : ''}`}>
      <div className="mx-auto w-full min-w-0 max-w-5xl space-y-6">
        {/* Top Bar (No login required!) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <Link
            href="/customer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-amber-100 hover:bg-white/15"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Loyalty Wallet
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
            >
              <QrCode className="h-3.5 w-3.5" />
              Menu QR
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-stone-950 shadow hover:bg-amber-300"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              {totalCount > 0 ? `Order (${totalCount}) · ₹${totalAmount}` : 'Place Order'}
            </button>
          </div>
        </div>

        {/* Live Order Confirmation & Status Card */}
        {placedOrder && (
          <section className="rounded-2xl border-2 border-emerald-400/50 bg-emerald-950/80 p-5 text-emerald-50 shadow-lg">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
                  {placedOrder.status === 'preparing' ? (
                    <ChefHat className="h-4 w-4" />
                  ) : placedOrder.status === 'pending' ? (
                    <Clock className="h-4 w-4" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Order Placed · {placedOrder.orderCode}
                </div>
                <p className="mt-1 text-xs text-emerald-100/90">
                  {orderStatusText[placedOrder.status] || 'Order active.'}
                </p>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-emerald-200">
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold">
                    Table {placedOrder.tableNumber}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold capitalize">
                    Status: {placedOrder.status}
                  </span>
                  <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 font-bold text-emerald-200">
                    Total: ₹{placedOrder.totalRupees}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPlacedOrder(null)}
                aria-label="Dismiss order status"
                className="rounded-lg p-1 text-emerald-200/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        {/* Interactive 3D Animated Cafe Menu with Ordering */}
        <CafeMenu3D
          cafeName={shop.name}
          rupeesPerPoint={shop.rupeesPerPoint}
          items={menuItems}
          theme={theme}
          onThemeChange={setTheme}
          cart={cart}
          onAddToCart={addToCart}
          onRemoveFromCart={removeFromCart}
        />

        {/* Quick-Order Menu List (Easy multi-item tapping for guests on phones) */}
        {menuItems.length > 0 && (
          <section className="min-w-0 overflow-hidden rounded-3xl border border-amber-400/20 bg-[#180f0a] p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-amber-100">
                  <Utensils className="h-4 w-4 shrink-0 text-amber-400" />
                  Quick Order List
                </h2>
                <p className="text-xs text-amber-200/65">
                  Tap <strong>+ Add</strong> on any items below, then press{' '}
                  <strong>Place Order</strong> to send your order to the counter.
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-amber-400/25 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-200">
                1 pt / ₹{shop.rupeesPerPoint}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {menuItems.map((item) => {
                const qty = cart[item.id] || 0;
                return (
                  <div
                    key={item.id}
                    className="flex min-w-0 max-w-full items-center gap-2.5 overflow-hidden rounded-2xl border border-amber-500/15 bg-black/30 p-2.5 sm:gap-3 sm:p-3"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-14 w-14 shrink-0 rounded-xl border border-amber-300/35 object-cover sm:h-16 sm:w-16"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-amber-50">{item.name}</div>
                      <div className="truncate text-[11px] text-amber-200/60">{item.category}</div>
                      <div className="tabular-nums mt-1 text-sm font-black text-amber-300">
                        ₹{item.priceRupees}
                      </div>
                    </div>

                    {qty > 0 ? (
                      <div className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-300/50 bg-black/40 px-1.5 py-1 sm:gap-2 sm:px-2">
                        <button
                          type="button"
                          onClick={() => removeFromCart(item)}
                          aria-label={`Remove ${item.name}`}
                          className="flex h-7 w-7 cursor-pointer touch-manipulation items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="tabular-nums min-w-[16px] text-center text-xs font-black text-amber-200">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => addToCart(item)}
                          aria-label={`Add ${item.name}`}
                          className="flex h-7 w-7 cursor-pointer touch-manipulation items-center justify-center rounded-lg bg-amber-400 text-stone-950"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addToCart(item)}
                        className="inline-flex shrink-0 cursor-pointer touch-manipulation items-center gap-1 rounded-xl bg-amber-400 px-2.5 py-2 text-xs font-extrabold text-stone-950 hover:bg-amber-300 sm:px-3"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {rewards.length > 0 && (
          <section className="rounded-3xl border border-amber-400/20 bg-gradient-to-r from-[#1c120c] to-[#140d09] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <Gift className="h-4 w-4" />
                  Free Loyalty Rewards at {shop.name}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {rewards.map((r) => (
                    <span
                      key={r.id}
                      className="rounded-full border border-amber-400/25 bg-white/5 px-3 py-1 text-xs font-semibold text-amber-100"
                    >
                      {r.title} · <strong className="text-amber-300">{r.pointsCost} pts</strong>
                    </span>
                  ))}
                </div>
              </div>
              <Link
                href="/login?tab=customer"
                className="rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-stone-950 shadow hover:bg-amber-300"
              >
                Show My Loyalty QR
              </Link>
            </div>
          </section>
        )}
      </div>

      {/* Floating Bottom Place Order Bar */}
      {totalCount > 0 && !cartOpen && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl border border-amber-300/60 bg-[#1f130c]/95 px-4 py-3 text-amber-50 shadow-2xl backdrop-blur">
            <div>
              <div className="text-xs font-semibold text-amber-200">
                {totalCount} item{totalCount === 1 ? '' : 's'} selected
              </div>
              <div className="tabular-nums text-lg font-black text-white">₹{totalAmount}</div>
            </div>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-stone-950 shadow hover:bg-amber-300"
            >
              <ShoppingBag className="h-4 w-4" />
              Place Order
            </button>
          </div>
        </div>
      )}

      {/* Checkout / Place Order Modal */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-amber-400/30 bg-[#1a100a] p-5 text-amber-50 shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-serif text-lg font-bold text-white">Place Your Order</h3>
                <p className="text-xs text-amber-200/70">
                  Sent directly to {shop.name} — no login needed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close order cart"
                className="rounded-lg p-1.5 text-amber-200/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {cartLines.length === 0 ? (
              <div className="py-8 text-center text-xs text-amber-200/70">
                Your order tray is empty. Tap <strong>+ Add</strong> on any dish from the menu
                first!
              </div>
            ) : (
              <form onSubmit={handlePlaceOrder} className="mt-4 space-y-4">
                <div className="space-y-2">
                  {cartLines.map(({ item, qty }) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold text-white">{item.name}</div>
                        <div className="tabular-nums text-amber-300">
                          ₹{item.priceRupees} × {qty} = ₹{item.priceRupees * qty}
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => removeFromCart(item)}
                          className="flex h-6 w-6 items-center justify-center rounded bg-white/10 text-white hover:bg-white/20"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="tabular-nums min-w-[16px] text-center font-bold">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => addToCart(item)}
                          className="flex h-6 w-6 items-center justify-center rounded bg-amber-400 text-stone-950"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-200">
                      Your Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Asha"
                      className="mt-1 w-full rounded-lg border border-white/20 bg-black/40 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-200">
                      Table No / Takeaway *
                    </label>
                    <input
                      type="text"
                      required
                      value={tableNumber}
                      onChange={(e) => setTableNumber(e.target.value)}
                      placeholder="e.g. 4 or Takeaway"
                      className="mt-1 w-full rounded-lg border border-white/20 bg-black/40 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-amber-200">
                    Mobile Number (optional — for loyalty points)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile number"
                    className="mt-1 w-full rounded-lg border border-white/20 bg-black/40 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-amber-200">
                    Special Instructions (optional)
                  </label>
                  <input
                    type="text"
                    value={orderNote}
                    onChange={(e) => setOrderNote(e.target.value)}
                    placeholder="e.g. Less sugar, extra hot"
                    className="mt-1 w-full rounded-lg border border-white/20 bg-black/40 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {orderError && (
                  <p className="rounded-lg border border-rose-400/50 bg-rose-950/70 px-3 py-2 text-xs text-rose-200">
                    {orderError}
                  </p>
                )}

                <div className="flex items-center justify-between border-t border-white/10 pt-3">
                  <div>
                    <div className="text-[11px] text-amber-200/70">Total Payable at Counter</div>
                    <div className="tabular-nums text-xl font-black text-white">₹{totalAmount}</div>
                  </div>
                  <button
                    type="submit"
                    disabled={placingOrder}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-stone-950 shadow-lg hover:bg-amber-300 disabled:opacity-60"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    {placingOrder ? 'Placing…' : 'Place Order'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Shareable Direct Menu QR Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xs rounded-3xl border border-amber-400/35 bg-[#1b110b] p-6 text-center text-amber-50 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Scan Menu QR
              </span>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="rounded-lg p-1 text-amber-200/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 className="mt-2 font-serif text-xl font-bold">{shop.name}</h3>
            <p className="mt-1 text-xs text-amber-200/75">
              Opens this 3D menu &amp; ordering page directly — no login needed.
            </p>
            <div className="mt-4 flex justify-center">
              {shareUrl && <QrCodeDisplay value={shareUrl} size={190} />}
            </div>
            <div className="mt-3 truncate rounded-lg bg-black/40 px-2.5 py-1.5 font-mono text-[10px] text-amber-200/70">
              {shareUrl}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
