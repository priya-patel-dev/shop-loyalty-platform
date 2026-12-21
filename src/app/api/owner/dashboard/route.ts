import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { getStore } from '@/lib/db';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['shop_owner']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Shop owner account is not assigned to a shop.' }, { status: 403 });
  }

  const store = getStore();
  await store.maybeAutoPurge(30);

  const requestedShopId = req.nextUrl.searchParams.get('shopId');
  if (requestedShopId && requestedShopId !== auth.user.shopId) {
    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'cross_shop_access',
      success: false,
      details: `Blocked owner attempt to read shop ${requestedShopId}`,
    });
    return NextResponse.json(
      { error: 'Access denied: shop owners can only view their own cafe data.' },
      { status: 403 }
    );
  }

  const search = req.nextUrl.searchParams.get('q') || undefined;
  const fromIso = req.nextUrl.searchParams.get('fromIso') || undefined;
  const toIso = req.nextUrl.searchParams.get('toIso') || undefined;
  const fromDate = req.nextUrl.searchParams.get('fromDate') || undefined;
  const toDate = req.nextUrl.searchParams.get('toDate') || undefined;
  const dateRange =
    fromIso || toIso || fromDate || toDate
      ? { fromIso, toIso, fromDate, toDate }
      : undefined;

  const [shop, metrics, rewards, staff, expenses, customers, cashierPerformance, transactions, logs, menuItems] =
    await Promise.all([
      store.getShopById(auth.user.shopId),
      store.getMetrics(auth.user.shopId, dateRange),
      store.listRewards(auth.user.shopId, true),
      store.listStaff(auth.user.shopId),
      store.listExpenses(auth.user.shopId, 200, dateRange),
      store.listShopCustomers(auth.user.shopId),
      store.listCashierPerformance(auth.user.shopId, dateRange),
      store.listTransactions({
        shopId: auth.user.shopId,
        search,
        fromIso,
        toIso,
        limit: 250,
      }),
      store.listLogs({
        shopId: auth.user.shopId,
        search,
        fromIso,
        toIso,
        limit: 150,
      }),
      store.listMenuItems(auth.user.shopId, false),
    ]);

  return NextResponse.json({
    shop,
    metrics,
    rewards,
    staff,
    expenses,
    customers,
    cashierPerformance,
    transactions,
    logs,
    menuItems,
    retentionDays: 30,
  });
}
