import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { getStore } from '@/lib/db';

export async function POST() {
  const auth = await requireRole(['platform_admin']);
  if ('error' in auth) return auth.error;

  const store = getStore();
  const result = await store.purgeOldData(30);

  await store.recordLog({
    shopId: null,
    actorName: auth.user.name,
    actorRole: auth.user.role,
    action: 'purge_old_data',
    success: true,
    details: `30-day cleanup removed ${result.transactionsRemoved} tx, ${result.expensesRemoved} expenses, ${result.logsRemoved} logs`,
  });

  return NextResponse.json(result);
}
