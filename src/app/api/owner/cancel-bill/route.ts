import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { cancelBillSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['shop_owner']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account not assigned to a shop.' }, { status: 403 });
  }

  const store = getStore();
  try {
    const body = await req.json();
    const parsed = cancelBillSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid cancellation request.' },
        { status: 400 }
      );
    }

    const result = await store.cancelBill({
      transactionId: parsed.data.transactionId,
      expectedShopId: auth.user.shopId,
      staffId: auth.user.id,
      staffName: auth.user.name,
      reason: parsed.data.reason,
    });

    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'cancel_bill',
      success: true,
      details: `Cancelled bill ${result.transaction.billNumber} (${result.transaction.points} pts)`,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof DomainError) {
      await store.recordLog({
        shopId: auth.user.shopId,
        actorName: auth.user.name,
        actorRole: auth.user.role,
        action: 'cancel_bill',
        success: false,
        details: err.message,
      });
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: 'Unable to cancel bill.' }, { status: 500 });
  }
}
