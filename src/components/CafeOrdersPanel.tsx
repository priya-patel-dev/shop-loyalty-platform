'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChefHat, Clock, RefreshCw, Utensils, XCircle } from 'lucide-react';
import type { MenuOrder, MenuOrderStatus } from '@/lib/types';

interface CafeOrdersPanelProps {
  accent?: 'sky' | 'amber';
  onCountChange?: (activeCount: number) => void;
  onNotify?: (type: 'success' | 'error', text: string) => void;
}

const STATUS_META: Record<
  MenuOrderStatus,
  { label: string; pill: string; next?: { status: MenuOrderStatus; label: string } }
> = {
  pending: {
    label: 'New Order',
    pill: 'bg-amber-100 text-amber-900 border-amber-300',
    next: { status: 'preparing', label: 'Start Preparing' },
  },
  preparing: {
    label: 'Preparing',
    pill: 'bg-sky-100 text-sky-900 border-sky-300',
    next: { status: 'ready', label: 'Mark Ready' },
  },
  ready: {
    label: 'Ready',
    pill: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    next: { status: 'served', label: 'Mark Served' },
  },
  served: {
    label: 'Served',
    pill: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  cancelled: {
    label: 'Cancelled',
    pill: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export function CafeOrdersPanel({
  accent = 'amber',
  onCountChange,
  onNotify,
}: CafeOrdersPanelProps) {
  const [orders, setOrders] = useState<MenuOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/orders');
      if (!res.ok) return;
      const data = await res.json();
      const list = (data.orders || []) as MenuOrder[];
      setOrders(list);
      const active = list.filter((o) =>
        ['pending', 'preparing', 'ready'].includes(o.status)
      ).length;
      onCountChange?.(active);
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    void loadOrders();
    const id = setInterval(() => void loadOrders(), 15000);
    return () => clearInterval(id);
  }, [loadOrders]);

  async function updateStatus(order: MenuOrder, status: MenuOrderStatus) {
    setUpdatingId(order.id);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify?.('error', data.error || 'Could not update order.');
        return;
      }
      onNotify?.('success', `Order ${order.orderCode} updated to ${STATUS_META[status].label}.`);
      await loadOrders();
    } finally {
      setUpdatingId(null);
    }
  }

  const visibleOrders = showCompleted
    ? orders
    : orders.filter((o) => ['pending', 'preparing', 'ready'].includes(o.status));
  const activeCount = orders.filter((o) =>
    ['pending', 'preparing', 'ready'].includes(o.status)
  ).length;

  const btnPrimary =
    accent === 'sky'
      ? 'bg-sky-700 hover:bg-sky-800 text-white'
      : 'bg-amber-800 hover:bg-amber-900 text-white';

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ChefHat className="h-4 w-4 text-amber-700" />
            Digital Menu Orders
            {activeCount > 0 && (
              <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                {activeCount} active
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-500">
            Live table orders placed by guests from your QR 3D Digital Menu (auto-refreshes every
            15s).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            {showCompleted ? 'Active Only' : `Show All (${orders.length})`}
          </button>
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {visibleOrders.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
          {activeCount === 0 && !showCompleted
            ? 'No active digital menu orders right now. Orders placed from your Table QR will appear here automatically.'
            : 'No orders found.'}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleOrders.map((order) => {
            const meta = STATUS_META[order.status];
            return (
              <div
                key={order.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-xs font-bold text-slate-500">
                        {order.orderCode}
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        Table {order.tableNumber} · {order.customerName}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.pill}`}
                    >
                      {meta.label}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3" />
                    {new Date(order.createdAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {order.mobileNumber && <span>· +91 {order.mobileNumber}</span>}
                  </div>

                  <ul className="mt-3 space-y-1.5 border-t border-slate-200/70 pt-2.5 text-xs">
                    {order.items.map((line) => (
                      <li key={`${order.id}-${line.menuItemId}`} className="flex justify-between gap-2">
                        <span className="text-slate-800">
                          <strong className="tabular-nums">{line.quantity}×</strong> {line.name}
                        </span>
                        <span className="tabular-nums shrink-0 font-semibold text-slate-600">
                          ₹{line.priceRupees * line.quantity}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {order.note && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] italic text-amber-900">
                      Note: {order.note}
                    </p>
                  )}
                </div>

                <div className="mt-3 space-y-2 border-t border-slate-200/70 pt-2.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-600">Total</span>
                    <span className="tabular-nums text-base text-slate-900">
                      ₹{order.totalRupees}
                    </span>
                  </div>

                  {meta.next && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() => void updateStatus(order, meta.next!.status)}
                        className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-50 ${btnPrimary}`}
                      >
                        {order.status === 'ready' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Utensils className="h-3.5 w-3.5" />
                        )}
                        {meta.next.label}
                      </button>
                      {order.status === 'pending' && (
                        <button
                          type="button"
                          disabled={updatingId === order.id}
                          onClick={() => void updateStatus(order, 'cancelled')}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          title="Cancel order"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
