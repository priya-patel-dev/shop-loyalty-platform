import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { earnPointsSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['cashier']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account is not assigned to a shop.' }, { status: 403 });
  }

  const store = getStore();
  try {
    const body = await req.json();

    // Explicitly block cross-shop spoofing attempts
    if (body?.shopId && body.shopId !== auth.user.shopId) {
      await store.recordLog({
        shopId: auth.user.shopId,
        actorName: auth.user.name,
        actorRole: auth.user.role,
        action: 'earn_points',
        success: false,
        details: `Blocked cross-shop earn attempt targeting shop ${body.shopId}`,
      });
      return NextResponse.json(
        { error: 'Access denied: cashiers can only issue points for their own shop.' },
        { status: 403 }
      );
    }

    const parsed = earnPointsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid bill details.' },
        { status: 400 }
      );
    }

    const headerKey = req.headers.get('idempotency-key') || undefined;
    const idempotencyKey = parsed.data.idempotencyKey || headerKey || null;

    // Auto-generate a unique counter receipt reference when cashier doesn't enter a bill number
    const autoRef = `POS-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const billNumber = parsed.data.billNumber?.trim() || autoRef;

    const result = await store.earnPoints({
      shopId: auth.user.shopId,
      customerId: parsed.data.customerId,
      staffId: auth.user.id,
      staffName: auth.user.name,
      billNumber,
      amountRupees: parsed.data.amountRupees,
      note: parsed.data.note ?? null,
      idempotencyKey,
    });

    if (!result.idempotentReplay) {
      await store.recordLog({
        shopId: auth.user.shopId,
        actorName: auth.user.name,
        actorRole: auth.user.role,
        action: 'earn_points',
        success: true,
        details: `Added +${result.transaction.points} pts to ${result.transaction.customerQrCodeId}, ₹${result.transaction.amountRupees} (${result.transaction.billNumber})`,
      });
    }

    return NextResponse.json(result, { status: result.idempotentReplay ? 200 : 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      await store.recordLog({
        shopId: auth.user.shopId,
        actorName: auth.user.name,
        actorRole: auth.user.role,
        action: 'earn_points',
        success: false,
        details: err.message,
      });
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error('cashier/earn error:', err);
    return NextResponse.json({ error: 'Unable to record points right now.' }, { status: 500 });
  }
}
