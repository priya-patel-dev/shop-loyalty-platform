import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { getStore } from '@/lib/db';

export async function POST() {
  const auth = await requireRole(['platform_admin']);
  if ('error' in auth) return auth.error;

  const store = getStore();
  const result = await store.expirePoints();

  await store.recordLog({
    shopId: null,
    actorName: auth.user.name,
    actorRole: auth.user.role,
    action: 'expire_points_sweep',
    success: true,
    details: `Expired ${result.totalPointsExpired} points across ${result.expiredTransactionsCount} bill lots`,
  });

  return NextResponse.json(result);
}
