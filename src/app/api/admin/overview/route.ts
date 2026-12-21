import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { getStore } from '@/lib/db';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['platform_admin']);
  if ('error' in auth) return auth.error;

  const shopId = req.nextUrl.searchParams.get('shopId') || undefined;
  const search = req.nextUrl.searchParams.get('q') || undefined;
  const fromIso = req.nextUrl.searchParams.get('fromIso') || undefined;
  const toIso = req.nextUrl.searchParams.get('toIso') || undefined;
  const fromDate = req.nextUrl.searchParams.get('fromDate') || undefined;
  const toDate = req.nextUrl.searchParams.get('toDate') || undefined;
  const dateRange =
    fromIso || toIso || fromDate || toDate
      ? { fromIso, toIso, fromDate, toDate }
      : undefined;

  const store = getStore();
  await store.maybeAutoPurge(30);

  const [metrics, shops, staff, customers, expenses, transactions, logs] = await Promise.all([
    store.getMetrics(shopId, dateRange),
    store.listShops(true),
    store.listStaff(shopId),
    store.listCustomers(),
    store.listExpenses(shopId, 200, dateRange),
    store.listTransactions({ shopId, search, fromIso, toIso, limit: 250 }),
    store.listLogs({ shopId, search, fromIso, toIso, limit: 200 }),
  ]);

  const shopsWithDetails = await Promise.all(
    shops.map(async (shop) => {
      const [rewards, shopMetrics] = await Promise.all([
        store.listRewards(shop.id, true),
        store.getMetrics(shop.id, dateRange),
      ]);
      return { ...shop, rewards, metrics: shopMetrics };
    })
  );

  const customerDirectory = await Promise.all(
    customers.map(async (c) => {
      const wallets = await store.getCustomerWalletSummaries(c.id);
      const totalPoints = wallets.reduce((a, w) => a + w.pointsBalance, 0);
      const activeShops = wallets.filter((w) => w.pointsBalance > 0).length;
      return {
        id: c.id,
        name: c.name,
        qrCodeId: c.qrCodeId,
        mobileNumber: c.mobileNumber,
        createdAt: c.createdAt,
        totalPoints,
        activeShops,
      };
    })
  );

  return NextResponse.json({
    driver: store.driver,
    metrics,
    shops: shopsWithDetails,
    staff,
    customers: customerDirectory,
    customersCount: customers.length,
    expenses,
    transactions,
    logs,
    retentionDays: 30,
  });
}
