import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { getStore } from '@/lib/db';

export async function GET() {
  const auth = await requireRole(['cashier']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account is not assigned to a shop.' }, { status: 403 });
  }

  const store = getStore();
  await store.maybeAutoPurge(30);
  const [shop, rewards, transactions] = await Promise.all([
    store.getShopById(auth.user.shopId),
    store.listRewards(auth.user.shopId, false),
    store.listTransactions({ shopId: auth.user.shopId, limit: 25 }),
  ]);

  return NextResponse.json({ shop, rewards, transactions });
}
