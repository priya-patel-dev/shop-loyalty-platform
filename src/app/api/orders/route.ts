import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { getStore } from '@/lib/db';

export async function GET() {
  const auth = await requireRole(['cashier', 'shop_owner']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account is not assigned to a cafe.' }, { status: 403 });
  }

  const store = getStore();
  const orders = await store.listMenuOrders(auth.user.shopId, 100);
  return NextResponse.json({ orders });
}
