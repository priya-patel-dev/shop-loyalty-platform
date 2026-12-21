import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { getStore } from '@/lib/db';

export async function GET() {
  const auth = await requireRole(['customer']);
  if ('error' in auth) return auth.error;

  const store = getStore();
  // Run opportunistic 30-day retention cleanup & expiry check
  await store.maybeAutoPurge(30);
  await store.expirePoints();

  const customer = await store.getCustomerById(auth.user.id);
  if (!customer) {
    return NextResponse.json({ error: 'Customer profile not found.' }, { status: 404 });
  }

  const [wallets, transactions, activeOtps] = await Promise.all([
    store.getCustomerWalletSummaries(customer.id),
    store.listTransactions({ customerId: customer.id, limit: 100 }),
    store.listActiveCustomerOtps(customer.id),
  ]);

  return NextResponse.json({
    customer,
    wallets,
    transactions,
    activeOtps,
  });
}
